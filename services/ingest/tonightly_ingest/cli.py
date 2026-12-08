"""Command line for the OpenStreetMap step: python -m tonightly_ingest.cli osm --area nairobi

Run it after the Overture import (python -m tonightly_ingest overture), so OSM venues can join the
Overture places already loaded. It prints the counts: loaded, matched, new and unsure.

And for opening hours: python -m tonightly_ingest.cli hours
It gives places with no hours the opening hours their OpenStreetMap record already holds, with the
OSM source and credit kept. It reads the database only (no network) and prints the counts.

And to run whatever open data is due (OSM weekly, Overture and Wikidata monthly):
python -m tonightly_ingest.cli refresh --area nairobi
It writes a run record, sends places that vanished from a new extract to a person as "may have
closed" (nothing is deleted), and exits non-zero if the place count is more than 5% off the last run.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from collections import Counter
from functools import partial
from pathlib import Path

import duckdb
import psycopg

from . import fsq, google_ids, hours, match, osm, overture, refresh
from .areas import AREAS
from .categories import PLACE_CATEGORIES
from .load import category_counts

DATA_DIR = Path(os.environ.get("INGEST_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))


def print_counts(title: str, counts: dict[str, int]) -> None:
    print(f"\n{title}")
    for key, value in counts.items():
        print(f"  {key:<16} {value:>7,}")


def print_categories(title: str, counts: Counter) -> None:
    print_counts(title, {c: counts.get(c, 0) for c in sorted(PLACE_CATEGORIES, key=lambda c: -counts.get(c, 0))})


def cached_overture(area: str) -> Path | None:
    found = sorted(DATA_DIR.glob(f"overture-*-{area}.parquet"))
    return found[-1] if found else None


def overture_venues_from_file(path: Path, area: str) -> list[match.Venue]:
    """Overture places from a cached Parquet extract, or ndjson in Overture's shape (dry runs)."""
    bbox = AREAS[area]
    con = duckdb.connect()
    if path.suffix == ".parquet":
        overture.load_parquet_as_src(con, path)
    else:
        con.execute(f"CREATE OR REPLACE TABLE src AS SELECT * FROM read_json('{path}', format = 'newline_delimited')")
    return [
        match.Venue(r.overture_id, r.name, r.lng, r.lat, r.category, r.status, r.phone, r.website)
        for r in overture.transform(con, bbox, "file")
    ]


def write_review(path: Path, result: match.MatchResult) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as fh:
        for pair in result.unsure:
            row = {
                "osm_id": pair.osm.key,
                "osm_name": pair.osm.name,
                "possible": None if pair.other is None else {"key": pair.other.key, "name": pair.other.name},
                **pair.evidence(),
            }
            fh.write(json.dumps(row) + "\n")
    print(f"Review list: {len(result.unsure):,} unsure matches -> {path}")


