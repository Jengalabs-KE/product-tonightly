"""The Allevents.in (Nairobi) source job. It stops before any request.

Why: the site's terms bar any crawl, scrape or spider (read 8 Dec 2026). The source item says the job stops
when robots.txt or the terms forbid it, so this job has no parser, no crawler and no fetch code. The only
route in is the site's paid data and API licence, which is Nilay's decision.

What stops the job, checked in this order (every reason found goes in the report):
  1. the config file is missing or cannot be read;
  2. the terms verdict is anything but "allowed" (it is "forbidden");
  3. the source was purged (`discovery purge-source --source scrape:allevents`), paused or opted out;
  4. the site's domain was taken down (`discovery takedown --domain allevents.in`);
  5. nothing else: no reader is built for this source, so it stops anyway.
`enabled = true` alone opens nothing. A stopped run exits 0 so a scheduled run is not an error; a missing
or broken config exits 2 so someone looks at it.
"""

from __future__ import annotations

import argparse
import json
import tomllib
from dataclasses import asdict, dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any, Callable

SOURCE_ID = "scrape:allevents"
SITE = "allevents.in"
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG = PROJECT_ROOT / "allevents.toml"
DEFAULT_REPORTS = PROJECT_ROOT / "var" / "reports"

TERMS_FORBID = "terms forbid crawling"
CONFIG_BROKEN = "config missing or unreadable"
PURGED = "source purged (kill switch)"
PAUSED = "source paused or opted out"
DOMAIN_DOWN = "site taken down"
NO_READER = "no reader built for this source"
STORE_UNREADABLE = "kill-switch state could not be read"

# The one place a request could be made. This job never calls it; tests pass one that fails if called.
Transport = Callable[[str], Any]


class ConfigError(ValueError):
    """The config file is missing, is not TOML, or lacks a field the gate needs."""


@dataclass(frozen=True)
class Terms:
    verdict: str
    checked: date
    pages: tuple[str, ...]
    barred: str
    route_in: str = ""


@dataclass(frozen=True)
class JobConfig:
    source_id: str
    site: str
    city: str
    licence: str
    enabled: bool
    terms: Terms


def load_config(path: Path | str) -> JobConfig:
    p = Path(path)
    try:
        data = tomllib.loads(p.read_text(encoding="utf-8"))
    except FileNotFoundError as e:
        raise ConfigError(f"no config at {p}") from e
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as e:
        raise ConfigError(f"cannot read {p}: {e}") from e
    src, terms = data.get("source"), data.get("terms")
    if not isinstance(src, dict) or not isinstance(terms, dict):
        raise ConfigError(f"{p}: needs a [source] and a [terms] table")
    try:
        enabled = src["enabled"]
        if not isinstance(enabled, bool):
            raise ConfigError(f"{p}: source.enabled must be true or false")
        verdict = terms["verdict"]
        checked = terms["checked"]
        pages = terms["pages"]
        if not isinstance(verdict, str) or not isinstance(checked, date) or not isinstance(pages, list):
            raise ConfigError(f"{p}: terms needs verdict (text), checked (a date) and pages (a list)")
        cfg = JobConfig(
            source_id=str(src["id"]), site=str(src["site"]), city=str(src["city"]), licence=str(src["licence"]),
            enabled=enabled,
            terms=Terms(verdict=verdict.strip().lower(), checked=checked, pages=tuple(str(u) for u in pages),
                        barred=str(terms["barred"]), route_in=str(terms.get("route_in", ""))),
        )
    except KeyError as e:
        raise ConfigError(f"{p}: missing {e.args[0]!r}") from e
    if cfg.source_id != SOURCE_ID:
        raise ConfigError(f"{p}: source id is {cfg.source_id!r}, this job is {SOURCE_ID!r}")
    return cfg


@dataclass
class RunReport:
    source: str
    started_at: str
    dry_run: bool
    status: str = "stopped"
    reasons: list[str] = field(default_factory=list)
    message: str = ""
    requests: int = 0
    enabled: bool | None = None
    terms: dict[str, Any] | None = None
    exit_code: int = 0

    @property
    def headline(self) -> str:
        return f"stopped: {self.reasons[0]}" if self.reasons else "stopped"

    def to_json(self) -> str:
        d = asdict(self)
        d["headline"] = self.headline
        return json.dumps(d, indent=2, default=str)


