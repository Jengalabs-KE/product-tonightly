"""GeoNames area names: the names people use for Nairobi's neighbourhoods, estates and localities.

    python -m tonightly_ingest.cli geonames --dry-run --input KE.zip --alternates alternates-KE.zip
    python -m tonightly_ingest.cli geonames                     # weekly pull and load (needs the database)
    python -m tonightly_ingest.cli geonames-takedown --geonameid 123 --reason "request 2026-12-09"

These are names of areas, not venues. Nothing here becomes a place card, and a launch area's name or
shape is never changed: each name only records which launch area its point falls in (or none).

Rules for the source (DECISIONS 46, and the source check in services/ingest/README.md):
  * Source tag `geonames`. Every row carries its GeoNames ID, page URL, licence, credit, extract
    version and fetch time.
  * Kill switch: `public.sources.paused` / `opted_out` for `geonames` is read before any request.
    A stopped source is skipped: nothing is fetched and nothing is written.
  * robots.txt of download.geonames.org is read at run time. A refusal loads nothing. (On 8 Dec 2026
    it refused every path, so the source ships paused; see the README.)
  * At most one pull a week, `If-Modified-Since` so an unchanged file is not sent again, a plain
    User-Agent with no personal contact, back-off on 429 and 5xx, a pause between requests.
  * A broken or short file raises and nothing is loaded. Zip members are read by exact name, in
    memory; nothing is unpacked to disk.
  * Takedown: a suppression record (`public.area_name_takedowns`) for one GeoNames ID, one name, or
    one name on one ID. Reads hide it at once; the loader never writes it again.
  * A name gone from a new dump is marked gone (`gone_at`), never deleted. The 5% drift stop applies.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import time
import urllib.error
import urllib.request
import uuid
import zipfile
from collections import Counter
from collections.abc import Callable, Iterable, Mapping, Sequence
from contextlib import AbstractContextManager
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Literal
from urllib.robotparser import RobotFileParser

from . import refresh

SOURCE = "geonames"
ROBOTS_URL = "https://download.geonames.org/robots.txt"
DUMP_URL = "https://download.geonames.org/export/dump/KE.zip"
ALTERNATES_URL = "https://download.geonames.org/export/dump/alternatenames/KE.zip"
DUMP_MEMBER = "KE.txt"  # the only member read from KE.zip
ALTERNATES_MEMBER = "KE.txt"  # the only member read from alternatenames/KE.zip
USER_AGENT = "PlansyOpenData/0.1 (weekly open-data refresh of area names)"
LICENCE = "CC BY 4.0"
LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/"
CREDIT = "Area names: GeoNames (www.geonames.org), CC BY 4.0"
PAGE_URL = "https://www.geonames.org/{}"

SCHEDULE = refresh.Schedule(interval=timedelta(days=7), late_after=timedelta(days=8))

# The Kenya dump held about 40,000 rows on 8 Dec 2026. Far fewer means a cut-off or wrong file.
MIN_DUMP_ROWS = 5_000
MIN_ALTERNATE_ROWS = 1_000
DUMP_COLUMNS = 19  # readme.txt, table 'geoname'
ALTERNATE_COLUMNS = 10  # readme.txt, table 'alternate names V2'

# Areas, neighbourhoods and well-known localities only (geonames.org/export/codes.html).
# Left out on purpose: historical, abandoned and destroyed places (PPLH, PPLQ, PPLW, PPLCH), and
# every venue-like class (S: spots and buildings, H: water, T: terrain, R: roads, V: vegetation).
ALLOWED_FEATURES: dict[str, frozenset[str]] = {
    "P": frozenset({"PPL", "PPLX", "PPLL", "PPLS", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"}),
    "L": frozenset({"LCTY", "AREA"}),
    "A": frozenset({"ADM3", "ADM4", "ADM5"}),
}
# Alternate names kept: English, Swahili, and names with no language. Links (link, wkdt), codes
# (iata, icao, faac, unlc, abbr) and postal entries (post) and every other language are dropped.
KEEP_LANGUAGES = frozenset({"en", "sw", ""})

DEFAULT_GEO_DIR = Path(__file__).resolve().parents[3] / "packages" / "geo" / "data" / "source"


class BrokenFile(Exception):
    """A download or input file that is damaged, cut short or not in the expected shape."""


class RobotsRefused(Exception):
    """robots.txt does not allow the pull."""


class FetchFailed(Exception):
    """The server kept failing after the back-off, or answered with something unexpected."""


# Shapes: point in polygon, no geometry library needed ---------------------------------------------

Ring = tuple[tuple[float, float], ...]
Polygon = tuple[Ring, ...]  # outer ring, then holes


def _in_ring(x: float, y: float, ring: Ring) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


@dataclass(frozen=True)
class Shape:
    polygons: tuple[Polygon, ...]

    @classmethod
    def from_geometry(cls, geometry: Mapping[str, Any]) -> Shape:
        kind, coords = geometry["type"], geometry["coordinates"]
        polys = [coords] if kind == "Polygon" else coords if kind == "MultiPolygon" else None
        if polys is None:
            raise ValueError(f"not an area shape: {kind}")
        return cls(tuple(tuple(tuple((float(p[0]), float(p[1])) for p in ring) for ring in poly) for poly in polys))

    def contains(self, lng: float, lat: float) -> bool:
        for outer, *holes in self.polygons:
            if _in_ring(lng, lat, outer) and not any(_in_ring(lng, lat, h) for h in holes):
                return True
        return False


@dataclass(frozen=True)
class LaunchArea:
    slug: str
    name: str
    wards: tuple[Shape, ...]
    cut: tuple[float, float, float, float] | None  # west, south, east, north

    def contains(self, lng: float, lat: float) -> bool:
        if self.cut is not None:
            w, s, e, n = self.cut
            if not (w <= lng <= e and s <= lat <= n):
                return False
        return any(w.contains(lng, lat) for w in self.wards)


@dataclass(frozen=True)
class Geo:
    county: Shape
    areas: tuple[LaunchArea, ...]  # in file order: an earlier area wins where two overlap

    def area_of(self, lng: float, lat: float) -> str | None:
        for area in self.areas:
            if area.contains(lng, lat):
                return area.slug
        return None


def geo_dir() -> Path:
    return Path(os.environ.get("INGEST_GEO_DIR", DEFAULT_GEO_DIR))


def load_geo(folder: Path | None = None) -> Geo:
    """Nairobi county and the nine launch areas, read from packages/geo/data/source (read only)."""
    folder = Path(folder or geo_dir())
    county = json.loads((folder / "nairobi-county.geojson").read_text())
    wards = json.loads((folder / "nairobi-wards.geojson").read_text())
    launch = json.loads((folder / "launch-areas.json").read_text())
    county_shape = Shape(tuple(p for f in county["features"] for p in Shape.from_geometry(f["geometry"]).polygons))
    by_ward = {f["properties"]["ward"]: Shape.from_geometry(f["geometry"]) for f in wards["features"]}
    areas = []
    for a in launch["areas"]:
        missing = [w for w in a["wards"] if w not in by_ward]
        if missing:
            raise ValueError(f"launch area {a['id']!r} names wards not in nairobi-wards.geojson: {missing}")
        cut = tuple(float(v) for v in a["cut"]) if a.get("cut") else None
        areas.append(LaunchArea(a["id"], a["name"], tuple(by_ward[w] for w in a["wards"]), cut))  # type: ignore[arg-type]
    return Geo(county_shape, tuple(areas))


# Reading the files ---------------------------------------------------------------------------------


def read_member(zip_bytes: bytes, member: str) -> str:
    """The text of one member, by exact name, read in memory. A damaged zip raises BrokenFile."""
    try:
        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
            if member not in z.namelist():
                raise BrokenFile(f"the zip has no member named {member!r}")
            data = z.read(member)  # checks the CRC: a damaged member raises BadZipFile
    except (zipfile.BadZipFile, zipfile.LargeZipFile, EOFError) as exc:
        raise BrokenFile(f"damaged zip: {exc}") from exc
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise BrokenFile(f"{member} is not UTF-8: {exc}") from exc


@dataclass(frozen=True)
class Record:
    geonameid: str
    name: str
    ascii_name: str
    feature_class: str
    feature_code: str
    lat: float
    lng: float
    modified: str  # the source's own modification date, YYYY-MM-DD


def _lines(text: str, what: str) -> list[str]:
    if text and not text.endswith("\n"):
        raise BrokenFile(f"{what} does not end with a newline: cut short")
    return [line for line in text.split("\n") if line.strip()]


def parse_dump(text: str, min_rows: int = MIN_DUMP_ROWS) -> list[Record]:
    """Every row of the country dump. Any row out of shape, or too few rows, raises BrokenFile."""
    out: list[Record] = []
    for n, line in enumerate(_lines(text, "the dump"), start=1):
        cols = line.split("\t")
        if len(cols) != DUMP_COLUMNS:
            raise BrokenFile(f"dump line {n}: {len(cols)} columns, expected {DUMP_COLUMNS}")
        try:
            lat, lng = float(cols[4]), float(cols[5])
            date.fromisoformat(cols[18])
            int(cols[0])
        except ValueError as exc:
            raise BrokenFile(f"dump line {n}: {exc}") from exc
        out.append(Record(cols[0], cols[1].strip(), cols[2].strip(), cols[6], cols[7], lat, lng, cols[18]))
    if len(out) < min_rows:
        raise BrokenFile(f"the dump has {len(out):,} rows, fewer than the {min_rows:,} expected: cut short?")
    return out


def _url_like(name: str) -> bool:
    low = name.lower()
    return "://" in low or low.startswith("www.")


def parse_alternates(text: str, min_rows: int = MIN_ALTERNATE_ROWS) -> dict[str, list[tuple[str, str]]]:
    """GeoNames ID -> [(name, language)] for English, Swahili and no-language names only."""
    out: dict[str, list[tuple[str, str]]] = {}
    rows = 0
    for n, line in enumerate(_lines(text, "the alternate names file"), start=1):
        cols = line.split("\t")
        if len(cols) != ALTERNATE_COLUMNS:
            raise BrokenFile(f"alternate names line {n}: {len(cols)} columns, expected {ALTERNATE_COLUMNS}")
        rows += 1
        geonameid, lang, name = cols[1], cols[2].strip().lower(), cols[3].strip()
        if lang not in KEEP_LANGUAGES or not name or _url_like(name):
            continue
        out.setdefault(geonameid, []).append((name, lang))
    if rows < min_rows:
        raise BrokenFile(f"the alternate names file has {rows:,} rows, fewer than the {min_rows:,} expected")
    return out


# Shaping: allowed area names inside Nairobi --------------------------------------------------------


def name_key(name: str) -> str:
    """The form two spellings are compared in: case and spacing do not count."""
    return " ".join(name.casefold().split())


@dataclass(frozen=True)
class NameRow:
    """One stored row: one name of one GeoNames record."""

    geonameid: str
    name: str
    language: str | None  # 'en', 'sw', or None (no language, or the record's own name)
    kind: Literal["name", "ascii", "alternate"]
    feature_code: str
    lng: float
    lat: float
    area: str | None  # launch area slug, or None outside the launch areas
    modified: str

    @property
    def name_key(self) -> str:
        return name_key(self.name)

    @property
    def key(self) -> str:
        return f"{self.geonameid}|{self.name_key}"


def allowed(record: Record) -> bool:
    return record.feature_code in ALLOWED_FEATURES.get(record.feature_class, frozenset())


def shape(records: Iterable[Record], alternates: Mapping[str, Sequence[tuple[str, str]]], geo: Geo) -> list[NameRow]:
    """Allowed records inside the Nairobi county polygon, one row per distinct name."""
    rows: list[NameRow] = []
    for r in records:
        if not allowed(r) or not geo.county.contains(r.lng, r.lat):
            continue
        area = geo.area_of(r.lng, r.lat)
        names: list[tuple[str, str | None, Literal["name", "ascii", "alternate"]]] = [
            (r.name, None, "name"), (r.ascii_name, None, "ascii"),
            *((n, lang or None, "alternate") for n, lang in alternates.get(r.geonameid, ())),
        ]
        seen: set[str] = set()
        for text, lang, kind in names:
            key = name_key(text)
            if not key or key in seen:
                continue
            seen.add(key)
            rows.append(NameRow(r.geonameid, text, lang, kind, r.feature_code, r.lng, r.lat, area, r.modified))
    return rows


def area_counts(rows: Iterable[NameRow], geo: Geo) -> dict[str, tuple[int, int]]:
    """Per launch area (and 'no launch area'): (GeoNames records, names)."""
    records: dict[str, set[str]] = {}
    names: Counter[str] = Counter()
    for r in rows:
        label = r.area or "(no launch area)"
        records.setdefault(label, set()).add(r.geonameid)
        names[label] += 1
    order = [a.slug for a in geo.areas] + ["(no launch area)"]
    return {a: (len(records.get(a, ())), names[a]) for a in order}


def snapshot(rows: Iterable[NameRow]) -> dict[str, str]:
    return {r.key: refresh.fingerprint(asdict(r)) for r in rows}


# Takedown: a suppression rule the next load cannot undo -------------------------------------------


@dataclass(frozen=True)
class Takedown:
    geonameid: str | None = None
    name_key: str | None = None

    def covers(self, row: NameRow) -> bool:
        if self.geonameid is None and self.name_key is None:
            return False
        return (self.geonameid is None or self.geonameid == row.geonameid) and (
            self.name_key is None or self.name_key == row.name_key
        )


def without_taken_down(rows: Iterable[NameRow], takedowns: Sequence[Takedown]) -> list[NameRow]:
    return [r for r in rows if not any(t.covers(r) for t in takedowns)]


# HTTP: slow, polite, with back-off ------------------------------------------------------------------


@dataclass
class Response:
    status: int
    headers: dict[str, str]  # lower-case names
    body: bytes


Getter = Callable[[str, Mapping[str, str]], Response]


def urllib_get(url: str, headers: Mapping[str, str], timeout: float = 120) -> Response:
    if not url.startswith("https://"):
        raise ValueError(f"only https is fetched: {url}")
    req = urllib.request.Request(url, headers=dict(headers))  # noqa: S310 - https only, checked above
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
            return Response(resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read())
    except urllib.error.HTTPError as exc:  # 304, 404, 429, 5xx arrive here
        return Response(exc.code, {k.lower(): v for k, v in exc.headers.items()}, exc.read() or b"")


@dataclass
class Http:
    getter: Getter = urllib_get
    sleep: Callable[[float], None] = time.sleep
    retries: int = 4
    base_delay: float = 30.0  # seconds; doubles each retry
    pause: float = 5.0  # seconds between two requests
    requests: int = 0

    def get(self, url: str, headers: Mapping[str, str] | None = None) -> Response:
        merged = {"User-Agent": USER_AGENT, **(headers or {})}
        for attempt in range(self.retries + 1):
            if self.requests:
                self.sleep(self.pause)
            self.requests += 1
            resp = self.getter(url, merged)
            if resp.status != 429 and resp.status < 500:
                return resp
            if attempt == self.retries:
                break
            self.sleep(_retry_after(resp) or self.base_delay * 2**attempt)
        raise FetchFailed(f"{url}: still {resp.status} after {self.retries} retries")


def _retry_after(resp: Response) -> float | None:
    value = resp.headers.get("retry-after", "")
    try:
        return min(float(value), 3600.0)
    except ValueError:
        return None


def robots_allows(http: Http, urls: Sequence[str]) -> bool:
    """Read robots.txt. No file (404/410) allows; any other failure refuses."""
    resp = http.get(ROBOTS_URL)
    if resp.status in (404, 410):
        return True
    if resp.status != 200:
        return False
    parser = RobotFileParser()
    parser.parse(resp.body.decode("utf-8", "replace").splitlines())
    return all(parser.can_fetch(USER_AGENT, u) for u in urls)


@dataclass
class Download:
    dump: bytes
    alternates: bytes
    changed: bool
    last_modified: str | None


def fetch(http: Http, folder: Path) -> Download:
    """Both files, each only if changed since the copy kept in `folder` (If-Modified-Since).
    A file is checked before it replaces the kept copy, so a bad download changes nothing."""
    folder.mkdir(parents=True, exist_ok=True)
    state_path = folder / "http-state.json"
    state: dict[str, dict[str, str]] = json.loads(state_path.read_text()) if state_path.exists() else {}
    got: dict[str, bytes] = {}
    changed = False
    files = ((DUMP_URL, DUMP_MEMBER, "KE.zip"), (ALTERNATES_URL, ALTERNATES_MEMBER, "alternates-KE.zip"))
    for url, member, name in files:
        kept = folder / name
        headers = {}
        if kept.exists() and state.get(url, {}).get("last_modified"):
            headers["If-Modified-Since"] = state[url]["last_modified"]
        resp = http.get(url, headers)
        if resp.status == 304:
            if not kept.exists():
                raise FetchFailed(f"{url}: 304 but no kept copy")
            got[url] = kept.read_bytes()
            continue
        if resp.status != 200:
            raise FetchFailed(f"{url}: HTTP {resp.status}")
        length = resp.headers.get("content-length")
        if length is not None and int(length) != len(resp.body):
            raise BrokenFile(f"{url}: {len(resp.body):,} bytes of {int(length):,}: cut short")
        read_member(resp.body, member)  # raises before anything is kept
        tmp = kept.with_suffix(".part")
        tmp.write_bytes(resp.body)
        tmp.rename(kept)
        state[url] = {"last_modified": resp.headers.get("last-modified", "")}
        got[url] = resp.body
        changed = True
    state_path.write_text(json.dumps(state, sort_keys=True))
    return Download(got[DUMP_URL], got[ALTERNATES_URL], changed, state.get(DUMP_URL, {}).get("last_modified"))


def extract_version(dump: bytes, alternates: bytes, last_modified: str | None) -> str:
    digest = hashlib.sha256(dump + b"\0" + alternates).hexdigest()[:12]
    day = "file"
    if last_modified:
        try:
            day = parsedate_to_datetime(last_modified).date().isoformat()
        except (TypeError, ValueError):
            day = "unknown-date"
    return f"KE {day} sha256:{digest}"


# The database: switch, takedowns, load ---------------------------------------------------------------

SwitchState = Literal["on", "paused", "opted_out"]


def source_switch(conn: Any) -> SwitchState:
    with conn.cursor() as cur:
        cur.execute("SELECT paused, opted_out FROM public.sources WHERE key = %s", (SOURCE,))
        row = cur.fetchone()
    if row is None:
        raise RuntimeError("the 'geonames' source is missing from public.sources; run the migrations")
    paused, opted_out = row
    return "opted_out" if opted_out else "paused" if paused else "on"


def read_takedowns(conn: Any) -> list[Takedown]:
    with conn.cursor() as cur:
        cur.execute("SELECT geonameid, name_key FROM public.area_name_takedowns")
        return [Takedown(g, k) for g, k in cur.fetchall()]


def take_down(conn: Any, *, geonameid: str | None, name: str | None, reason: str, by: str = "operator") -> str:
    """Record a takedown. Reads hide the rows at once; the next load does not write them again."""
    if not geonameid and not name:
        raise ValueError("a takedown needs a GeoNames ID, a name, or both")
    if not reason.strip():
        raise ValueError("a takedown needs a reason")
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO public.area_name_takedowns (geonameid, name_key, reason, requested_by) "
            "VALUES (%s, %s, %s, %s) RETURNING id::text",
            (geonameid or None, name_key(name) if name else None, reason.strip(), by),
        )
        return cur.fetchone()[0]


UPSERT = """
INSERT INTO public.area_names (
  source_id, external_id, name, name_key, language, name_kind, feature_code, location, area_id,
  url, licence, credit, extract_version, fetched_at, source_modified, facts_hash)
