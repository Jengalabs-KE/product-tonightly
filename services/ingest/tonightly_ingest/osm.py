"""OpenStreetMap places: pull an area once from a public extract, and shape going-out venues.

OpenStreetMap data is open under the ODbL 1.0. We must credit "© OpenStreetMap contributors" and
keep OSM-derived data separable (share-alike applies to a derived database), so every row keeps its
OSM ID, licence, attribution and the raw tags it came from, and the loader stores each field with
its source (place_field_values).

The pull is one Overpass API query per area, cached in services/ingest/data/ (git-ignored). Reruns
read the cache; `--refresh` pulls again. Tests read a small fixture and never touch the network.
The same reader takes any Overpass JSON file (`--input`), for example one cut from a Geofabrik
extract with osmium.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from email.utils import parsedate_to_datetime
from pathlib import Path

import duckdb

from .areas import BBox
from .match import MatchResult, Venue, match

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
USER_AGENT = "plansy-ingest/0.1 (open-data import; one request per area, cached)"
LICENCE = "ODbL-1.0"
ATTRIBUTION = "© OpenStreetMap contributors (ODbL 1.0)"

# Going-out venues by OSM tag value -> (our category, subcategory). Subcategories reuse Overture
# taxonomy names where one fits, so search and filters treat both sources alike.
TAGS: dict[str, dict[str, tuple[str, str]]] = {
    "amenity": {
        "restaurant": ("food", "restaurant"),
        "cafe": ("food", "cafe"),
        "fast_food": ("food", "fast_food_restaurant"),
        "food_court": ("food", "food_court"),
        "ice_cream": ("food", "ice_cream_shop"),
        "bar": ("drinks", "bar"),
        "pub": ("drinks", "pub"),
        "biergarten": ("drinks", "beer_garden"),
        "nightclub": ("nightlife", "dance_club"),
        "casino": ("nightlife", "casino"),
        "music_venue": ("nightlife", "music_venue"),
        "karaoke_box": ("nightlife", "karaoke_venue"),
        "hookah_lounge": ("nightlife", "hookah_bar"),
        "stripclub": ("nightlife", "adult_entertainment_venue"),
        "events_venue": ("events", "event_venue"),
        "theatre": ("culture", "theatre_venue"),
        "cinema": ("culture", "movie_theater"),
        "arts_centre": ("culture", "cultural_center"),
        "library": ("culture", "library"),
        "conference_centre": ("business", "conference_center"),
        "exhibition_centre": ("business", "exhibition_center"),
        "coworking_space": ("business", "coworking_space"),
        "marketplace": ("family", "market"),
    },
    "leisure": {
        "park": ("family", "park"),
        "garden": ("family", "garden"),
        "playground": ("family", "playground"),
        "water_park": ("family", "water_park"),
        "amusement_arcade": ("family", "arcade"),
        "bowling_alley": ("family", "bowling_alley"),
        "escape_game": ("family", "escape_room"),
        "miniature_golf": ("family", "miniature_golf_course"),
        "trampoline_park": ("family", "amusement_attraction"),
        "ice_rink": ("family", "ice_skating_rink"),
        "dance": ("nightlife", "dance_club"),
        "stadium": ("events", "stadium_arena"),
        "fitness_centre": ("wellness", "gym"),
        "sports_centre": ("wellness", "sport_or_fitness_facility"),
        "golf_course": ("wellness", "golf_course"),
        "spa": ("wellness", "spa"),
        "sauna": ("wellness", "spa"),
        "nature_reserve": ("getaways", "nature_reserve"),
        "resort": ("getaways", "resort"),
    },
    "tourism": {
        "hotel": ("hospitality", "hotel"),
        "motel": ("hospitality", "hotel"),
        "guest_house": ("hospitality", "guest_house"),
        "hostel": ("hospitality", "hostel"),
        "apartment": ("hospitality", "service_apartment"),
        "chalet": ("hospitality", "cabin"),
        "museum": ("culture", "museum"),
        "gallery": ("culture", "art_gallery"),
        "zoo": ("family", "zoo"),
        "aquarium": ("family", "aquarium"),
        "theme_park": ("family", "amusement_park"),
        "attraction": ("culture", "historic_site"),
        "camp_site": ("getaways", "campground"),
    },
}
KEYS = tuple(TAGS)  # amenity, leisure, tourism; checked in this order

# Lifecycle prefixes: "disused:amenity=bar" means the bar has closed but the building is there.
CLOSED_PREFIXES = ("disused", "abandoned", "was", "closed", "demolished", "removed", "razed")

DAY_NAMES = ("Mo", "Tu", "We", "Th", "Fr", "Sa", "Su")
_DAYS_RE = re.compile(r"^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$")
_SPAN_RE = re.compile(r"^([01]\d|2[0-4]):([0-5]\d)-([01]\d|2[0-4]):([0-5]\d)$")


@dataclass
class OsmPlace:
    osm_id: str  # "node/123", "way/456" or "relation/789"
    name: str
    category: str
    subcategory: str
    lng: float
    lat: float
    address: str | None
    locality: str | None
    country: str | None
    phone: str | None
    website: str | None
    instagram: str | None
    hours: dict[str, list[str]] | None
    status: str
    licence: str = LICENCE
    attribution: str = ATTRIBUTION
    raw_facts: dict = field(default_factory=dict)

    def fields(self) -> dict:
        """The place columns this source gives (None left out), as written to the database."""
        values = {
            "name": self.name, "category": self.category, "subcategory": self.subcategory,
            "address": self.address, "locality": self.locality, "country": self.country,
            "phone": self.phone, "website": self.website, "instagram": self.instagram,
            "hours": self.hours, "status": self.status,
        }
        return {k: v for k, v in values.items() if v is not None}


def overpass_query(bbox: BBox, timeout_s: int = 180) -> str:
    """One Overpass QL query for every named going-out venue in the box, open or closed."""
    box = f"{bbox.min_lat},{bbox.min_lng},{bbox.max_lat},{bbox.max_lng}"
    parts = []
    for key, values in TAGS.items():
        pattern = "|".join(sorted(values))
        parts.append(f'  nwr["{key}"~"^({pattern})$"]["name"]({box});')
        for prefix in CLOSED_PREFIXES:
            parts.append(f'  nwr["{prefix}:{key}"~"^({pattern})$"]["name"]({box});')
    body = "\n".join(parts)
    return f"[out:json][timeout:{timeout_s}];\n(\n{body}\n);\nout center tags;"


def fetch_overpass(bbox: BBox, out: Path, url: str = OVERPASS_URL, timeout: float = 240) -> Path:
    """Pull the area once from the public Overpass API and cache it. One request, no retries in a
    loop: if the server is busy (429/504) the run stops and you try again later."""
    out.parent.mkdir(parents=True, exist_ok=True)
    data = urllib.parse.urlencode({"data": overpass_query(bbox)}).encode()
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT})  # noqa: S310
    with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310 (fixed public URL)
        body = res.read()
    doc = json.loads(body)
    doc.setdefault("plansy", {})["fetched_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    tmp = out.with_suffix(".part")
    tmp.write_text(json.dumps(doc))
    tmp.rename(out)
    return out


def read_elements(path: Path) -> tuple[list[dict], str]:
    """Elements and a version label (the extract's timestamp) from an Overpass JSON file."""
    doc = json.loads(Path(path).read_text())
    osm3s = doc.get("osm3s") or {}
    version = osm3s.get("timestamp_osm_base") or (doc.get("plansy") or {}).get("fetched_at") or "local-file"
    return list(doc.get("elements") or []), version


class PartialExtract(ValueError):
    """The Overpass reply is not a full extract (a timeout or memory stop still answers HTTP 200)."""


def read_complete_elements(path: Path) -> tuple[list[dict], str]:
    """Like read_elements, but a reply with a `remark` or with no `osm3s.timestamp_osm_base` is refused:
    Overpass sends those with only the elements it got so far."""
    doc = json.loads(Path(path).read_text())
    if doc.get("remark"):
        raise PartialExtract(f"Overpass sent a partial reply (remark: {str(doc['remark'])[:200]})")
    if not (doc.get("osm3s") or {}).get("timestamp_osm_base"):
        raise PartialExtract("Overpass reply has no osm3s.timestamp_osm_base, so it may be partial")
    return read_elements(path)


# Geofabrik extracts (.osm.pbf) ------------------------------------------------------------------
# The weekly job reads Geofabrik's country file instead of asking the public Overpass server. No
# account is needed. The file is read with DuckDB's spatial extension (ST_ReadOSM) and turned into
# the same element shape Overpass sends, so `shape` gives the same places for the same venues.

GEOFABRIK = {"nairobi": "https://download.geofabrik.de/africa/kenya-latest.osm.pbf"}
DISK_LIMIT = 0.80  # the server disk must stay under 80% full


class DiskFull(RuntimeError):
    """Downloading the extract would take the disk past DISK_LIMIT."""


def is_pbf(path: Path) -> bool:
    return str(path).endswith(".osm.pbf") or Path(path).suffix == ".pbf"


def _tag_keys() -> list[str]:
    return [*KEYS, *(f"{prefix}:{key}" for key in KEYS for prefix in CLOSED_PREFIXES)]


def _spatial(con) -> None:
    try:
        con.execute("LOAD spatial")
    except Exception:  # not installed yet: one download from DuckDB's extension server
        con.execute("INSTALL spatial")
        con.execute("LOAD spatial")


def _varint(buf: bytes, i: int) -> tuple[int, int]:
    shift = value = 0
    while True:
        b = buf[i]
        i += 1
        value |= (b & 0x7F) << shift
        if not b & 0x80:
            return value, i
        shift += 7


def _fields(buf: bytes) -> Iterator[tuple[int, int | bytes]]:
    """(field number, value) for each field of a protobuf message. Enough for the PBF header."""
    i = 0
    while i < len(buf):
        key, i = _varint(buf, i)
        num, wire = key >> 3, key & 7
        if wire == 0:
            value, i = _varint(buf, i)
        elif wire == 2:
            size, i = _varint(buf, i)
            value, i = buf[i:i + size], i + size
        elif wire == 1:
            value, i = int.from_bytes(buf[i:i + 8], "little"), i + 8
        elif wire == 5:
            value, i = int.from_bytes(buf[i:i + 4], "little"), i + 4
        else:
            raise ValueError("unknown protobuf wire type")
        yield num, value


def pbf_timestamp(path: Path) -> str | None:
    """The extract's replication timestamp from the PBF header (UTC), or None if it has none."""
    try:
        with Path(path).open("rb") as fh:
            size = int.from_bytes(fh.read(4), "big")
            blob_header = dict(_fields(fh.read(size)))
            if blob_header.get(1) != b"OSMHeader":
                return None
            blob = dict(_fields(fh.read(int(blob_header.get(3, 0)))))
        data = zlib.decompress(blob[3]) if 3 in blob else blob.get(1, b"")
        seconds = dict(_fields(data)).get(32)  # HeaderBlock.osmosis_replication_timestamp
    except (OSError, ValueError, KeyError, IndexError, zlib.error):
        return None
    if not isinstance(seconds, int) or seconds <= 0:
        return None
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(seconds))


