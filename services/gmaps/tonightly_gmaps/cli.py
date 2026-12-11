"""Command line. The one command a scheduler would call:

    python -m tonightly_gmaps run --targets <file of Google place IDs>

Other commands: `check` (the clearance verdict), `takedown` (one place), `purge` (the whole source).
Exit code 0 for a finished run, a gate stop or a kill-switch skip (all are normal); 3 when the site
pushed back; 2 for a usage error.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import date
from pathlib import Path

from . import clearance, job
from .reader import FixtureReader, live_reader


def _targets(path: str) -> list[str]:
    return [ln.split("#", 1)[0].strip() for ln in Path(path).read_text(encoding="utf-8").splitlines()]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="tonightly_gmaps", description="Google Maps public place pages job (google_maps_web)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    c = sub.add_parser("check", help="print the clearance verdict and why")
    c.add_argument("--clearance", default=None)
    c.add_argument("--today", type=date.fromisoformat, default=None)

    r = sub.add_parser("run", help="the nightly run")
    r.add_argument("--targets", required=True, help="file with one Google place ID per line")
    r.add_argument("--dry-run", action="store_true", help="read and shape, write nothing")
    r.add_argument("--fixtures", default=None, help="saved pages instead of a reader (dry run only)")
    r.add_argument("--clearance", default=None)
    r.add_argument("--today", type=date.fromisoformat, default=None, help="dry run only")
    r.add_argument("--min-gap", type=float, default=job.Settings.min_gap_s, help="seconds between pages (at least 10)")
    r.add_argument("--page-cap", type=int, default=job.Settings.page_cap, help="pages a night (at most 50)")

    t = sub.add_parser("takedown", help="take one place down: block it and delete this source's values for it")
    t.add_argument("--place", default=None, help="our place id (uuid)")
    t.add_argument("--google-id", default=None, help="the Google place ID")
    t.add_argument("--request", default=None, help="the takedown_requests id, if there is one")

    sub.add_parser("purge", help="remove every value from this source, everywhere (B08 purge_source)")

    a = ap.parse_args(argv)

    if a.cmd == "check":
        v = clearance.check(a.clearance, a.today)
        print(f"Google Maps pages are {v.summary()}.")
        for reason in v.reasons:
            print(f"  - {reason}")
        return 0

    if a.cmd == "run":
        if a.fixtures and not a.dry_run:
            print("--fixtures is for a dry run only: saved pages are never written to a database.", file=sys.stderr)
            return 2
        if a.today and not a.dry_run:
            print("--today is for a dry run only: a real run checks the record against today.", file=sys.stderr)
            return 2
        reader = FixtureReader(a.fixtures) if a.fixtures else live_reader()
        url = os.environ.get("DATABASE_URL", "")
        store_factory = None
        if url:
            from .load import PgStore

            def store_factory() -> PgStore:
                return PgStore(url)

        res = job.run(
            _targets(a.targets),
            reader=reader,
            store_factory=store_factory,
            clearance_path=a.clearance,
            today=a.today,
            dry_run=a.dry_run,
            settings=job.Settings(min_gap_s=a.min_gap, page_cap=a.page_cap),
        )
        for line in res.lines:
            print(line)
        return 3 if res.state == "stopped_by_site" else 0

    import psycopg  # takedown and purge need the database

    url = os.environ.get("DATABASE_URL", "")
    if not url:
        print("No database: set DATABASE_URL.", file=sys.stderr)
        return 2
    with psycopg.connect(url, connect_timeout=5) as conn:
        if a.cmd == "takedown":
            if not (a.place or a.google_id):
                print("Name --place or --google-id.", file=sys.stderr)
                return 2
            rep = conn.execute("select private.gmaps_web_takedown(%s, %s, %s)", (a.place, a.google_id, a.request)).fetchone()[0]
        else:
            rep = conn.execute(
                "select private.purge_source(id) from public.sources where key = 'google_maps_web'"
            ).fetchone()
            rep = rep[0] if rep else "no google_maps_web source"
        conn.commit()
    print(rep)
    return 0