VALUES (
  %(src)s, %(gid)s, %(name)s, %(key)s, %(lang)s, %(kind)s, %(code)s,
  extensions.st_setsrid(extensions.st_makepoint(%(lng)s, %(lat)s), 4326)::extensions.geography, %(area)s,
  %(url)s, %(licence)s, %(credit)s, %(version)s, %(fetched)s, %(modified)s, %(hash)s)
ON CONFLICT (source_id, external_id, name_key) DO UPDATE SET
  name = excluded.name, language = excluded.language, name_kind = excluded.name_kind,
  feature_code = excluded.feature_code, location = excluded.location, area_id = excluded.area_id,
  url = excluded.url, licence = excluded.licence, credit = excluded.credit,
  extract_version = excluded.extract_version, fetched_at = excluded.fetched_at,
  source_modified = excluded.source_modified, facts_hash = excluded.facts_hash, gone_at = null,
  updated_at = now()
WHERE public.area_names.facts_hash IS DISTINCT FROM excluded.facts_hash OR public.area_names.gone_at IS NOT NULL
"""

MARK_GONE = """
UPDATE public.area_names SET gone_at = now(), updated_at = now()
WHERE source_id = %(src)s AND gone_at IS NULL AND NOT ((external_id || '|' || name_key) = ANY(%(keys)s))
"""

AREA_IDS = """
SELECT a.slug, a.id FROM public.areas a JOIN public.cities c ON c.id = a.city_id
WHERE c.slug = %(city)s AND a.slug = ANY(%(slugs)s)
"""


@dataclass
class LoadReport:
    written: int = 0  # new or changed rows
    gone: int = 0  # rows marked gone (not deleted)
    taken_down: int = 0  # rows skipped because of a takedown
    no_area_row: int = 0  # rows whose launch area has no public.areas row (stored with no area)


def load(
    conn: Any, rows: Sequence[NameRow], *, version: str, fetched_at: datetime, city: str = "nairobi"
) -> LoadReport:
    """Write the names in the caller's transaction. Reads public.areas; never writes it."""
    report = LoadReport()
    if source_switch(conn) != "on":
        raise RuntimeError("the 'geonames' source is stopped: nothing written")
    keep = without_taken_down(rows, read_takedowns(conn))
    report.taken_down = len(rows) - len(keep)
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM public.sources WHERE key = %s", (SOURCE,))
        src = cur.fetchone()[0]
        cur.execute(AREA_IDS, {"city": city, "slugs": sorted({r.area for r in keep if r.area})})
        area_ids = dict(cur.fetchall())
        for r in keep:
            area_id = area_ids.get(r.area) if r.area else None
            if r.area and area_id is None:
                report.no_area_row += 1
            cur.execute(UPSERT, {
                "src": src, "gid": r.geonameid, "name": r.name, "key": r.name_key, "lang": r.language,
                "kind": r.kind, "code": r.feature_code, "lng": r.lng, "lat": r.lat, "area": area_id,
                "url": PAGE_URL.format(r.geonameid), "licence": LICENCE, "credit": CREDIT, "version": version,
                "fetched": fetched_at, "modified": r.modified, "hash": refresh.fingerprint(asdict(r)),
            })
            report.written += cur.rowcount
        cur.execute(MARK_GONE, {"src": src, "keys": [r.key for r in keep]})
        report.gone = cur.rowcount
    return report


