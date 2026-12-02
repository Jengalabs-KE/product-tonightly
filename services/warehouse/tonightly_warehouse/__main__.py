"""Command line for the warehouse worker.

  nightly [--weekly] [--names-file F]   audit copy, export, deletions, retention, build, checks, privacy,
                                        publish, scorecard (the job the worker runs at night)
  export                                export and deletions only
  build [--from-zero]                   build from the landing files (no database needed); --from-zero
                                        deletes model/ first
  check-privacy [--names-file F]        scan every Parquet file in the lake
  scorecard                             write the Monday page from the last build
  buzz-hourly [--hour ISO]              rebuild the buzz labels for this hour (B46; the worker runs it every hour)
"""

from __future__ import annotations

import argparse
import fcntl
import json
import shutil
import sys
from datetime import UTC, datetime
from pathlib import Path

from . import audit, build, buzz_hourly, checks, export, privacy, publish, scorecard, tombstones
from .db import Config, duck
from .lake import Lake, new_run_id


def _names(path: str | None) -> list[str]:
    return [n.strip() for n in Path(path).read_text().splitlines() if n.strip()] if path else []


class AlreadyRunning(Exception):
    pass


def _lock(lake: Lake):
    """One run at a time per lake (a second one would race on the files and the watermarks)."""
    f = open(lake.path("state", "run.lock"), "w")  # noqa: SIM115 - held for the whole run
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError as e:
        f.close()
        raise AlreadyRunning("another warehouse run holds the lake") from e
    return f


def nightly(cfg: Config, lake: Lake, weekly: bool, names: list[str]) -> int:
    try:
        lock = _lock(lake)
    except AlreadyRunning as e:
        print(json.dumps({"ok": False, "error": str(e)}))
        return 3
    try:
        return _nightly(cfg, lake, weekly, names)
    finally:
        lock.close()


def _nightly(cfg: Config, lake: Lake, weekly: bool, names: list[str]) -> int:
    started = datetime.now(UTC)
    run_id = new_run_id("nightly", started)
    con = duck(cfg)
    report: dict = {"run": run_id, "now": cfg.now.isoformat()}
    ok = True
    try:
        report["audit"] = audit.copy_and_verify(cfg, lake, con, run_id)
        ok &= not report["audit"]["broken"]
        report["export"] = export.export(cfg, lake, con)
        report["deletions"] = tombstones.apply(cfg, lake, con)
        report["retention"] = build.prune(lake, con, cfg.now)
        report["compacted"] = build.compact(lake, con, cfg.now)
        report["build"] = build.build(lake, con, cfg.now)
        report["checks"] = checks.run(con, build.ts_literal(cfg.now), with_database=True,
                                      cutoffs=lake.watermarks().get("cutoffs", {}),
                                      cutoff_day=build.cutoff_literal(cfg.now))
        ok &= all(c["ok"] for c in report["checks"])
        report["privacy"] = privacy.scan(lake, names)
        ok &= not report["privacy"]
        if ok:
            # The database applies reliability at most once a week per source, so every night may ask.
            report["publish"] = publish.publish(cfg, con, weekly=True)
            report["scorecard"] = scorecard.write(lake, con, cfg.now, run_id)
        else:
            report["publish"] = "skipped: a check failed"
    except Exception as e:  # the run is recorded either way
        ok = False
        report["error"] = f"{type(e).__name__}: {e}"
    finished = datetime.now(UTC)
    report["ok"] = ok
    report["seconds"] = round((finished - started).total_seconds(), 1)
    lake.save_run(run_id, report)
    try:
        publish.record_run(cfg, run_id, "nightly", started, finished, ok, _summary(report))
    except Exception as e:
        report["record_error"] = str(e)
    print(json.dumps(_summary(report), indent=2, default=str))
    return 0 if ok else 1


def _summary(r: dict) -> dict:
    out = {k: r.get(k) for k in ("run", "ok", "seconds", "error")}
    if "export" in r:
        out["exported_rows"] = r["export"]["total"]
    if "deletions" in r:
        out["deletions"] = {k: r["deletions"][k] for k in ("tombstones", "purges")}
    if "build" in r:
        out["model_rows"] = r["build"]["model_rows"]
    if "checks" in r:
        out["checks_failed"] = [c for c in r["checks"] if not c["ok"]]
        out["checks_passed"] = sum(c["ok"] for c in r["checks"])
    if "privacy" in r:
        out["privacy_findings"] = r["privacy"][:20]
    if isinstance(r.get("publish"), dict):
        out["published"] = r["publish"]
    if "audit" in r:
        out["audit"] = r["audit"]
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="tonightly_warehouse")
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("nightly")
    n.add_argument("--weekly", action="store_true")
    n.add_argument("--names-file")
    sub.add_parser("export")
    b = sub.add_parser("build")
    b.add_argument("--from-zero", action="store_true")
    p = sub.add_parser("check-privacy")
    p.add_argument("--names-file")
    sub.add_parser("scorecard")
    bz = sub.add_parser("buzz-hourly")
    bz.add_argument("--hour", help="an ISO time with a zone; default: now")
    a = ap.parse_args(argv)
    lake = Lake.from_env()
    if a.cmd == "nightly":
        return nightly(Config.from_env(), lake, a.weekly, _names(a.names_file))
    if a.cmd == "export":
        cfg = Config.from_env()
        con = duck(cfg)
        with _lock(lake):
            r = {"export": export.export(cfg, lake, con), "deletions": tombstones.apply(cfg, lake, con)}
        print(json.dumps(r, indent=2, default=str))
        return 0
    if a.cmd == "build":
        if a.from_zero and (lake.root / "model").exists():
            with _lock(lake):
                shutil.rmtree(lake.root / "model")
        con = duck()
        now = Config.from_env().now if "WAREHOUSE_DATABASE_URL" in __import__("os").environ else datetime.now(UTC)
        with _lock(lake):
            r = build.build(lake, con, now)
        res = checks.run(con, build.ts_literal(now), with_database=False, cutoff_day=build.cutoff_literal(now))
        r["checks_failed"] = [c for c in res if not c["ok"]]
        r["checks_passed"] = sum(c["ok"] for c in res)
        print(json.dumps(r, indent=2, default=str))
        return 0 if not r["checks_failed"] else 1
    if a.cmd == "check-privacy":
        f = privacy.scan(lake, _names(a.names_file))
        print(json.dumps(f, indent=2))
        return 0 if not f else 1
    if a.cmd == "buzz-hourly":
        hour = datetime.fromisoformat(a.hour.replace("Z", "+00:00")) if a.hour else None
        code, r = buzz_hourly.run(Config.from_env(), lake, hour)
        print(json.dumps(r, indent=2, default=str))
        return code
    if a.cmd == "scorecard":
        con = duck()
        now = datetime.now(UTC)
        with _lock(lake):
            build.build(lake, con, now)
        print(scorecard.write(lake, con, now, "manual"))
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
