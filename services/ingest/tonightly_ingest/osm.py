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
import re
import time
import urllib.parse
import urllib.request
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path

from .areas import BBox
from .categories import is_kept_out
from .going_out import SOURCE_CATEGORY, after_load
from .match import MatchResult, Venue, match
from .switch import SourceStopped, source_state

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
        "music_venue": ("nightlife", "music_venue"),
        "karaoke_box": ("nightlife", "karaoke_venue"),
        "hookah_lounge": ("nightlife", "hookah_bar"),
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

# Tags that can name or point at a person, or carry a mapper's own words: never stored. We keep venue
# facts only (DECISIONS #46). Element metadata (user, uid, changeset) is never read at all.
PERSONAL_TAG_RE = re.compile(
    r"^(note|fixme|FIXME|description:note|created_by|source:.*person.*|check_date:.*by)(:.*)?$"
    r"|(^|:)(person|contact_person|owner|operator:person|contact:name|contact:person|email:person)(:|$)"
    r"|(^|:)(user|uid|changeset)$"
    # Free text and ways to reach whoever runs the place, who is often one person. Nothing reads them.
    # The venue's own phone and website are kept; operator:type and the like are venue facts.
    r"|^(email|contact:email|contact:mobile|operator|description(:.*)?)$",
    re.IGNORECASE,
)


def venue_tags(tags: dict[str, str]) -> dict[str, str]:
    """The tags we may keep: venue facts, without notes to mappers or anything naming a person."""
    return {k: v for k, v in tags.items() if not PERSONAL_TAG_RE.search(k)}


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


def overpass_query(bbox: BBox, timeout_s: int = 180, table: dict = None) -> str:
    """One Overpass QL query for every named going-out venue in the box, open or closed.
    `table` adds to the tags asked for (the things-to-do loader's); default: TAGS."""
    box = f"{bbox.min_lat},{bbox.min_lng},{bbox.max_lat},{bbox.max_lng}"
    parts = []
    for key, values in (table or TAGS).items():
        pattern = "|".join(sorted(values))
        parts.append(f'  nwr["{key}"~"^({pattern})$"]["name"]({box});')
        for prefix in CLOSED_PREFIXES:
            parts.append(f'  nwr["{prefix}:{key}"~"^({pattern})$"]["name"]({box});')
    body = "\n".join(parts)
    return f"[out:json][timeout:{timeout_s}];\n(\n{body}\n);\nout center tags;"


def fetch_overpass(bbox: BBox, out: Path, url: str = OVERPASS_URL, timeout: float = 240,
                   table: dict = None) -> Path:
    """Pull the area once from the public Overpass API and cache it. One request, no retries in a
    loop: if the server is busy (429/504) the run stops and you try again later."""
    out.parent.mkdir(parents=True, exist_ok=True)
    data = urllib.parse.urlencode({"data": overpass_query(bbox, table=table)}).encode()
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


def _point(el: dict) -> tuple[float, float] | None:
    if "lat" in el and "lon" in el:
        return float(el["lon"]), float(el["lat"])
    c = el.get("center")
    if c and "lat" in c and "lon" in c:
        return float(c["lon"]), float(c["lat"])
    return None


def classify_tags(tags: dict[str, str], table: dict = None) -> tuple[str, str, str, bool] | None:
    """(category, subcategory, matched tag, closed) for a going-out venue, else None.

    A live tag wins over a lifecycle one. "disused:amenity=bar" alone means a closed bar.
    """
    table = table or TAGS
    for key in KEYS:
        value = tags.get(key)
        if value in table[key]:
            cat, sub = table[key][value]
            return cat, sub, f"{key}={value}", False
    for key in KEYS:
        for prefix in CLOSED_PREFIXES:
            value = tags.get(f"{prefix}:{key}")
            if value in table[key]:
                cat, sub = table[key][value]
                return cat, sub, f"{prefix}:{key}={value}", True
    return None


# A hotel with a casino inside is still a hotel; any other venue with one of these tags is kept out.
_LODGING = ("hospitality", "getaways")


def kept_out(tags: dict[str, str], category: str) -> bool:
    """Is this a casino, a betting shop or a strip club, by any of its tags? The app holds none."""
    kept_out = is_kept_out(*(tags.get(k) for k in (*KEYS, "shop"))) or tags.get("gambling", "no") != "no"
    return category not in _LODGING and kept_out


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


def shape(elements: Iterable[dict], bbox: BBox, version: str, table: dict = None) -> Iterator[OsmPlace]:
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
        hit = classify_tags(tags, table)
        if hit is None:
            continue
        category, subcategory, matched_tag, closed = hit
        if kept_out(tags, category):
            continue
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
                "tags": venue_tags(tags),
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
    hidden_by_rule: int = 0  # no place to go out to: hidden after this load (going_out.py)
    shown_again: int = 0  # hidden before; a second source or a person brought it back
    needs_person: int = 0  # the rule on places to go out to fits, but a person has to look; not changed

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
# Foursquare place left out would come back from OSM as a duplicate). The rest (joined places, places
# from OSM alone) are not targets, but their phones and websites still count when the
# matcher asks whether a contact is unique.
PLACES_SQL = f"""
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), {SOURCE_CATEGORY}, p.status, p.phone, p.website,
       b.blocked,
       (b.blocked OR (p.source_ids ?| array['overture', 'fsq'] AND NOT EXISTS (
          SELECT 1 FROM public.place_sources s WHERE s.place_id = p.id AND s.source = 'osm'))) AS target
FROM public.places p
CROSS JOIN LATERAL (
  SELECT (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL) AS blocked
) b
WHERE p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
  -- A record merged into another is hidden: new OSM data joins the record people see, and the
  -- hidden twin's phone or website does not count as a second holder of the same contact.
  AND NOT EXISTS (SELECT 1 FROM public.merges m
                   WHERE m.kind = 'place' AND m.merged_id = p.id AND m.undone_at IS NULL)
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
VALUES (%(place_id)s, 'osm', %(osm_id)s, %(licence)s, %(attribution)s,
        coalesce(%(fetched_at)s::timestamptz, now()), %(version)s, %(raw)s::jsonb)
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
        "licence": p.licence, "attribution": p.attribution, "raw": json.dumps(p.raw_facts), "fetched_at": None,
        **extra,
    }


def place_venues(conn, bbox: BBox) -> tuple[list[Venue], list[Venue]]:
    """(match targets, every place) in the box. Targets: Overture and Foursquare places that no OSM
    record has joined yet, plus every removed or held place. Every place: the targets and all the rest, for counting."""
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


def load_osm(conn, places: list[OsmPlace], bbox: BBox, version: str,
             fetched_at: str | None = None) -> tuple[LoadReport, MatchResult]:
    """Match and write OSM places. Returns the counts and this run's match result. `fetched_at` is when
    the extract was downloaded (default: now). A paused or opted-out source raises SourceStopped before
    anything is written; the shared lock keeps a pause waiting until this transaction ends."""
    report = LoadReport(loaded=len(places))
    by_id = {p.osm_id: p for p in places}
    ids = list(by_id)
    src_id, licence_class, why = source_state(conn, "osm", lock=True)
    if why:
        raise SourceStopped(f"the 'osm' source is paused or opted out in public.sources ({why}); nothing was loaded")
    src = (src_id, licence_class)
    with conn.cursor() as cur:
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
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id, version=version, fetched_at=fetched_at))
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
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id, version=version, fetched_at=fetched_at,
                                               raw=json.dumps(raw)))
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
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id, version=version, fetched_at=fetched_at))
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
    after_load(conn, "osm", bbox, report)
    return report, result