# The run ----------------------------------------------------------------------------------------------

Connect = Callable[[], AbstractContextManager[Any]]
State = Literal["stopped", "not_due", "refused", "unchanged", "drift", "error", "dry_run", "ok", "accepted"]


@dataclass
class Outcome:
    state: State
    message: str = ""
    total: int | None = None
    diff: refresh.Diff = field(default_factory=refresh.Diff)
    drift: refresh.Drift | None = None
    areas: dict[str, tuple[int, int]] = field(default_factory=dict)
    report: LoadReport | None = None
    record: refresh.RunRecord | None = None


def run(
    *,
    data_dir: Path,
    geo: Geo,
    area: str = "nairobi",
    connect: Connect | None = None,
    http_factory: Callable[[], Http] = Http,
    input_paths: tuple[Path, Path | None] | None = None,
    clock: Callable[[], datetime] = refresh.utc_now,
    force: bool = False,
    dry_run: bool = False,
    accept_drift: bool = False,
    min_rows: tuple[int, int] = (MIN_DUMP_ROWS, MIN_ALTERNATE_ROWS),
    switch: Callable[[Any], SwitchState] = source_switch,
) -> Outcome:
    """One GeoNames run. Order: source switch, timetable, robots.txt, download, check, drift, load."""
    if connect is None and not (dry_run and input_paths):
        raise ValueError("a database is needed to read the source switch (only a dry run with --input needs none)")
    if accept_drift and dry_run:
        raise ValueError("--accept-drift loads, so it cannot be a dry run")

    # 1. The kill switch, before any request.
    if connect is not None:
        with connect() as conn:
            state = switch(conn)
        if state != "on":
            return Outcome("stopped", f"the 'geonames' source is {state.replace('_', ' ')}: nothing fetched or written")

    log = refresh.RunLog(Path(data_dir) / "refresh")
    started = clock()
    last = log.last_good(SOURCE, area)
    record = refresh.RunRecord(uuid.uuid4().hex, SOURCE, area, started.isoformat(), started.isoformat(), "error")

    def finish(status: str, **changes: Any) -> refresh.RunRecord:
        for key, value in {"status": status, "finished_at": clock().isoformat(), **changes}.items():
            setattr(record, key, value)
        if not dry_run:
            log.append(record)
        return record

    try:
        # 2. At most once a week (a pull from the network only; --input is a person's own file).
        if input_paths is None:
            fresh = refresh.freshness_of(SCHEDULE, refresh.parse_time(last.finished_at) if last else None, started)
            if fresh == "fresh" and not force:
                return Outcome("not_due", f"last ran {last.finished_at[:10] if last else '-'}; weekly")
            http = http_factory()
            # 3. robots.txt, read on every run.
            if not robots_allows(http, (DUMP_URL, ALTERNATES_URL)):
                finish("refused", note="robots.txt does not allow the GeoNames download; nothing fetched or loaded")
                return Outcome("refused", record.note, record=record)
            # 4. Download, only what changed.
            got = fetch(http, Path(data_dir) / "geonames")
            # Unchanged means: nothing new was sent AND the kept copies are what the last good run
            # loaded. (After a drift stop or a failed load the kept copies are newer: go on with them.)
            kept_version = extract_version(got.dump, got.alternates, got.last_modified)
            if not got.changed and last is not None and last.version == kept_version:
                finish("ok", note="unchanged since the last pull (304): nothing loaded",
                       total=last.total if last else 0, version=last.version if last else None)
                return Outcome("unchanged", record.note, record=record)
            dump_bytes, alt_bytes, last_modified = got.dump, got.alternates, got.last_modified
        else:
            dump_path, alt_path = input_paths
            dump_bytes, last_modified = dump_path.read_bytes(), None
            alt_bytes = alt_path.read_bytes() if alt_path else b""

        # 5. Check and shape. Anything broken raises here, before any write.
        version = extract_version(dump_bytes, alt_bytes, last_modified)
        records = parse_dump(read_member(dump_bytes, DUMP_MEMBER), min_rows[0])
        alternates = parse_alternates(read_member(alt_bytes, ALTERNATES_MEMBER), min_rows[1]) if alt_bytes else {}
        rows = shape(records, alternates, geo)
        snap = snapshot(rows)
        diff = refresh.diff_snapshots(log.load_snapshot(SOURCE, area), snap)
        drift = refresh.check_drift(last.total if last else None, len(snap))
        counts = area_counts(rows, geo)
        facts = {"version": version, "total": drift.total, "last_total": drift.last_total,
                 "drift_percent": drift.percent, **diff.counts()}

        # 6. The 5% stop.
        if drift.state == "drift":
            note = f"{drift.total:,} names is {drift.percent}% away from the last run's {drift.last_total:,}"
            refusal = ""
            if accept_drift:
                seen = log.last_drift(SOURCE, area)
                if seen is None:
                    refusal = ": there is no drift record to accept (run once without --accept-drift first)"
                elif refresh.check_drift(seen.total, drift.total).state == "drift":
                    refusal = f": the drift record a person checked named {seen.total:,} names"
            if not accept_drift or refusal:
                finish("drift", note=f"{note}{refusal}; nothing loaded or marked.", **facts)
                return Outcome("drift", note + refusal, drift.total, diff, drift, counts, record=record)

        if dry_run:
            return Outcome("dry_run", "dry run: nothing written", drift.total, diff, drift, counts)

        # 7. Load. The switch is read again inside the transaction, and the table's trigger refuses
        # rows from a stopped source as well.
        assert connect is not None  # noqa: S101 - checked at the top
        with connect() as conn:
            report = load(conn, rows, version=version, fetched_at=started)
            conn.commit()
        log.save_snapshot(SOURCE, area, snap)
        status = "accepted" if drift.state == "drift" else "ok"
        note = (f"{report.written:,} written, {report.gone:,} marked gone, {report.taken_down:,} taken down "
                f"(skipped), {report.no_area_row:,} with no areas row")
        finish(status, marked=report.gone, note=note, **facts)
        return Outcome(status, note, drift.total, diff, drift, counts, report, record)
    except Exception as exc:  # recorded, and the command exits non-zero
        finish("error", note=f"{type(exc).__name__}: {exc}")
        return Outcome("error", record.note, record=record)


def exit_code(outcome: Outcome) -> int:
    """0 done, skipped or not due. 1 drift. 3 failed or refused."""
    return {"drift": 1, "error": 3, "refused": 3}.get(outcome.state, 0)


def describe(o: Outcome, geo: Geo) -> list[str]:
    lines = [f"GeoNames area names: {o.state}" + (f" - {o.message}" if o.message else "")]
    if o.areas:
        names = {a.slug: a.name for a in geo.areas}
        lines.append(f"  {'launch area':<20} {'records':>8} {'names':>8}")
        for slug, (recs, n) in o.areas.items():
            lines.append(f"  {names.get(slug, slug):<20} {recs:>8,} {n:>8,}")
        c = o.diff.counts()
        lines.append(f"  total names {o.total or 0:,}  added {c['added']:,}  changed {c['changed']:,}  "
                     f"vanished {c['vanished']:,}")
        if o.drift and o.drift.state == "first_run":
            lines.append("  (first run: this is the baseline)")
    lines.append(f"Credit: {CREDIT} ({LICENCE_URL})")
    return lines
