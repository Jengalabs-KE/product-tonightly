"""Command line for the OpenStreetMap step: python -m tonightly_ingest.cli osm --area nairobi

Run it after the Overture import (python -m tonightly_ingest overture), so OSM venues can join the
Overture places already loaded. It prints the counts: loaded, matched, new and unsure.

And for opening hours: python -m tonightly_ingest.cli hours
It gives places with no hours the opening hours their OpenStreetMap record already holds, with the
OSM source and credit kept. It reads the database only (no network) and prints the counts.

And for things to do: python -m tonightly_ingest.cli activities --area nairobi
It reads the same OpenStreetMap extract and writes public.activities with the OSM credit.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from collections import Counter
from pathlib import Path

import duckdb
import psycopg

from . import activities, hours, match, osm, overture
from .areas import AREAS
from .categories import ACTIVITY_KINDS, PLACE_CATEGORIES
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


def osm_extract(args: argparse.Namespace) -> Path:
    """The Overpass JSON file to read: --input, else the cached extract, else one pull."""
    if args.input:
        return Path(args.input)
    path = DATA_DIR / f"osm-{args.area}.json"
    if path.exists() and not args.refresh:
        print(f"Using cached extract {path}")
    else:
        print(f"Pulling OpenStreetMap venues for {args.area} from the Overpass API (one request) ...")
        t = time.time()
        osm.fetch_overpass(AREAS[args.area], path)
        print(f"  done in {time.time() - t:.0f}s -> {path}")
    return path


def cmd_osm(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    path = osm_extract(args)
    elements, version = osm.read_elements(path)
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


def cmd_activities(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    elements, version = osm.read_elements(osm_extract(args))
    places = list(osm.shape(elements, bbox, version))
    found = [a for a in activities.select(places) if not a.hit.closed]
    print_counts(
        f"{len(found):,} open activity records in OpenStreetMap {version} ({args.area}), by kind",
        {k: sum(a.hit.kind == k for a in found) for k in ACTIVITY_KINDS},
    )
    if args.dry_run:
        print("\nDry run: nothing written to the database.")
        return 0

    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    with psycopg.connect(db_url) as conn:
        report = activities.load_activities(conn, places, bbox, version)
        conn.commit()
    print_counts(f"Things to do load ({args.area})", report.__dict__)
    print(f"\nEvery value is filed under the OpenStreetMap source. Credit: {osm.ATTRIBUTION}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tonightly_ingest.cli")
    sub = parser.add_subparsers(dest="command", required=True)

    q = sub.add_parser("osm", help="Import OpenStreetMap venues for an area and join them to Overture places")
    q.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    q.add_argument("--input", help="Use a local Overpass JSON file instead of pulling the area")
    q.add_argument("--refresh", action="store_true", help="Pull again even if a cached extract exists")
    q.add_argument("--overture-input",
                   help="Dry run: Overture Parquet or ndjson to match against (default: newest cached extract)")
    q.add_argument("--review-file", help="Also write the unsure matches to this JSON-lines file")
    q.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    q.add_argument("--dry-run", action="store_true", help="Shape and match, but do not write to the database")
    q.set_defaults(func=cmd_osm)

    h = sub.add_parser("hours", help="Give places with no hours the opening hours their OpenStreetMap record holds")
    h.add_argument("--area", choices=sorted(AREAS), help="Only places inside this area's box (default: every place)")
    h.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    h.add_argument("--dry-run", action="store_true", help="Print the counts, but write nothing to the database")
    h.set_defaults(func=cmd_hours)

    a = sub.add_parser("activities", help="Load things to do from the OpenStreetMap extract (run after osm)")
    a.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    a.add_argument("--input", help="Use a local Overpass JSON file instead of pulling the area")
    a.add_argument("--refresh", action="store_true", help="Pull again even if a cached extract exists")
    a.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    a.add_argument("--dry-run", action="store_true", help="Print the counts by kind, but write nothing")
    a.set_defaults(func=cmd_activities)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