def kill_switch_reasons(store: Any, source_id: str = SOURCE_ID, site: str = SITE) -> list[str]:
    """Reasons the discovery store gives to stop: purged, paused or opted out, or the site taken down.

    Works on the discovery Store (SQLite here, Postgres on the server). A store that cannot be read stops
    the job too: an unknown kill-switch state is not a yes."""
    out: list[str] = []
    try:
        db = store.db
        purged = store.purged_sources() | {r[0] for r in db.execute(
            "select target from discovery_takedowns where target_kind = 'source'").fetchall()}
        if source_id in purged:
            out.append(PURGED)
        if db.is_pg:  # staff controls (public.sources, B21): paused or opted out stops the source
            row = db.execute(
                """select 1 from discovery_sources d join sources s on s.id = d.source_ref
                   where d.id = ? and (s.paused or s.opted_out)""", (source_id,)).fetchone()
            if row:
                out.append(PAUSED)
        site_l = site.lower()
        for r in db.execute("select value from discovery_optouts where kind = 'domains'").fetchall():
            v = str(r[0]).lower().removeprefix("www.")
            if v == site_l or site_l.endswith("." + v):
                out.append(DOMAIN_DOWN)
                break
    except Exception as e:  # noqa: BLE001 - any failure here must stop the job, never open it
        out.append(f"{STORE_UNREADABLE} ({type(e).__name__})")
    return out


def run(
    config_path: Path | str = DEFAULT_CONFIG,
    *,
    dry_run: bool = True,
    store: Any = None,
    stopped: set[str] | None = None,
    transport: Transport | None = None,
    now: datetime | None = None,
) -> RunReport:
    """One run of the job. It always stops before any request; `transport` is never called.

    `store`: the discovery Store, for the kill switch and takedowns. `stopped`: source ids staff paused or
    opted out, as the discovery pipeline gets them (`Writer.stopped()`)."""
    del transport  # never used: there is no fetch path in this job
    now = now or datetime.now(UTC)
    report = RunReport(source=SOURCE_ID, started_at=now.isoformat(), dry_run=dry_run)
    try:
        cfg = load_config(config_path)
    except ConfigError as e:
        report.reasons.append(CONFIG_BROKEN)
        report.message = f"Allevents.in job stopped before any request: {e}."
        report.exit_code = 2
        return report
    report.enabled = cfg.enabled
    report.terms = {"verdict": cfg.terms.verdict, "checked": cfg.terms.checked.isoformat(),
                    "pages": list(cfg.terms.pages), "barred": cfg.terms.barred, "route_in": cfg.terms.route_in}
    if cfg.terms.verdict != "allowed":
        report.reasons.append(TERMS_FORBID)
    if cfg.source_id in (stopped or set()):
        report.reasons.append(PAUSED)
    if store is not None:
        report.reasons.extend(r for r in kill_switch_reasons(store, cfg.source_id, cfg.site) if r not in report.reasons)
    if not report.reasons:
        report.reasons.append(NO_READER)
    lines = [f"Allevents.in job stopped before any request: {report.reasons[0]}."]
    if TERMS_FORBID in report.reasons:
        lines.append(f"The site's terms, read {cfg.terms.checked:%d %b %Y}, forbid crawling: {cfg.terms.barred}")
        lines.append(f"Only route in: {cfg.terms.route_in or 'a licensed API, which is a paid decision for Nilay.'}")
    other = report.reasons[1:]
    if other:
        lines.append("Also stopped by: " + "; ".join(other) + ".")
    lines.append(f"enabled = {str(cfg.enabled).lower()} (does not open the job). Requests made: 0.")
    report.message = "\n".join(lines)
    return report


def _open_store(db: str | None, database_url: str | None):
    """The discovery store, read only for the kill switch. A SQLite path that does not exist is not created."""
    from discovery.db import connect_postgres, database_url as resolve_url
    from discovery.store import Store

    url = resolve_url(database_url)
    if url:
        return Store(conn=connect_postgres(url))
    if db and Path(db).exists():
        return Store(db)
    return None


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m scrape_allevents",
                                description="Allevents.in (Nairobi) source job. Stopped: its terms forbid crawling.")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="run the job (it stops before any request)")
    r.add_argument("--dry-run", action="store_true", help="print the report; write nothing")
    r.add_argument("--config", default=str(DEFAULT_CONFIG), help=f"job config (default {DEFAULT_CONFIG.name})")
    r.add_argument("--db", help="discovery SQLite store, to read the kill switch and takedowns")
    r.add_argument("--database-url", help="the real database (default: DISCOVERY_DATABASE_URL)")
    r.add_argument("--report-dir", default=str(DEFAULT_REPORTS), help="where run reports go (not in a dry run)")
    r.add_argument("--json", action="store_true", help="print the report as JSON")
    args = p.parse_args(argv)

    store, store_error = None, None
    try:
        store = _open_store(args.db, args.database_url)
    except Exception as e:  # noqa: BLE001 - the job stops either way; say why
        store_error = f"{STORE_UNREADABLE} ({type(e).__name__})"
    try:
        report = run(args.config, dry_run=args.dry_run, store=store)
    finally:
        if store is not None:
            store.close()
    if store_error:
        report.reasons.append(store_error)
        report.message += f"\nAlso stopped by: {store_error}."

    print(report.to_json() if args.json else f"{report.headline}\n{report.message}")
    if not args.dry_run:
        out = Path(args.report_dir)
        out.mkdir(parents=True, exist_ok=True)
        stamp = datetime.fromisoformat(report.started_at).astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
        (out / f"run-{stamp}.json").write_text(report.to_json())
    return report.exit_code