def read_pbf_elements(path: Path, bbox: BBox | None = None) -> tuple[list[dict], str]:
    """Named going-out elements from a .osm.pbf, in the Overpass `out center tags` shape.

    Nodes keep their point. Ways and relations get `center`: the middle of the bounding box of their
    nodes (for a relation: its member nodes and its member ways' nodes), as Overpass does. Only
    elements with a name and one of the tags in TAGS (or a lifecycle form of one) are read.
    """
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(f"no extract at {path}")
    con = duckdb.connect()
    _spatial(con)
    p = str(path).replace("'", "''")
    keys = ", ".join(f"'{k}'" for k in _tag_keys())
    con.execute(f"""
        CREATE TEMP TABLE wanted AS
        SELECT kind::VARCHAR AS kind, id, tags, refs, ref_types::VARCHAR[] AS ref_types, lat, lon
        FROM ST_ReadOSM('{p}')
        WHERE kind IN ('node', 'way', 'relation') AND tags IS NOT NULL
          AND list_contains(map_keys(tags), 'name') AND list_has_any(map_keys(tags), [{keys}])
    """)
    # Members: a way's nodes; a relation's nodes and ways.
    con.execute("""
        CREATE TEMP TABLE members AS
        SELECT kind, id, unnest(refs) AS ref, 'node' AS ref_kind FROM wanted WHERE kind = 'way'
        UNION ALL
        SELECT kind, id, unnest(refs) AS ref, unnest(ref_types) AS ref_kind FROM wanted WHERE kind = 'relation'
    """)
    con.execute(f"""
        CREATE TEMP TABLE member_ways AS
        SELECT id, refs FROM ST_ReadOSM('{p}')
        WHERE kind = 'way' AND id IN (SELECT ref FROM members WHERE ref_kind = 'way')
    """)
    con.execute("""
        CREATE TEMP TABLE node_refs AS
        SELECT kind, id, ref FROM members WHERE ref_kind = 'node'
        UNION ALL
        SELECT m.kind, m.id, unnest(w.refs) AS ref FROM members m JOIN member_ways w ON w.id = m.ref
        WHERE m.ref_kind = 'way'
    """)
    con.execute(f"""
        CREATE TEMP TABLE points AS
        SELECT id, lat, lon FROM ST_ReadOSM('{p}')
        WHERE kind = 'node' AND id IN (SELECT ref FROM node_refs)
    """)
    centres = {
        (kind, ident): (lat, lon)
        for kind, ident, lat, lon in con.execute("""
            SELECT r.kind, r.id, (min(n.lat) + max(n.lat)) / 2, (min(n.lon) + max(n.lon)) / 2
            FROM node_refs r JOIN points n ON n.id = r.ref GROUP BY r.kind, r.id
        """).fetchall()
    }
    elements: list[dict] = []
    for kind, ident, tags, lat, lon in con.execute(
            "SELECT kind, id, tags, lat, lon FROM wanted ORDER BY kind, id").fetchall():
        el: dict = {"type": kind, "id": ident, "tags": dict(tags)}
        if kind == "node":
            if lat is None or lon is None:
                continue
            el["lat"], el["lon"] = round(lat, 7), round(lon, 7)
        elif (kind, ident) in centres:
            c_lat, c_lon = centres[(kind, ident)]
            el["center"] = {"lat": round(c_lat, 7), "lon": round(c_lon, 7)}
        if bbox is not None:
            pt = _point(el)
            if pt is None or not bbox.contains(*pt):
                continue
        elements.append(el)
    stamp = pbf_timestamp(path)
    if stamp is None:
        stamp = "file-" + time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(path.stat().st_mtime))
    return elements, stamp


