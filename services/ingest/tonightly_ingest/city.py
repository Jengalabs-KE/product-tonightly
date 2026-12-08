"""City pack: load a city's places from one small city file.

    python -m tonightly_ingest.city load --city mombasa --dry-run --osm-input F --overture-input F
    python -m tonightly_ingest.city load --city mombasa

A city file (config/cities/<id>.toml) holds the id, name, country, time zone, currency and box. The
command registers the city in the database (never launched), writes an EMPTY discovery config for it
(no source switched on), and, when you pass saved extracts, loads the places the same way the
Nairobi steps do. It never fetches from the network. A dry run reads saved files only and writes
nothing: no database, no network, no file.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tomllib
import unicodedata
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

import duckdb
import psycopg

from . import match, osm, overture
from .areas import BBox
from .categories import PLACE_CATEGORIES

CITIES_DIR = Path(__file__).resolve().parent.parent / "config" / "cities"
DEFAULT_CONFIG_DIR = Path(__file__).resolve().parents[2] / "discovery" / "config" / "cities"

WORLD = BBox(min_lng=-180.0, min_lat=-90.0, max_lng=180.0, max_lat=90.0)
STATUSES = ("draft", "live")
KEYS = ("id", "name", "country", "timezone", "currency", "bbox", "status")
ID_RE = re.compile(r"^[a-z0-9-]+$")  # the same rule as public.cities.slug


@dataclass(frozen=True)
class CityPack:
    id: str
    name: str
    country: str
    timezone: str
    currency: str
    bbox: BBox
    status: str


# City file -------------------------------------------------------------------------------------


def _fail(where: str, key: str, why: str) -> ValueError:
    return ValueError(f"city file {where}: key '{key}' {why}")


def _number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _text(data: dict, key: str, where: str) -> str:
    value = data[key]
    if not isinstance(value, str) or not value.strip():
        raise _fail(where, key, "must be a non-empty text")
    return value


def parse_pack(data: dict, where: str = "<text>") -> CityPack:
    """Check every key of a parsed city file. One clear ValueError naming the key, or a CityPack."""
    for key in KEYS:
        if key not in data:
            raise _fail(where, key, "is missing")
    for key in data:
        if key not in KEYS:
            raise _fail(where, key, "is not a known key")

    city_id = _text(data, "id", where)
    if not ID_RE.match(city_id):
        raise _fail(where, "id", "may only hold lower-case letters, digits and '-'")
    name = _text(data, "name", where)
    # The name is written into a TOML comment: a line break there would end the comment.
    if any(unicodedata.category(ch).startswith("C") for ch in name):
        raise _fail(where, "name", "may not hold line breaks or other control characters")

    country = _text(data, "country", where)
    if not re.fullmatch(r"[A-Z]{2}", country):
        raise _fail(where, "country", "must be two capital letters (ISO 3166-1), like KE")

    zone = _text(data, "timezone", where)
    try:
        ZoneInfo(zone)
    except (ValueError, OSError, KeyError):  # ZoneInfoNotFoundError is a KeyError
        raise _fail(where, "timezone", f"is not a time zone this system knows: {zone!r}") from None

    currency = _text(data, "currency", where)
    if not re.fullmatch(r"[A-Z]{3}", currency):
        raise _fail(where, "currency", "must be three capital letters (ISO 4217), like KES")

    raw = data["bbox"]
    if not isinstance(raw, list) or len(raw) != 4 or not all(_number(v) for v in raw):
        raise _fail(where, "bbox", "must be four numbers: [south, west, north, east]")
    south, west, north, east = (float(v) for v in raw)
    if not (-90 <= south <= 90 and -90 <= north <= 90 and -180 <= west <= 180 and -180 <= east <= 180):
        raise _fail(where, "bbox", "is outside the world (latitude -90 to 90, longitude -180 to 180)")
    if not south < north:
        raise _fail(where, "bbox", "needs south below north")
    if not west < east:
        raise _fail(where, "bbox", "needs west below east")

    status = data["status"]
    if status not in STATUSES:
        raise _fail(where, "status", f"must be one of {', '.join(STATUSES)}")

    return CityPack(
        id=city_id, name=name.strip(), country=country, timezone=zone, currency=currency,
        bbox=BBox(min_lng=west, min_lat=south, max_lng=east, max_lat=north), status=status,
    )


def load_pack(path_or_id: str | Path) -> CityPack:
    """Read a city file. An id (no folder, no .toml) means config/cities/<id>.toml beside the package."""
    text = str(path_or_id)
    by_id = os.sep not in text and "/" not in text and not text.endswith(".toml")
    if by_id:
        if not ID_RE.match(text):
            raise ValueError(f"city id {text!r}: may only hold lower-case letters, digits and '-'")
        path = CITIES_DIR / f"{text}.toml"
    else:
        path = Path(text)
    if not path.is_file():
        raise ValueError(f"no city file at {path}")
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as exc:
        raise ValueError(f"city file {path}: not valid TOML ({exc})") from None
    pack = parse_pack(data, str(path))
    if by_id and pack.id != text:
        raise _fail(str(path), "id", f"is {pack.id!r}, but the file is for {text!r}")
    return pack


# Empty discovery config --------------------------------------------------------------------------


def _s(value: str) -> str:
    """A TOML text value. JSON escapes are valid TOML escapes."""
    return json.dumps(value, ensure_ascii=True)


def render_discovery_config(pack: CityPack) -> str:
    """Text of an EMPTY discovery config: the city, the default rules, zero spend and no sources."""
    b = pack.bbox
    box = ", ".join(repr(v) for v in (b.min_lat, b.min_lng, b.max_lat, b.max_lng))
    return f"""\