def cmd_osm(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    if args.input:
        path = Path(args.input)
    else:
        path = DATA_DIR / f"osm-{args.area}.json"
        if path.exists() and not args.refresh:
            print(f"Using cached extract {path}")
        else:
            print(f"Pulling OpenStreetMap venues for {args.area} from the Overpass API (one request) ...")
            t = time.time()
            osm.fetch_overpass(bbox, path)
            print(f"  done in {time.time() - t:.0f}s -> {path}")

    elements, version = osm.read_any(path)
    places = list(osm.shape(elements, bbox, version))
    print_categories(
        f"Shaped {len(places):,} named venues from OpenStreetMap {version} ({args.area})",
        Counter(p.category for p in places),
    )

    if args.dry_run:
        ov_path = Path(args.overture_input) if args.overture_input else cached_overture(args.area)
        if ov_path is None:
            print("No Overture extract to match against: pass --overture-input or run the overture step first.",
                  file=sys.stderr)
            return 2
        result = match.match([osm.as_venue(p) for p in places], overture_venues_from_file(ov_path, args.area))
        print_counts(f"Match against {ov_path.name} (dry run)", {"loaded": len(places), **result.counts()})
        if args.review_file:
            write_review(Path(args.review_file), result)
        print("\nDry run: nothing written to the database.")
        return 0

    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    with psycopg.connect(db_url) as conn:
        report, result = osm.load_osm(conn, places, bbox, version)
        conn.commit()
        in_db = Counter(dict(category_counts(conn, bbox)))
    print_counts(f"OpenStreetMap load ({args.area})", report.__dict__)
    if args.review_file:
        write_review(Path(args.review_file), result)
    print_categories(f"Places in the database for {args.area} (not permanently closed)", in_db)
    return 0


FSQ_WAITING = ("No Foursquare open places file: pass --input or set INGEST_FSQ_PATH. The download needs a "
               "Foursquare or Hugging Face account and token, which is waiting on Nilay. Nothing was loaded.")


def fsq_path(arg: str | None) -> Path | None:
    value = arg or os.environ.get("INGEST_FSQ_PATH")
    return Path(value) if value else None


def cmd_fsq(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    path = fsq_path(args.input)
    if path is None:
        print(FSQ_WAITING)
        return 0
    places, version = fsq.read_file(path, bbox)
    going_out = sum(1 for p in places if p.going_out)
    print_categories(
        f"Shaped {len(places):,} named places from Foursquare {path.name} ({args.area}); "
        f"{going_out:,} going-out, {sum(1 for p in places if p.closed):,} with a closed date",
        Counter(p.category for p in places),
    )

    if args.dry_run:
        ov_path = Path(args.overture_input) if args.overture_input else cached_overture(args.area)
        if ov_path is None:
            print("No Overture extract to match against: pass --overture-input or run the overture step first.",
                  file=sys.stderr)
            return 2
        targets = overture_venues_from_file(ov_path, args.area)
        plan = fsq.plan_matches(places, targets, targets, places)
        result = plan.result
        print_counts(f"Match against {ov_path.name} (dry run)", fsq.dry_run_counts(places, plan))
        if args.review_file:
            result.unsure.extend(plan.twin_unsure)
            write_review(Path(args.review_file), result)
        print(f"\nDry run: nothing written to the database. Credit: {fsq.ATTRIBUTION}")
        return 0

    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    with psycopg.connect(db_url) as conn:
        report, result = fsq.load_fsq(conn, places, bbox, version)
        conn.commit()
    print_counts(f"Foursquare open places load ({args.area})", report.__dict__)
    if args.review_file:
        write_review(Path(args.review_file), result)
    print(f"\nCredit: {fsq.ATTRIBUTION}")
    return 0


def cmd_google_ids(args: argparse.Namespace) -> int:
    """Exit codes: 0 done or nothing to do (no key, source off, cap used up), 2 no database,
    3 stopped for a person to look at (403, a refused or possibly billed call, a network failure)."""
    say = (lambda text: print(f"google-ids: {text}")) if args.scheduled else print
    if args.place and not args.forget:
        print("--place goes with --forget.", file=sys.stderr)
        return 2
    key = google_ids.key_from_env()
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not key and not args.forget and not db_url:
        say(google_ids.NO_KEY_NO_DB)  # no call and no removals possible; still not a failure
        return 0
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    if args.forget:  # takedown: needs no key and makes no call
        with psycopg.connect(db_url) as conn:
            removed = google_ids.forget(conn, args.place)
            if args.dry_run:
                conn.rollback()
            else:
                conn.commit()
        what = f"place {args.place}" if args.place else "every place"
        say(f"{'Would remove' if args.dry_run else 'Removed'} {removed} Google IDs ({what}).")
        return 0
    usage = google_ids.Usage(DATA_DIR / "google-ids-usage.json")
    limit = args.limit if args.limit is not None else (args.daily_cap if args.scheduled else google_ids.DEFAULT_LIMIT)
    with psycopg.connect(db_url) as conn:
        result = google_ids.run(conn, key=key, usage=usage, limit=limit, daily_cap=args.daily_cap,
                                monthly_cap=args.monthly_cap, dry_run=args.dry_run)
        if args.dry_run:
            conn.rollback()
        else:
            conn.commit()
    say(result.message)
    if result.report is not None and not args.dry_run and not args.scheduled:
        print_counts("Google place IDs", result.report.counts())
    return 3 if result.alert else 0


def cmd_hours(args: argparse.Namespace) -> int:
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    bbox = AREAS[args.area] if args.area else None
    where = args.area or "every area"
    with psycopg.connect(db_url) as conn:
        report = hours.fill_hours(conn, bbox=bbox, dry_run=args.dry_run)
        if args.dry_run:
            conn.rollback()
        else:
            conn.commit()
    if report.source_off:
        print("The 'osm' source is paused or opted out: nothing was read and nothing was written.")
        return 0
    title = f"Map opening hours for places with none ({where})"
    print_counts(f"{title} (dry run)" if args.dry_run else title, report.counts())
    print(f"\nEvery value is filed under the OpenStreetMap source. Credit: {osm.ATTRIBUTION}")
    if args.dry_run:
        print("Dry run: nothing written to the database.")
    return 0


def cmd_refresh(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    if args.accept_drift and len(set(args.source or ())) != 1:
        print(refresh.ACCEPT_DRIFT_NEEDS_ONE_SOURCE, file=sys.stderr)
        return 2
    connect = None
    if not args.dry_run:
        db_url = args.db_url or os.environ.get("DATABASE_URL")
        if not db_url:
            print("DATABASE_URL is not set.", file=sys.stderr)
            return 2

        connect = partial(psycopg.connect, db_url)  # a live run needs a database; a dry run needs none

    outcomes = refresh.run_due(
        area=args.area,
        data_dir=DATA_DIR,
        pullers=refresh.make_pullers(bbox, DATA_DIR, args.osm_input, args.overture_input, args.fsq_input),
        sources=args.source,
        force=args.force,
        dry_run=args.dry_run,
        accept_drift=args.accept_drift,
        connect=connect,
    )
    print(f"Open data refresh ({args.area})" + (" (dry run)" if args.dry_run else ""))
    for outcome in outcomes:
        print(refresh.describe(outcome))
    print(f"\nCredit: {osm.ATTRIBUTION}; Overture Maps Foundation; {fsq.ATTRIBUTION}")
    return refresh.exit_code(outcomes)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tonightly_ingest.cli")
    sub = parser.add_subparsers(dest="command", required=True)

    q = sub.add_parser("osm", help="Import OpenStreetMap venues for an area and join them to Overture places")
    q.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    q.add_argument("--input", help="Use a local Overpass JSON file or a Geofabrik .osm.pbf instead of pulling the area")
    q.add_argument("--refresh", action="store_true", help="Pull again even if a cached extract exists")
    q.add_argument("--overture-input",
                   help="Dry run: Overture Parquet or ndjson to match against (default: newest cached extract)")
    q.add_argument("--review-file", help="Also write the unsure matches to this JSON-lines file")
    q.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    q.add_argument("--dry-run", action="store_true", help="Shape and match, but do not write to the database")
    q.set_defaults(func=cmd_osm)

    f = sub.add_parser("fsq", help="Load Foursquare open places from a local file and join them to places held")
    f.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    f.add_argument("--input", help="Foursquare Parquet file, folder of Parquet files, or ndjson "
                                   "(default: $INGEST_FSQ_PATH)")
    f.add_argument("--overture-input",
                   help="Dry run: Overture Parquet or ndjson to match against (default: newest cached extract)")
    f.add_argument("--review-file", help="Also write the unsure matches to this JSON-lines file")
    f.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    f.add_argument("--dry-run", action="store_true", help="Shape and match, but do not write to the database")
    f.set_defaults(func=cmd_fsq)

    g = sub.add_parser("google-ids", help="Find the Google place ID (and nothing else) for going-out places")
    g.add_argument("--limit", type=int, help=f"Most calls this run (default {google_ids.DEFAULT_LIMIT}; "
                                             "with --scheduled, the day's cap)")
    g.add_argument("--daily-cap", type=int, default=google_ids.DEFAULT_DAILY_CAP, help="Most calls per UTC day")
    g.add_argument("--monthly-cap", type=int, default=google_ids.DEFAULT_MONTHLY_CAP,
                   help="Most calls per UTC month (a guard in case Google's free IDs-only call changes)")
    g.add_argument("--scheduled", action="store_true",
                   help="The daily server job: one status line; no key or the source off is not a failure")
    g.add_argument("--forget", action="store_true", help="Takedown: remove stored Google IDs (no key, no calls)")
    g.add_argument("--place", help="With --forget: only this place's Google ID (place uuid)")
    g.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    g.add_argument("--dry-run", action="store_true", help="Count the places that would be asked about; no calls")
    g.set_defaults(func=cmd_google_ids)

    h = sub.add_parser("hours", help="Give places with no hours the opening hours their OpenStreetMap record holds")
    h.add_argument("--area", choices=sorted(AREAS), help="Only places inside this area's box (default: every place)")
    h.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    h.add_argument("--dry-run", action="store_true", help="Print the counts, but write nothing to the database")
    h.set_defaults(func=cmd_hours)

    r = sub.add_parser("refresh",
                       help="Run the open data imports that are due (OSM and Foursquare weekly, Overture monthly)")
    r.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    r.add_argument("--source", action="append", choices=sorted(refresh.SCHEDULE),
                   help="Only this source (repeat for more). Default: every source that is due")
    r.add_argument("--force", action="store_true", help="Run the chosen sources even if they are not due")
    r.add_argument("--accept-drift", action="store_true",
                   help="Load a run whose place count is more than 5%% off the last run, after a person has checked it")
    r.add_argument("--osm-input",
                   help="Use a saved Overpass JSON file or .osm.pbf instead of downloading the Geofabrik extract")
    r.add_argument("--overture-input", help="Use a saved Overture Parquet or ndjson file instead of pulling Overture")
    r.add_argument("--fsq-input", help="Foursquare open places file or folder (default: $INGEST_FSQ_PATH)")
    r.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    r.add_argument("--dry-run", action="store_true", help="Pull and count; write nothing (no database, no run record)")
    r.set_defaults(func=cmd_refresh)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
