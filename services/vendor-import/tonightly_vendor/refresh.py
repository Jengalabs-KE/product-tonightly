"""Monthly refresh of the vendor's ratings and review counts (docs/product/08, about $15 a month).

Only places we already hold from this vendor are touched; a refresh never adds a place. A change
past the thresholds in app_config `vendor.refresh_jump` is held for a person (ratings.py); the old
value keeps being served until then. A vendor closure on a place we list as open is queued.
"""

from __future__ import annotations

from pathlib import Path

import psycopg
from psycopg import errors

from . import db, formats, importer, reader


def run(
    url: str, path: Path, fmt: str = "apify-google-maps", *, source_key: str | None = None, dry_run: bool = False
) -> importer.Report:
    plugin = formats.get(fmt)
    if plugin.kind != "places":
        raise SystemExit(f"{fmt} has no ratings; a refresh needs a places file.")
    res = reader.read(path, plugin)
    rep = importer.Report(mode="refresh", file_name=res.file_name, errors=res.errors)
    rep.counts.update({"records": res.records, **{f"skipped_{k}": v for k, v in res.skipped.items()}})
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.ensure_source(conn, plugin, source_key)
        log = db.RunLog(url, src, "refresh", fmt=fmt, file_name=res.file_name, sha256=res.sha256, dry_run=dry_run)
        rep.run_id = log.id
        try:
            db.check_can_write(conn, src)
            with conn.transaction() as tx, conn.cursor() as cur:
                cur.execute("set local lock_timeout = '60s'")
                db.lock_source(cur, src)
                cur.execute("select set_config('tonightly.source', %s, true)", (src.key,))
                ids = [p.vendor_id for p in res.places]
                by_id = {p.vendor_id: p for p in res.places}
                known = importer.known_places(cur, src, ids)
                rep.counts["places_in_file"] = len(ids)
                rep.counts["unknown_places"] = len([v for v in ids if v not in known])
                ok = importer.screen_known(cur, src, known, by_id, rep.counts)
                rows = []
                for vid, place in ok.items():
                    p = by_id[vid]
                    rows.append((place["id"], p))
                    if p.status != "open" and place["status"] == "open":
                        if importer._queue(
                            cur, src, p, "closure", p.status, place["id"], None, {"vendor_status": p.status}
                        ):
                            rep.counts["closure_flags"] += 1
                jump_cfg = db.config(conn, "vendor.refresh_jump", {})
                rep.counts.update(importer.write_ratings(cur, src, rows, log.id, jump_cfg))
                if dry_run:
                    rep.message = "Dry run: nothing was kept."
                    raise psycopg.Rollback(tx)
        except (db.Stopped, errors.ObjectNotInPrerequisiteState) as e:
            rep.state = "stopped"
            rep.message = str(e).splitlines()[0]
        except BaseException as e:
            log.finish("failed", dict(rep.counts), rep.errors + [f"{type(e).__name__}"])
            raise
        log.finish(rep.state, dict(rep.counts), rep.errors + ([rep.message] if rep.state == "stopped" else []))
    return rep