# {pack.name}: sources and rules for the discovery pipeline.
# Written by `python -m tonightly_ingest.city load --city {pack.id}`. Empty on purpose: no source is
# switched on. Sources are added by hand after their terms are read.
# Paths are relative to services/discovery/. Nothing here needs a key or an account.

[city]
id = {_s(pack.id)}
name = {_s(pack.name)}
country = {_s(pack.country)}
timezone = {_s(pack.timezone)}
currency = {_s(pack.currency)}
bbox = [{box}]   # south, west, north, east
# Vendor review text: founder's call (docs/product/08). Off until he switches it on for this market.
vendor_review_text = false
areas = []

[rules]
publish_at = 0.90
queue_at = 0.60
hold_days = 7
spot_check_share = 0.05
new_source_checks = 20
paid_business_threshold = 10000.0
partnership_words = []

[schedule]
# The nightly crawl runs inside this window, in server time.
window = ["00:00", "06:00"]
finish_margin_minutes = 10
recheck_pages_per_tick = 60
tick_gap_minutes = 60

[schedule.budget]
max_fetches = 300
max_minutes = 45
# Zero spend: every money cap is zero.
max_cost_usd = 0
monthly_cap_usd = 0

[schedule.top_recheck]
limit = 300
every_days = 7
weeks_of_views = 4

[spend]
# While on, nothing is paid for. Only Nilay switches this off.
zero_spend = true

[render]
# Hosts whose pages may be opened in a headless browser. Empty: none is.
browser_allow = []
"""


# Dry run ---------------------------------------------------------------------------------------


@dataclass(frozen=True)
class DryRunReport:
    osm_version: str
    osm_shaped: int
    overture_shaped: int
    matched: int
    new: int
    unsure: int
    categories: dict[str, int]  # OSM venues shaped inside the box, by category
    osm_outside: int
    overture_outside: int


def _overture_rows(path: Path, bbox: BBox) -> list[overture.PlaceRow]:
    """Overture places from a Parquet extract, or ndjson in Overture's shape, inside the box."""
    con = duckdb.connect()
    try:
        if path.suffix == ".parquet":
            overture.load_parquet_as_src(con, path)
        else:
            quoted = str(path).replace("'", "''")
            con.execute(
                f"CREATE OR REPLACE TABLE src AS SELECT * FROM read_json('{quoted}', format = 'newline_delimited')"
            )
        return overture.transform(con, bbox, "file")
    finally:
        con.close()


def _venue(r: overture.PlaceRow) -> match.Venue:
    return match.Venue(r.overture_id, r.name, r.lng, r.lat, r.category, r.status, r.phone, r.website)


def dry_run(pack: CityPack, osm_input: Path, overture_input: Path) -> DryRunReport:
    """Shape and match two saved files inside the pack's box. No network, no database, no write."""
    elements, version = osm.read_elements(Path(osm_input))
    places = list(osm.shape(elements, pack.bbox, version))
    everywhere = list(osm.shape(elements, WORLD, version))
    rows = _overture_rows(Path(overture_input), pack.bbox)
    rows_everywhere = _overture_rows(Path(overture_input), WORLD)
    result = match.match([osm.as_venue(p) for p in places], [_venue(r) for r in rows])
    return DryRunReport(
        osm_version=version,
        osm_shaped=len(places),
        overture_shaped=len(rows),
        matched=len(result.matched),
        new=len(result.new),
        unsure=len(result.unsure),
        categories=dict(Counter(p.category for p in places)),
        osm_outside=len(everywhere) - len(places),
        overture_outside=len(rows_everywhere) - len(rows),
    )


# Command ---------------------------------------------------------------------------------------


def _print_counts(title: str, counts: dict[str, int]) -> None:
    print(f"\n{title}")
    for key, value in counts.items():
        print(f"  {key:<16} {value:>7,}")