def read_any(path: Path) -> tuple[list[dict], str]:
    """An Overpass JSON file or a .osm.pbf extract, by its name."""
    return read_pbf_elements(path) if is_pbf(path) else read_elements(path)


def fetch_geofabrik(area: str, data_dir: Path, url: str | None = None, timeout: float = 600,
                    limit: float = DISK_LIMIT) -> Path:
    """Download the area's Geofabrik extract into the data folder, replacing the old copy.

    One request. If the old copy is still current (HTTP 304) it is kept. The download is refused if it
    would take the disk past `limit`; the old copy is removed first when that makes room."""
    url =url or GEOFABRIK[area]
    data_dir = Path(data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    out = data_dir / url.rsplit("/", 1)[-1]
    headers = {"User-Agent": USER_AGENT}
    if out.exists():
        headers["If-Modified-Since"] = time.strftime("%a, %d %b %Y %H:%M:%S GMT", time.gmtime(out.stat().st_mtime))
    req = urllib.request.Request(url, headers=headers)  # noqa: S310 (fixed public URL)
    try:
        res = urllib.request.urlopen(req, timeout=timeout)  # noqa: S310
    except urllib.error.HTTPError as exc:
        if exc.code == 304 and out.exists():
            return out
        raise
    with res:
        size = int(res.headers.get("Content-Length") or 0)
        usage = shutil.disk_usage(data_dir)
        if (usage.used + size) / usage.total > limit and out.exists():
            out.unlink()  # make room: the old copy goes first
            usage = shutil.disk_usage(data_dir)
        if (usage.used + size) / usage.total > limit:
            raise DiskFull(f"downloading {size:,} bytes would take the disk past {limit:.0%}; nothing downloaded")
        tmp = out.with_name(out.name + ".part")
        with tmp.open("wb") as fh:
            shutil.copyfileobj(res, fh, length=1 << 20)
    modified = res.headers.get("Last-Modified")
    tmp.replace(out)  # the old copy is replaced, never kept beside the new one
    if modified:  # so the next run can ask "changed since?" and get a 304
        stamp = parsedate_to_datetime(modified).timestamp()
        os.utime(out, (stamp, stamp))
    return out


def _point(el: dict) -> tuple[float, float] | None:
    if "lat" in el and "lon" in el:
        return float(el["lon"]), float(el["lat"])
    c = el.get("center")
    if c and "lat" in c and "lon" in c:
        return float(c["lon"]), float(c["lat"])
    return None


def classify_tags(tags: dict[str, str]) -> tuple[str, str, str, bool] | None:
    """(category, subcategory, matched tag, closed) for a going-out venue, else None.

    A live tag wins over a lifecycle one. "disused:amenity=bar" alone means a closed bar.
    """
    for key in KEYS:
        value = tags.get(key)
        if value in TAGS[key]:
            cat, sub = TAGS[key][value]
            return cat, sub, f"{key}={value}", False
    for key in KEYS:
        for prefix in CLOSED_PREFIXES:
            value = tags.get(f"{prefix}:{key}")
            if value in TAGS[key]:
                cat, sub = TAGS[key][value]
                return cat, sub, f"{prefix}:{key}={value}", True
    return None


def parse_hours(spec: str | None) -> dict[str, list[str]] | None:
    """Common OSM opening_hours forms -> {"0": ["09:00-17:00"], ...} with 0 = Monday.

    Handles "24/7", "Mo-Fr 08:00-22:00; Sa,Su 10:00-23:00", "off" and spans past midnight
    ("18:00-02:00" stays as written). Anything else (public holidays, months, "sunset") returns
    None: the raw text stays in raw_facts, and a wrong guess is worse than no hours.
    """
    if not spec:
        return None
    spec = spec.strip()
    if spec == "24/7":
        return {str(d): ["00:00-24:00"] for d in range(7)}
    week: dict[str, list[str]] = {}
    for rule in (r.strip() for r in spec.split(";")):
        if not rule:
            continue
        parts = rule.split(None, 1)
        if len(parts) != 2:
            return None
        days_part, times_part = parts
        days: list[int] = []
        for chunk in days_part.split(","):
            m = _DAYS_RE.match(chunk)
            if not m:
                return None
            a = DAY_NAMES.index(m.group(1))
            b = DAY_NAMES.index(m.group(2)) if m.group(2) else a
            days.extend(range(a, b + 1) if a <= b else [*range(a, 7), *range(0, b + 1)])
        times_part = times_part.strip()
        if times_part in ("off", "closed"):
            spans: list[str] = []
        else:
            spans = [s.strip() for s in times_part.split(",")]
            if not all(_SPAN_RE.match(s) for s in spans):
                return None
        for d in days:
            week[str(d)] = spans  # a later rule overrides an earlier one, as in OSM
    return {d: s for d, s in sorted(week.items()) if s} or None


def _first(tags: dict[str, str], *keys: str) -> str | None:
    for k in keys:
        v = (tags.get(k) or "").strip()
        if v:
            return v.split(";")[0].strip()
    return None


def _address(tags: dict[str, str]) -> str | None:
    full = _first(tags, "addr:full")
    if full:
        return full
    street = " ".join(p for p in (_first(tags, "addr:housenumber"), _first(tags, "addr:street")) if p)
    parts = [p for p in (_first(tags, "addr:housename"), street, _first(tags, "addr:place")) if p]
    return ", ".join(parts) or None


def _instagram(tags: dict[str, str]) -> str | None:
    v = _first(tags, "contact:instagram", "instagram")
    if not v:
        return None
    if v.startswith("http"):
        return v
    return f"https://www.instagram.com/{v.lstrip('@')}"


def shape(elements: Iterable[dict], bbox: BBox, version: str) -> Iterator[OsmPlace]:
    """Named going-out venues inside the box, in the same place shape Overture rows load into."""
    seen: set[str] = set()
    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        kind = el.get("type")
        if not name or kind not in ("node", "way", "relation"):
            continue
        osm_id = f"{kind}/{el.get('id')}"
        if osm_id in seen:
            continue
        pt = _point(el)
        if pt is None or not bbox.contains(*pt):
            continue
        hit = classify_tags(tags)
        if hit is None:
            continue
        category, subcategory, matched_tag, closed = hit
        seen.add(osm_id)
        yield OsmPlace(
            osm_id=osm_id,
            name=name,
            category=category,
            subcategory=subcategory,
            lng=round(pt[0], 7),
            lat=round(pt[1], 7),
            address=_address(tags),
            locality=_first(tags, "addr:city", "addr:suburb"),
            country=(_first(tags, "addr:country") or "").upper()[:2] or None,
            phone=_first(tags, "contact:phone", "phone"),
            website=_first(tags, "contact:website", "website", "url"),
            instagram=_instagram(tags),
            hours=parse_hours(tags.get("opening_hours")),
            # OSM has no "open" flag: a mapped venue is unverified until another source or a
            # person confirms it. Lifecycle tags mean it has closed.
            status="closed_permanently" if closed else "unverified",
            raw_facts={
                "version": version,
                "osm_type": kind,
                "matched_tag": matched_tag,
                "tags": tags,
                "url": f"https://www.openstreetmap.org/{osm_id}",
            },
        )


# Loading ----------------------------------------------------------------------------------------
# Runs inside the caller's transaction. Every OSM value is written as the "osm" source's value
# (place_field_values), so a purge or takedown of OSM reaches exactly what came from it, and a
# venue's own answer or our checks still win (private.recompute_place_fields).


@dataclass
class LoadReport:
    loaded: int = 0  # named going-out venues read from the extract
    matched: int = 0  # joined to an Overture place this run
    new: int = 0  # added as new places
    unsure: int = 0  # sent to the review list this run
    refreshed: int = 0  # already linked on an earlier run; values refreshed
    waiting: int = 0  # already on the review list from an earlier run; left alone
    skipped_removed: int = 0  # linked to a place we took down; not touched

    def lines(self) -> list[str]:
        return [f"  {k:<16} {v:>7,}" for k, v in self.__dict__.items()]


def as_venue(p: OsmPlace) -> Venue:
    # A branded venue's phone and website are the chain's, not the branch's: the matcher ignores them.
    tags = p.raw_facts.get("tags") or {}
    branded = bool(tags.get("brand") or tags.get("brand:wikidata"))
    return Venue(p.osm_id, p.name, p.lng, p.lat, p.category, p.status, p.phone, p.website, brand=branded)


# Every place in the box, read once. `blocked`: removed, or under a takedown. `target`: an OSM venue
# may be matched to it. Removed and held places are targets too: a venue we took down must never come
# back as a new place because its OSM twin was never linked (or has a new OSM ID). Live places are
# targets only if they came from Overture or Foursquare and no OSM record has joined them yet (a
# Foursquare place left out would come back from OSM as a duplicate). The rest (joined
# places, places from OSM alone) are not targets, but their phones and websites still count when the
# matcher asks whether a contact is unique.
PLACES_SQL = """
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), p.category, p.status, p.phone, p.website,
       b.blocked,
       (b.blocked OR (p.source_ids ?| array['overture', 'fsq'] AND NOT EXISTS (
          SELECT 1 FROM public.place_sources s WHERE s.place_id = p.id AND s.source = 'osm'))) AS target
FROM public.places p
CROSS JOIN LATERAL (
  SELECT (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL) AS blocked
) b
WHERE p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
"""

POINT = "extensions.st_setsrid(extensions.st_makepoint(%(lng)s, %(lat)s), 4326)::extensions.geography"

INSERT_PLACE = f"""
INSERT INTO public.places (name, category, subcategory, location, address, locality, country, phone, website,
                           instagram, hours, status, source_ids, first_seen, last_seen)
VALUES (%(name)s, %(category)s, %(subcategory)s, {POINT}, %(address)s, %(locality)s, %(country)s, %(phone)s,
        %(website)s, %(instagram)s, %(hours)s::jsonb, %(status)s, jsonb_build_object('osm', %(osm_id)s::text),
        now(), now())
RETURNING id
"""

UPDATE_OWN_PLACE = f"""
UPDATE public.places SET name = %(name)s, category = %(category)s, subcategory = %(subcategory)s,
  location = {POINT}, address = %(address)s, locality = %(locality)s, country = %(country)s, phone = %(phone)s,
  website = %(website)s, instagram = %(instagram)s, hours = %(hours)s::jsonb, status = %(status)s, last_seen = now()
WHERE id = %(place_id)s
"""

# A joined place keeps source_ids as the Overture loader wrote it ({"overture": ...}), so Overture
# reloads still name their own source. The OSM link lives in place_sources and place_external_ids.
TOUCH_PLACE = "UPDATE public.places SET last_seen = now() WHERE id = %(place_id)s"
LINK_EXTERNAL_ID = """
INSERT INTO public.place_external_ids (place_id, system, external_id) VALUES (%(place_id)s, 'osm', %(osm_id)s)
ON CONFLICT (system, external_id) DO UPDATE SET place_id = excluded.place_id, updated_at = now()
"""

DROP_FIELD_VALUES = """
DELETE FROM public.place_field_values WHERE place_id = %(place_id)s AND source_id = %(src)s RETURNING field
"""

ADD_FIELD_VALUES = f"""
INSERT INTO public.place_field_values (place_id, field, value, source_id, licence_class, is_current)
SELECT %(place_id)s::uuid, f.key, f.value, %(src)s::uuid, %(licence_class)s::text, false
FROM jsonb_each(%(fields)s::jsonb) f
UNION ALL
SELECT %(place_id)s::uuid, 'location', to_jsonb({POINT}), %(src)s::uuid, %(licence_class)s::text, false
"""

UPSERT_SOURCE = """
INSERT INTO public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
VALUES (%(place_id)s, 'osm', %(osm_id)s, %(licence)s, %(attribution)s, now(), %(version)s, %(raw)s::jsonb)
ON CONFLICT (source, source_id) DO UPDATE SET
  place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
  fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts
"""

INSERT_CANDIDATE = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision)
VALUES ('place', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s, %(match_id)s, %(score)s, 'queued')
RETURNING id
"""

INSERT_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, %(reasons)s, now() + interval '7 days')
"""


