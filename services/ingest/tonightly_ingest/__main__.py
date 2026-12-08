"""Command line: python -m tonightly_ingest overture --area nairobi"""

from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter
from functools import partial
from pathlib import Path

import psycopg

from . import overture
from .areas import AREAS
from .categories import PLACE_CATEGORIES
from .load import category_counts, load_overture
from .switch import SourceStopped, make_gate

DATA_DIR = Path(os.environ.get("INGEST_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))


def print_counts(title: str, counts: dict[str, int]) -> None:
    total = sum(counts.values())
    print(f"\n{title}")
    for cat in sorted(PLACE_CATEGORIES, key=lambda c: -counts.get(c, 0)):
        print(f"  {cat:<12} {counts.get(cat, 0):>7,}")
    print(f"  {'total':<12} {total:>7,}")


def cmd_overture(args: argparse.Namespace) -> int:
    bbox = AREAS[args.area]
    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not args.input:  # the switch is read before any request to Overture
        why = make_gate(partial(psycopg.connect, db_url) if db_url else None)("overture")
        if why:
            print(f"Overture skipped: {why}. Nothing was requested or written.")
            return 0
    con = overture.connect()

    if args.input:
        parquet = Path(args.input)
        release = args.release or "local-file"
    else:
        release = args.release or overture.latest_release()
        parquet = DATA_DIR / f"overture-{release}-{args.area}.parquet"
        if parquet.exists() and not args.refresh:
            print(f"Using cached extract {parquet}")
        else:
            print(f"Pulling Overture {release} places for {args.area} ...")
            t = time.time()
            overture.extract_area(con, release, bbox, parquet)
            print(f"  done in {time.time() - t:.0f}s -> {parquet}")

    overture.load_parquet_as_src(con, parquet)
    rows = overture.transform(con, bbox, release)
    shaped = Counter(r.category for r in rows)
    print_counts(f"Shaped {len(rows):,} named places from Overture {release} ({args.area})", shaped)

    if args.dry_run:
        print("\nDry run: nothing written.")
        return 0

    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    with psycopg.connect(db_url) as conn:
        try:
            report = load_overture(conn, rows, release)
        except SourceStopped as exc:  # flipped after the download: nothing written
            conn.rollback()
            print(f"\nOverture skipped: {exc}")
            return 0
        conn.commit()
        print(f"\nLoaded: {report.note()}")
        in_db = dict(category_counts(conn, bbox))
    print_counts(f"Places in the database for {args.area} (not permanently closed)", in_db)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tonightly_ingest")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("overture", help="Import Overture Maps places for an area")
    p.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    p.add_argument("--release", help="Overture release, e.g. 2026-11-18.0 (default: latest)")
    p.add_argument("--input", help="Use a local Parquet file instead of the public release")
    p.add_argument("--refresh", action="store_true", help="Pull again even if a cached extract exists")
    p.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    p.add_argument("--dry-run", action="store_true", help="Shape and count, but do not write")
    p.set_defaults(func=cmd_overture)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