def _print_dry_run(pack: CityPack, report: DryRunReport, overture_input: Path, config_path: Path) -> None:
    found = report.categories
    by_category = {c: found.get(c, 0) for c in sorted(PLACE_CATEGORIES, key=lambda c: -found.get(c, 0))}
    _print_counts(
        f"Shaped {report.osm_shaped:,} named venues from OpenStreetMap {report.osm_version} ({pack.id})", by_category
    )
    _print_counts(f"Overture places in the box ({pack.id})", {"shaped": report.overture_shaped})
    _print_counts(
        f"Match against {overture_input.name} (dry run)",
        {"loaded": report.osm_shaped, "matched": report.matched, "new": report.new, "unsure": report.unsure},
    )
    _print_counts(
        "Outside the box (not counted above)",
        {"osm_outside": report.osm_outside, "overture_outside": report.overture_outside},
    )
    print(f"\nDiscovery config would be written to {config_path}")
    print("Dry run: nothing written.")


def _register(db_url: str, pack: CityPack) -> tuple[str, bool]:
    """Add the city to public.cities (never launched). Returns the city id and whether it was new."""
    b = pack.bbox
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT city_id::text, created FROM private.city_pack_register(%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (pack.id, pack.name, pack.country, pack.timezone, pack.currency,
                 b.min_lat, b.min_lng, b.max_lat, b.max_lng),
            )
            row = cur.fetchone()
        conn.commit()
    return row[0], bool(row[1])


def _load_places(db_url: str, pack: CityPack, osm_input: Path, overture_input: Path) -> dict[str, int]:
    """Load saved extracts into the database the way the Nairobi steps do (Overture, then OpenStreetMap)."""
    from .load import load_places

    rows = _overture_rows(overture_input, pack.bbox)
    elements, version = osm.read_elements(osm_input)
    places = list(osm.shape(elements, pack.bbox, version))
    with psycopg.connect(db_url) as conn:
        load_places(conn, rows, "local-file")
        report, _ = osm.load_osm(conn, places, pack.bbox, version)
        conn.commit()
    return {"overture_loaded": len(rows), **report.__dict__}


def _write_config(pack: CityPack, config_dir: Path) -> str:
    """Write the empty discovery config. Never overwrites a file that is already there."""
    path = config_dir / f"{pack.id}.toml"
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("x", encoding="utf-8") as fh:
            fh.write(render_discovery_config(pack))
    except FileExistsError:
        return f"Discovery config already exists, left as it is: {path}"
    return f"Wrote empty discovery config (no sources on): {path}"


def cmd_load(args: argparse.Namespace) -> int:
    try:
        pack = load_pack(args.city)
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    osm_input = Path(args.osm_input) if args.osm_input else None
    overture_input = Path(args.overture_input) if args.overture_input else None
    config_dir = Path(args.config_dir) if args.config_dir else DEFAULT_CONFIG_DIR

    if args.dry_run:
        if osm_input is None or overture_input is None:
            print("A dry run reads saved files only: pass both --osm-input and --overture-input.", file=sys.stderr)
            return 2
    elif (osm_input is None) != (overture_input is None):
        print("Pass both --osm-input and --overture-input, or neither.", file=sys.stderr)
        return 2
    for path in (osm_input, overture_input):
        if path is not None and not path.is_file():
            print(f"Input file not found: {path}", file=sys.stderr)
            return 2

    if args.dry_run:
        report = dry_run(pack, osm_input, overture_input)
        _print_dry_run(pack, report, overture_input, config_dir / f"{pack.id}.toml")
        return 0

    db_url = args.db_url or os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    if osm_input is not None and pack.status == "draft":
        print(f"{pack.id} is still a draft: check its box on the map, then set status = \"live\" in its city file "
              "before loading places. Nothing was written.", file=sys.stderr)
        return 2

    try:
        city_id, created = _register(db_url, pack)
    except psycopg.Error as exc:
        # The database refuses a box that overlaps or touches another city's box; or it is not reachable.
        lines = (exc.diag.message_primary or str(exc)).strip().splitlines()
        reason = lines[0].rstrip(".") if lines else type(exc).__name__
        print(f"error: {reason}. Nothing was written.", file=sys.stderr)
        return 2
    print(f"City {pack.id}: {'registered (launched = false)' if created else 'already in the database, left as it is'} "
          f"[{city_id}]")
    print(_write_config(pack, config_dir))
    if osm_input is None:
        print("No places loaded: pass --osm-input and --overture-input, or run the import steps with a box.")
        return 0
    _print_counts(f"Places loaded ({pack.id})", _load_places(db_url, pack, osm_input, overture_input))
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tonightly_ingest.city")
    sub = parser.add_subparsers(dest="command", required=True)

    q = sub.add_parser("load", help="Register a city and load its places from a city file")
    q.add_argument("--city", required=True, help="A city id (config/cities/<id>.toml) or the path of a city file")
    q.add_argument("--dry-run", action="store_true", help="Count only: read saved files, write nothing")
    q.add_argument("--osm-input", help="Saved Overpass JSON file for the city")
    q.add_argument("--overture-input", help="Saved Overture Parquet or ndjson file for the city")
    q.add_argument("--config-dir",
                   help="Where the empty discovery config goes (default: services/discovery/config/cities)")
    q.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    q.set_defaults(func=cmd_load)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