def _params(p: OsmPlace, **extra) -> dict:
    return {
        "osm_id": p.osm_id, "name": p.name, "category": p.category, "subcategory": p.subcategory,
        "lng": p.lng, "lat": p.lat, "address": p.address, "locality": p.locality, "country": p.country,
        "phone": p.phone, "website": p.website, "instagram": p.instagram,
        "hours": json.dumps(p.hours) if p.hours is not None else None, "status": p.status,
        "licence": p.licence, "attribution": p.attribution, "raw": json.dumps(p.raw_facts), **extra,
    }


def place_venues(conn, bbox: BBox) -> tuple[list[Venue], list[Venue]]:
    """(match targets, every place) in the box. Targets: Overture places that no OSM record has joined
    yet, plus every removed or held place. Every place: the targets and all the rest, for counting."""
    with conn.cursor() as cur:
        cur.execute(PLACES_SQL, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat))
        rows = cur.fetchall()
    everyone = [Venue(*row[:8], blocked=row[8]) for row in rows]
    return [v for v, row in zip(everyone, rows, strict=True) if row[9]], everyone


def _set(cur, key: str, value: str) -> None:
    cur.execute("SELECT set_config(%s, %s, true)", (key, value))


def _touch(cur, place_id: str) -> None:
    """Move last_seen on a place with other sources. Only last_seen changes; the capture trigger is
    paused so the place's current values are not filed under OSM."""
    _set(cur, "tonightly.recompute", "on")
    cur.execute(TOUCH_PLACE, {"place_id": place_id})
    _set(cur, "tonightly.recompute", "off")


