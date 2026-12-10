"""Command line for the OpenStreetMap step: python -m tonightly_ingest.cli osm --area nairobi

Run it after the Overture import (python -m tonightly_ingest overture), so OSM venues can join the
Overture places already loaded. It prints the counts: loaded, matched, new and unsure.

And for opening hours: python -m tonightly_ingest.cli hours
It gives places with no hours the opening hours their OpenStreetMap record already holds, with the
OSM source and credit kept. It reads the database only (no network) and prints the counts.

And to run whatever open data is due (OSM weekly, Overture
checked weekly, Wikidata monthly):
python -m tonightly_ingest.cli refresh --area nairobi
It writes a run record, sends places that vanished from a new extract to a person as "may have
closed" (nothing is deleted), and exits non-zero if the place count is more than 5% off the last run.

And Wikidata venues (off until its robots.txt allows the query; see wikidata.py):
python -m tonightly_ingest.cli wikidata --area nairobi --dry-run --input saved-reply.json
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

from . import geofabrik, geonames, hours, match, osm, overture, refresh, switch, wikidata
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


def _db_connect(args: argparse.Namespace):
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    return partial(psycopg.connect, db_url) if db_url else None


def cmd_osm(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    fetched_at = None
    if args.input:
        path = Path(args.input)
    else:
        why = switch.make_gate(_db_connect(args))("osm")  # before any request
        if why:
            print(f"OpenStreetMap skipped: {why}. Nothing was requested or written.")
            return 0
        if args.fetch == "overpass":
            path = DATA_DIR / f"osm-{args.area}.json"
            if path.exists() and not args.refresh:
                print(f"Using cached extract {path}")
            else:
                print(f"Pulling OpenStreetMap venues for {args.area} from the Overpass API (one request) ...")
                t = time.time()
                osm.fetch_overpass(bbox, path)
                print(f"  done in {time.time() - t:.0f}s -> {path}")
        else:
            try:
                path, fetched_at = refresh.osm_extract(args.area, bbox, DATA_DIR, "geofabrik")
            except geofabrik.DownloadOff as exc:
                print(f"OpenStreetMap skipped: {exc}. Nothing was requested or written.")
                return 0

    if path.suffix in (".pbf", ".osm"):
        elements, version = refresh.read_osm_file(path, bbox)
    else:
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
        try:
            report, result = osm.load_osm(conn, places, bbox, version, fetched_at)
        except switch.SourceStopped as exc:  # flipped after the download: nothing written
            conn.rollback()
            print(f"OpenStreetMap skipped: {exc}")
            return 0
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


def cmd_refresh(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    if args.accept_drift and len(set(args.source or ())) != 1:
        print(refresh.ACCEPT_DRIFT_NEEDS_ONE_SOURCE, file=sys.stderr)
        return 2
    db = _db_connect(args)
    connect = None
    if not args.dry_run:
        if db is None:
            print("DATABASE_URL is not set.", file=sys.stderr)
            return 2
        connect = db  # a live run needs a database; a dry run needs none

    inputs = {"osm": args.osm_input, "overture": args.overture_input}
    switch_gate = switch.make_gate(db, lambda source: bool(inputs.get(source)))
    outcomes = refresh.run_due(
        area=args.area,
        data_dir=DATA_DIR,
        pullers=refresh.make_pullers(
            bbox, DATA_DIR, args.osm_input, args.overture_input, args.osm_fetch, wikidata_input=args.wikidata_input,
            contact=os.environ.get("INGEST_CONTACT"), wikidata_check=wikidata_switch(args.db_url)),
        sources=args.source,
        force=args.force,
        reload=args.reload,
        dry_run=args.dry_run,
        accept_drift=args.accept_drift,
        connect=connect,
        # Read before any request. Wikidata's puller reads its own switch: a skip there leaves no run record.
        gate=lambda source: None if source == "wikidata" else switch_gate(source),
        probes=refresh.make_probes(args.overture_input),
    )
    print(f"Open data refresh ({args.area})" + (" (dry run)" if args.dry_run else ""))
    for outcome in outcomes:
        print(refresh.describe(outcome))
    print(f"\nCredit: {osm.ATTRIBUTION}; {overture.BASE_ATTRIBUTION}; {wikidata.ATTRIBUTION} (CC0)")
    return refresh.exit_code(outcomes)


def wikidata_switch(db_url: str | None):
    """A check that reads the `wikidata` kill switch, or None with no database to read it from."""
    url = db_url or os.environ.get("DATABASE_URL")
    if not url:
        return None

    def check() -> str | None:
        with psycopg.connect(url) as conn:
            return wikidata.source_state(conn)

    return check


def cmd_wikidata(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    check = wikidata_switch(args.db_url)
    if not args.dry_run and check is None:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    try:
        if check is not None:
            stopped = check()
            if stopped:
                print(f"Wikidata skipped: {stopped}; nothing fetched or written.")
                return 0
        if args.input:
            path = Path(args.input)
        else:
            path = DATA_DIR / f"wikidata-{args.area}.json"
            if path.exists() and not args.refresh:
                print(f"Using cached reply {path}")
            elif check is None:
                print("Wikidata skipped: no database to read the source switch from, so nothing is fetched. "
                      "Pass --input or set DATABASE_URL.")
                return 0
            else:
                print(f"Asking the Wikidata query service for {args.area} venues (one request) ...")
                wikidata.fetch(bbox, path, contact=os.environ.get("INGEST_CONTACT"))
        rows, fetched_at, version = wikidata.read_reply(path)
    except wikidata.SourceSkipped as skip:
        print(f"Wikidata skipped: {skip}")
        return 0
    places = list(wikidata.shape(rows, bbox, fetched_at, version))
    print_categories(f"Shaped {len(places):,} venues from Wikidata ({version}, {args.area})",
                     Counter(p.category for p in places))
    print(f"  closed in Wikidata {sum(p.status == match.CLOSED for p in places):>7,}")
    if args.dry_run:
        print(f"\nDry run: nothing written to the database. Credit: {wikidata.ATTRIBUTION} (CC0)")
        return 0
    with psycopg.connect(args.db_url or os.environ["DATABASE_URL"]) as conn:
        try:
            report = wikidata.load_wikidata(conn, places, bbox)
        except wikidata.SourceSkipped as skip:
            conn.rollback()
            print(f"Wikidata skipped: {skip}")
            return 0
        conn.commit()
    print_counts(f"Wikidata load ({args.area})", report.__dict__)
    print(f"\nCredit: {wikidata.ATTRIBUTION} (CC0)")
    return 0


def cmd_geonames(args: argparse.Namespace) -> int:
    """GeoNames area names (weekly). Names of areas only: nothing becomes a place card."""
    geo = geonames.load_geo(Path(args.geo_dir) if args.geo_dir else None)
    connect = None
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if db_url:
        connect = partial(psycopg.connect, db_url)
    elif not (args.dry_run and args.input):
        print("DATABASE_URL is not set (only a dry run with --input needs no database).", file=sys.stderr)
        return 2
    if args.alternates and not args.input:
        print("--alternates goes with --input.", file=sys.stderr)
        return 2
    inputs = (Path(args.input), Path(args.alternates) if args.alternates else None) if args.input else None
    min_rows = (args.min_rows, args.min_rows) if args.min_rows is not None else (
        geonames.MIN_DUMP_ROWS, geonames.MIN_ALTERNATE_ROWS)
    outcome = geonames.run(
        data_dir=DATA_DIR, geo=geo, area=args.area, connect=connect, input_paths=inputs, force=args.force,
        dry_run=args.dry_run, accept_drift=args.accept_drift, min_rows=min_rows,
    )
    for line in geonames.describe(outcome, geo):
        print(line)
    return geonames.exit_code(outcome)


def cmd_geonames_takedown(args: argparse.Namespace) -> int:
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    try:
        with psycopg.connect(db_url) as conn:
            takedown_id = geonames.take_down(conn, geonameid=args.geonameid, name=args.name, reason=args.reason,
                                             by=args.by)
            conn.commit()
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    print(f"Taken down ({takedown_id}): hidden from reads now, and the next GeoNames load will not write it again.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tonightly_ingest.cli")
    sub = parser.add_subparsers(dest="command", required=True)

    q = sub.add_parser("osm", help="Import OpenStreetMap venues for an area and join them to Overture places")
    q.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    q.add_argument("--input", help="Use a saved file instead of pulling: Overpass JSON, or a Geofabrik .osm.pbf/.osm")
    q.add_argument("--fetch", choices=refresh.OSM_FETCHES, default="geofabrik",
                   help="Where to pull from when no --input is given (default: geofabrik; overpass only on request)")
    q.add_argument("--refresh", action="store_true", help="Overpass: pull again even if a cached extract exists")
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

    r = sub.add_parser("refresh", help="Run the open data imports that are due (OSM and Overture weekly)")
    r.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    r.add_argument("--source", action="append", choices=sorted(refresh.SCHEDULE),
                   help="Only this source (repeat for more). Default: every source that is due")
    r.add_argument("--force", action="store_true",
                   help="Run the chosen sources even if not due (an unchanged Overture release is not reloaded)")
    r.add_argument("--reload", action="store_true",
                   help="Load again even if not due and the release is unchanged (after a database rebuild or purge)")
    r.add_argument("--accept-drift", action="store_true",
                   help="Load a run whose place count is more than 5%% off the last run, after a person has checked it")
    r.add_argument("--osm-input",
                   help="Use a saved file instead of pulling OpenStreetMap: Overpass JSON or a Geofabrik .osm.pbf/.osm")
    r.add_argument("--osm-fetch", choices=refresh.OSM_FETCHES, default="geofabrik",
                   help="Where OpenStreetMap is pulled from (default: geofabrik; overpass only on request)")
    r.add_argument("--overture-input", help="Use a saved Overture Parquet or ndjson file instead of pulling Overture")
    r.add_argument("--wikidata-input", help="Use a saved Wikidata query reply (JSON) instead of asking the service")
    r.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    r.add_argument("--dry-run", action="store_true", help="Pull and count; write nothing (no database, no run record)")
    r.set_defaults(func=cmd_refresh)

    w = sub.add_parser("wikidata", help="Import Wikidata venues for an area (fills gaps; joins existing places)")
    w.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    w.add_argument("--input", help="Use a saved Wikidata query reply (JSON) instead of asking the service")
    w.add_argument("--refresh", action="store_true", help="Ask the service again even if a cached reply exists")
    w.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    w.add_argument("--dry-run", action="store_true", help="Shape and count; write nothing")
    w.set_defaults(func=cmd_wikidata)

    g = sub.add_parser("geonames", help="Load GeoNames area names for Nairobi (weekly; names only, no place cards)")
    g.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    g.add_argument("--input", help="Use a saved KE.zip instead of pulling GeoNames")
    g.add_argument("--alternates", help="With --input: the saved alternate names zip (alternatenames/KE.zip)")
    g.add_argument("--min-rows", type=int, help="Fewest rows a file may have before it counts as cut short")
    g.add_argument("--geo-dir", help="Folder with the Nairobi county, ward and launch-area files "
                                     "(default: packages/geo/data/source, or $INGEST_GEO_DIR)")
    g.add_argument("--force", action="store_true", help="Pull even if the weekly run is not due")
    g.add_argument("--accept-drift", action="store_true",
                   help="Load a run whose name count is more than 5%% off the last run, after a person has checked it")
    g.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    g.add_argument("--dry-run", action="store_true", help="Count per launch area; write nothing")
    g.set_defaults(func=cmd_geonames)

    t = sub.add_parser("geonames-takedown", help="Take down one GeoNames ID, one name, or one name on one ID")
    t.add_argument("--geonameid", help="The GeoNames ID to hide")
    t.add_argument("--name", help="The name to hide (case and spacing do not count)")
    t.add_argument("--reason", required=True, help="Why, e.g. the takedown request reference")
    t.add_argument("--by", default="operator", help="Who asked (a role or request reference, not a person's name)")
    t.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    t.set_defaults(func=cmd_geonames_takedown)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
