"""Command line. The one command a scheduler would call:

    python -m tonightly_gmaps run

It reads our going-out places from DATABASE_URL, most viewed first. `--targets` takes a file instead
(one JSON object per line: place_id, name, lat, lng, category, and optionally area, city, phone,
website). Without a database only a dry run of such a file runs, and a live one is a trial: at most
10 pages.

Other commands: `check` (the clearance verdict), `takedown` (one place), `purge` (the whole source).
Exit code 0 for a finished run, a gate stop or a kill-switch skip (all are normal); 3 when the site
pushed back; 2 for a usage error; 1 when a takedown found no place of ours.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date
from pathlib import Path

from . import clearance, job
from .match import Target
from .reader import FixtureReader, LiveReader
from .state import State, default_dir

TRIAL_PAGE_CAP = 10
_FIELDS = ("place_id", "name", "lat", "lng", "category", "area", "city", "phone", "website", "url")


def read_targets(path: str) -> list[Target]:
    out = []
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        try:
            d = json.loads(line)
            out.append(Target(**{k: d[k] for k in _FIELDS if k in d}))
        except (ValueError, TypeError) as e:
            raise SystemExit(f"{path} line {n}: not a place ({type(e).__name__})") from e
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="tonightly_gmaps", description="Google Maps public place pages job (google_maps_web)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    c = sub.add_parser("check", help="print the clearance verdict and why")
    c.add_argument("--clearance", default=None)
    c.add_argument("--today", type=date.fromisoformat, default=None)

    r = sub.add_parser("run", help="the nightly run")
    r.add_argument("--targets", default=None, help="a file of our places instead of the database's list")
    r.add_argument("--dry-run", action="store_true", help="read and match, write nothing to the database")
    r.add_argument("--fixtures", default=None, help="saved pages instead of the live reader (dry run only)")
    r.add_argument("--clearance", default=None)
    r.add_argument("--today", type=date.fromisoformat, default=None, help="dry run of saved pages only")
    r.add_argument("--min-gap", type=float, default=job.Settings.min_gap_s, help="seconds between pages (at least 15)")
    r.add_argument("--page-cap", type=int, default=job.Settings.page_cap, help="pages a night (at most 50)")
    r.add_argument("--state", default=None, help="folder for the night's count, walls and places tried")
    r.add_argument("--unsure", default=None, help="file for matches a person should look at")

    t = sub.add_parser("takedown", help="take one place down: block it and delete this source's values for it")
    t.add_argument("--place", default=None, help="our place id (uuid): the sure way")
    t.add_argument("--google-id", default=None, help="a Google place or feature ID: works only if we hold that very ID")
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
        return _run(a)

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
    if a.cmd == "takedown" and not (isinstance(rep, dict) and rep.get("place")):
        print(f"NOT DONE: no place of ours found, use --place. {a.google_id} is on the takedown list, but nothing "
              "was deleted, and the page may be stored under another ID.", file=sys.stderr)
        return 1
    return 0


def _run(a: argparse.Namespace) -> int:
    if a.fixtures and not a.dry_run:
        print("--fixtures is for a dry run only: saved pages are never written to a database.", file=sys.stderr)
        return 2
    if a.today and not a.fixtures:
        print("--today is for a dry run of saved pages only: a live run checks the record against today.",
              file=sys.stderr)
        return 2
    url = os.environ.get("DATABASE_URL", "")
    store_factory = None
    if url:
        from .load import PgStore

        def store_factory() -> PgStore:
            return PgStore(url)

    cap = a.page_cap
    if not url and not a.fixtures:
        cap = min(cap, TRIAL_PAGE_CAP)  # no kill switch and no takedown list here: a trial only
    today = a.today or date.today()
    # Saved pages ask nothing of anyone, so they leave no count behind.
    folder = None if a.fixtures else Path(a.state) if a.state else default_dir()

    def state_factory() -> State:
        return State(folder, today, a.unsure)

    res = job.run(
        read_targets(a.targets) if a.targets else None,
        reader=FixtureReader(a.fixtures) if a.fixtures else LiveReader(),
        store_factory=store_factory,
        state_factory=state_factory,
        clearance_path=a.clearance,
        today=today,
        dry_run=a.dry_run,
        settings=job.Settings(min_gap_s=a.min_gap, page_cap=cap),
    )
    for line in res.lines:
        print(line)
    return 3 if res.state == "stopped_by_site" else 0