def _merge_values(cur, place_id: str, p: OsmPlace, src: tuple[str, str]) -> None:
    """Replace OSM's values on a place that has other sources, then let the winners be picked."""
    base = {"place_id": place_id, "src": src[0], "licence_class": src[1]}
    cur.execute(DROP_FIELD_VALUES, base)
    lost = sorted({r[0] for r in cur.fetchall()})
    cur.execute(ADD_FIELD_VALUES, {**base, "fields": json.dumps(p.fields()), "lng": p.lng, "lat": p.lat})
    cur.execute("SELECT private.recompute_place_fields(%s, %s::text[], false)", (place_id, lost))


def load_osm(conn, places: list[OsmPlace], bbox: BBox, version: str) -> tuple[LoadReport, MatchResult]:
    """Match and write OSM places. Returns the counts and this run's match result."""
    report = LoadReport(loaded=len(places))
    by_id = {p.osm_id: p for p in places}
    ids = list(by_id)
    with conn.cursor() as cur:
        cur.execute("SELECT id, licence_class, paused OR opted_out FROM public.sources WHERE key = 'osm'")
        src = cur.fetchone()
        if src is None:
            raise RuntimeError("the 'osm' source is missing from public.sources; run the migrations")
        if src[2]:
            raise RuntimeError("the 'osm' source is paused or opted out in public.sources; nothing was loaded")
        cur.execute(
            "SELECT e.external_id, e.place_id::text, "
            "       CASE WHEN p.listing_status = 'removed' "
            "              OR private.admin_takedown_hold('places', p.id) IS NOT NULL "
            "            THEN 'removed' ELSE p.listing_status END, p.source_ids "
            "FROM public.place_external_ids e JOIN public.places p ON p.id = e.place_id "
            "WHERE e.system = 'osm' AND e.external_id = ANY(%s)",
            (ids,),
        )
        # Earlier links come from place_external_ids, not place_sources: a staff removal deletes the
        # place's sources but keeps its outside IDs, so a removed or held venue is found here and
        # left alone, never added again as new.
        linked = {r[0]: (r[1], r[2], r[3]) for r in cur.fetchall()}
        cur.execute(
            "SELECT DISTINCT evidence ->> 'osm_id' FROM public.candidates "
            "WHERE source_id = %s AND kind = 'place' AND evidence ->> 'osm_id' = ANY(%s)",
            (src[0], ids),
        )
        waiting = {r[0] for r in cur.fetchall()}

        # 1. Records joined on an earlier run: refresh OSM's values.
        for osm_id, (place_id, listing, source_ids) in linked.items():
            p = by_id[osm_id]
            if listing == "removed":
                report.skipped_removed += 1
                continue
            if set(source_ids) == {"osm"}:
                _set(cur, "tonightly.source", "osm")
                cur.execute(UPDATE_OWN_PLACE, _params(p, place_id=place_id))
            else:
                _touch(cur, place_id)
                _merge_values(cur, place_id, p, src)
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id, version=version))
            report.refreshed += 1
        report.waiting = len(waiting - set(linked))

        # 2. Everything else is matched against Overture places in the box. Whether a phone or
        # website is unique is counted over the whole run: every OSM venue in the extract (linked
        # and waiting ones too) and every place in the box (joined ones too). Otherwise a chain's
        # site looks unique on a later run, once earlier runs have joined its other branches.
        todo = [as_venue(by_id[i]) for i in ids if i not in linked and i not in waiting]
        targets, all_places = place_venues(conn, bbox)
        result = match(todo, targets, all_osm=[as_venue(p) for p in places], all_others=all_places)

        for pair in result.matched:
            p, place_id = by_id[pair.osm.key], pair.other.key
            _touch(cur, place_id)
            cur.execute(LINK_EXTERNAL_ID, {"osm_id": p.osm_id, "place_id": place_id})
            _merge_values(cur, place_id, p, src)
            raw = {**p.raw_facts, "match": pair.evidence()}
            cur.execute(UPSERT_SOURCE, {**_params(p, place_id=place_id, version=version), "raw": json.dumps(raw)})
        report.matched = len(result.matched)

        # The certain ("match" grade) twin of a removed or held place: add nothing, and write its
        # OSM ID on that row so later runs skip it by ID. Only a certain twin is pinned: an unsure
        # one may be another branch nearby, and goes to the review list below instead.
        for pair in result.skipped:
            cur.execute(LINK_EXTERNAL_ID, {"osm_id": pair.osm.key, "place_id": pair.other.key})
        report.skipped_removed += len(result.skipped)

        _set(cur, "tonightly.source", "osm")
        for v in result.new:
            p = by_id[v.key]
            cur.execute(INSERT_PLACE, _params(p))
            place_id = cur.fetchone()[0]
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id, version=version))
        report.new = len(result.new)

        for pair in result.unsure:
            p = by_id[pair.osm.key]
            # A removed or held place is named for the reviewer, but is never the merge target.
            blocked = pair.other is not None and pair.other.blocked
            evidence = {
                "osm_id": p.osm_id, "url": p.raw_facts["url"], "version": version, "tags": p.raw_facts["tags"],
                "licence": p.licence, "attribution": p.attribution, "match": pair.evidence(),
                "possible_place": None if pair.other is None else {
                    "id": pair.other.key, "name": pair.other.name, "removed_or_held": blocked},
            }
            fields = {**p.fields(), "lat": p.lat, "lng": p.lng}
            cur.execute(INSERT_CANDIDATE, {
                "fields": json.dumps(fields), "evidence": json.dumps(evidence), "src": src[0],
                "match_id": pair.other.key if pair.other and not blocked else None,
                "score": round(pair.name_score, 3),
            })
            reasons = ["mid_confidence", "new_source"]
            if pair.reason == "status_conflict":
                reasons.append("closure")
            cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0], "reasons": reasons})
        report.unsure = len(result.unsure)
        _set(cur, "tonightly.source", "")
    return report, result
