"""Foursquare open places (FSQ OS Places): read a local file, shape it, and join it to the store.

What Foursquare gives: name, address, phone, website, social handles, categories, and created,
refreshed and closed dates. No hours, ratings or popularity. The data is under the Apache License
2.0: we may store it, and every row we keep carries the licence and the Foursquare notice.

The file is downloaded by a person (it needs a Hugging Face or Foursquare account and token, which
is Nilay's to make). This module never downloads anything: it reads a local Parquet file (or a
folder of them) or newline-delimited JSON in the same shape, which tests use.

Rules, the same as the OpenStreetMap step (osm.py):
- Only going-out venues may become NEW places. Everyday rows (shops, offices, clinics) may join a
  place already in the store, but never add one.
- A row with a closed date never adds a place. If it is the record of a place we already hold, a
  person is asked to confirm the closure; nothing is closed automatically.
- Email addresses are never read or stored.
- A paused or opted-out `fsq` source loads nothing. A removed or held place is never revived.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import defaultdict
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

import duckdb

from .areas import BBox
from .categories import CATEGORIES, OTHER, is_kept_out
from .going_out import SOURCE_CATEGORY, after_load
from .match import MatchResult, Pair, Venue, group_duplicates, match
from .osm import (
    ADD_FIELD_VALUES,
    DROP_FIELD_VALUES,
    INSERT_CANDIDATE,
    INSERT_QUEUE,
    POINT,
    _set,
    _touch,
)
from .switch import SourceStopped, source_state

SOURCE = "fsq"
LICENCE = "Apache-2.0"
ATTRIBUTION = "Foursquare Open Source Places © Foursquare Labs, Inc. (Apache License 2.0)"
PLACE_URL = "https://foursquare.com/v/{}"

# Foursquare category label segment (lower case) -> (our category, subcategory). A label is a path
# such as "Dining and Drinking > Bar > Cocktail Bar"; the most specific segment listed here wins.
# Subcategories reuse the Overture names osm.py uses, so search and filters treat sources alike.
LABELS: dict[str, tuple[str, str]] = {
    # food
    "restaurant": ("food", "restaurant"),
    "fast food restaurant": ("food", "fast_food_restaurant"),
    "café": ("food", "cafe"),
    "cafe": ("food", "cafe"),
    "cafe, coffee, and tea house": ("food", "cafe"),
    "coffee shop": ("food", "coffee_shop"),
    "tea room": ("food", "tea_room"),
    "bakery": ("food", "bakery"),
    "dessert shop": ("food", "dessert_shop"),
    "ice cream parlor": ("food", "ice_cream_shop"),
    "food court": ("food", "food_court"),
    "food truck": ("food", "food_truck_stand"),
    "food stand": ("food", "food_truck_stand"),
    # drinks
    "bar": ("drinks", "bar"),
    "pub": ("drinks", "pub"),
    "beer bar": ("drinks", "bar"),
    "beer garden": ("drinks", "beer_garden"),
    "brewery": ("drinks", "brewery"),
    "cocktail bar": ("drinks", "cocktail_bar"),
    "wine bar": ("drinks", "wine_bar"),
    "sports bar": ("drinks", "sports_bar"),
    "dive bar": ("drinks", "bar"),
    "hotel bar": ("drinks", "hotel_bar"),
    "rooftop bar": ("drinks", "bar"),
    "winery": ("drinks", "winery"),
    "distillery": ("drinks", "distillery"),
    "juice bar": ("drinks", "smoothie_juice_bar"),
    "bubble tea shop": ("drinks", "bubble_tea_shop"),
    # nightlife
    "lounge": ("nightlife", "lounge"),
    "hookah bar": ("nightlife", "hookah_bar"),
    "night club": ("nightlife", "dance_club"),
    "nightclub": ("nightlife", "dance_club"),
    "nightlife spot": ("nightlife", "lounge"),
    "karaoke bar": ("nightlife", "karaoke_venue"),
    "comedy club": ("nightlife", "comedy_club"),
    "music venue": ("nightlife", "music_venue"),
    "jazz and blues venue": ("nightlife", "jazz_and_blues_venue"),
    "jazz club": ("nightlife", "jazz_and_blues_venue"),
    # events
    "event space": ("events", "event_venue"),
    "stadium": ("events", "stadium_arena"),
    "arena": ("events", "stadium_arena"),
    "concert hall": ("events", "event_venue"),
    "amphitheater": ("events", "auditorium"),
    "auditorium": ("events", "auditorium"),
    "fairgrounds": ("events", "fairgrounds"),
    "racetrack": ("events", "race_track"),
    "festival": ("events", "event_venue"),
    # culture
    "movie theater": ("culture", "movie_theater"),
    "theater": ("culture", "theatre_venue"),
    "performing arts venue": ("culture", "theatre_venue"),
    "museum": ("culture", "museum"),
    "art museum": ("culture", "museum"),
    "art gallery": ("culture", "art_gallery"),
    "arts and crafts center": ("culture", "cultural_center"),
    "cultural center": ("culture", "cultural_center"),
    "historic and protected site": ("culture", "historic_site"),
    "monument": ("culture", "historic_site"),
    "library": ("culture", "library"),
    # family
    "park": ("family", "park"),
    "garden": ("family", "garden"),
    "botanical garden": ("family", "garden"),
    "playground": ("family", "playground"),
    "water park": ("family", "water_park"),
    "amusement park": ("family", "amusement_park"),
    "theme park": ("family", "amusement_park"),
    "zoo": ("family", "zoo"),
    "aquarium": ("family", "aquarium"),
    "arcade": ("family", "arcade"),
    "bowling alley": ("family", "bowling_alley"),
    "escape room": ("family", "escape_room"),
    "mini golf course": ("family", "miniature_golf_course"),
    "skating rink": ("family", "ice_skating_rink"),
    "go kart track": ("family", "amusement_attraction"),
    "market": ("family", "market"),
    "flea market": ("family", "market"),
    # hospitality and getaways
    "hotel": ("hospitality", "hotel"),
    "motel": ("hospitality", "hotel"),
    "hostel": ("hospitality", "hostel"),
    "bed and breakfast": ("hospitality", "guest_house"),
    "guest house": ("hospitality", "guest_house"),
    "vacation rental": ("hospitality", "service_apartment"),
    "resort": ("getaways", "resort"),
    "campground": ("getaways", "campground"),
    "nature preserve": ("getaways", "nature_reserve"),
    "national park": ("getaways", "nature_reserve"),
    # wellness
    "gym": ("wellness", "gym"),
    "gym and studio": ("wellness", "gym"),
    "spa": ("wellness", "spa"),
    "golf course": ("wellness", "golf_course"),
    # business
    "convention center": ("business", "convention_center"),
    "conference center": ("business", "conference_center"),
    "coworking space": ("business", "coworking_space"),
}
# A top level alone ("Dining and Drinking") says the kind of place, but not which.
TOP_LEVELS: dict[str, tuple[str, str]] = {
    "dining and drinking": ("food", "food_and_drink"),
    "arts and entertainment": ("culture", "arts_and_entertainment"),
    "event": ("events", "event_venue"),
}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_") or OTHER


def kept_out(labels: Iterable[str], category: str) -> bool:
    """Is this a casino, a betting shop or a strip club, by any of its labels? The app holds none.
    A hotel with a casino inside is still a hotel."""
    return category not in ("hospitality", "getaways") and is_kept_out(*(p for lab in labels for p in lab.split(">")))


def classify_labels(labels: Iterable[str] | None) -> tuple[str, str, str | None]:
    """(category, subcategory, matched label) for a row's category labels. The first label that is a
    going-out kind wins (Foursquare lists the primary one first). Rows that fit none are everyday:
    category `other`, subcategory from their own most specific label."""
    labels = [str(lab) for lab in (labels or []) if lab]
    for lab in labels:
        parts = [p.strip().lower() for p in lab.split(">") if p.strip()]
        for part in reversed(parts):
            if part in LABELS:
                cat, sub = LABELS[part]
                return cat, sub, lab
        if parts and parts[0] in TOP_LEVELS:
            cat, sub = TOP_LEVELS[parts[0]]
            return cat, sub, lab
    if labels:
        leaf = labels[0].split(">")[-1].strip()
        return OTHER, slug(leaf), labels[0]
    return OTHER, OTHER, None


@dataclass
class FsqPlace:
    fsq_id: str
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
    closed_on: str | None  # Foursquare's date_closed: the place has closed
    licence: str = LICENCE
    attribution: str = ATTRIBUTION
    raw_facts: dict = field(default_factory=dict)

    @property
    def going_out(self) -> bool:
        return self.category in CATEGORIES

    @property
    def closed(self) -> bool:
        return self.closed_on is not None

    def fields(self) -> dict:
        """The place columns this source gives (None left out). Never `status` or `hours`: Foursquare
        has no hours, and a closure is for a person to confirm, not for a load to write."""
        values = {
            "name": self.name, "category": self.category, "subcategory": self.subcategory,
            "address": self.address, "locality": self.locality, "country": self.country,
            "phone": self.phone, "website": self.website, "instagram": self.instagram,
        }
        return {k: v for k, v in values.items() if v is not None}


# Reading ----------------------------------------------------------------------------------------

# Columns read from the file. `email` is deliberately absent: it is never read, so never stored.
# `fsq_place_id` is the 2025 name; `fsq_id` the earlier one.
COLUMNS = (
    "fsq_place_id", "fsq_id", "name", "latitude", "longitude", "address", "locality", "region", "postcode",
    "country", "tel", "website", "instagram", "fsq_category_ids", "fsq_category_labels",
    "date_created", "date_refreshed", "date_closed",
)


def _relation(path: Path) -> str:
    p = str(path).replace("'", "''")
    if path.is_dir():
        return f"read_parquet('{p}/**/*.parquet', union_by_name = true)"
    if path.suffix == ".parquet":
        return f"read_parquet('{p}')"
    return f"read_json('{p}', format = 'newline_delimited')"


def read_rows(path: Path, bbox: BBox) -> list[dict]:
    """Rows inside the box from a local Parquet file, a folder of them, or ndjson, as dicts. Only the
    columns in COLUMNS are read (never email)."""
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(f"no Foursquare file at {path}")
    con = duckdb.connect()
    rel = _relation(path)
    have = {r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {rel}").fetchall()}
    cols = [c for c in COLUMNS if c in have]
    if not ({"fsq_place_id", "fsq_id"} & have) or not {"name", "latitude", "longitude"} <= have:
        raise ValueError(f"{path} is not in the Foursquare open places shape (columns: {sorted(have)})")
    q = (f"SELECT {', '.join(cols)} FROM {rel} "
         "WHERE latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?")
    cur = con.execute(q, [bbox.min_lat, bbox.max_lat, bbox.min_lng, bbox.max_lng])
    names = [d[0] for d in cur.description]
    return [dict(zip(names, row, strict=True)) for row in cur.fetchall()]


def file_version(path: Path) -> str:
    """A short label that changes whenever the file (or any file in the folder) changes."""
    path = Path(path)
    files = sorted(p for p in path.rglob("*") if p.is_file()) if path.is_dir() else [path]
    parts = [f"{p.name}:{p.stat().st_size}:{p.stat().st_mtime_ns}" for p in files]
    return "file-" + hashlib.sha256("|".join(parts).encode()).hexdigest()[:12]


# Shaping ----------------------------------------------------------------------------------------


def _text(v) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def _date(v) -> str | None:
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, date):
        return v.isoformat()
    s = str(v).strip()
    return s[:10] or None


def _labels(v) -> list[str]:
    if v is None:
        return []
    if isinstance(v, str):
        return [v] if v.strip() else []
    return [str(x) for x in v if x]


def _instagram(v) -> str | None:
    h = _text(v)
    if not h:
        return None
    if h.startswith("http"):
        return h
    return f"https://www.instagram.com/{h.lstrip('@')}"


def shape(rows: Iterable[dict], bbox: BBox, version: str) -> Iterator[FsqPlace]:
    """Named rows inside the box, in the place shape. Everyday rows are kept (they may join an
    existing place); the loader decides what may be added."""
    seen: set[str] = set()
    for row in rows:
        fsq_id = _text(row.get("fsq_place_id")) or _text(row.get("fsq_id"))
        name = _text(row.get("name"))
        lat, lng = row.get("latitude"), row.get("longitude")
        if not fsq_id or not name or lat is None or lng is None or fsq_id in seen:
            continue
        lat, lng = float(lat), float(lng)
        if not bbox.contains(lng, lat):
            continue
        labels = _labels(row.get("fsq_category_labels"))
        category, subcategory, matched = classify_labels(labels)
        if kept_out(labels, category):
            continue
        country = (_text(row.get("country")) or "").upper()[:2] or None
        closed_on = _date(row.get("date_closed"))
        seen.add(fsq_id)
        yield FsqPlace(
            fsq_id=fsq_id,
            name=name,
            category=category,
            subcategory=subcategory,
            lng=round(lng, 7),
            lat=round(lat, 7),
            address=_text(row.get("address")),
            locality=_text(row.get("locality")),
            country=country,
            phone=_text(row.get("tel")),
            website=_text(row.get("website")),
            instagram=_instagram(row.get("instagram")),
            closed_on=closed_on,
            # Facts and links only: no email, no raw row.
            raw_facts={
                "version": version,
                "category_ids": [str(x) for x in (row.get("fsq_category_ids") or [])],
                "category_labels": labels,
                "matched_label": matched,
                "date_created": _date(row.get("date_created")),
                "date_refreshed": _date(row.get("date_refreshed")),
                "date_closed": closed_on,
                "url": PLACE_URL.format(fsq_id),
            },
        )


def read_file(path: Path, bbox: BBox) -> tuple[list[FsqPlace], str]:
    version = file_version(path)
    return list(shape(read_rows(path, bbox), bbox, version)), version


def as_venue(p: FsqPlace) -> Venue:
    # A closed row is matched as if open: a closed record must find its place, so the closure can go
    # to a person. The loader never merges a closed row's values.
    return Venue(p.fsq_id, p.name, p.lng, p.lat, p.category, "unverified", p.phone, p.website)


@dataclass
class Plan:
    """What a run would do: the match result over one record per venue, and the extra records of a venue."""

    result: MatchResult
    members: dict[str, list[str]] = field(default_factory=dict)  # kept record -> its twins in this file
    twin_unsure: list[Pair] = field(default_factory=list)  # going-out records that may twin an earlier one
    held: set[str] = field(default_factory=set)  # may twin a record still waiting for a person: left for later


def plan_matches(todo: list[FsqPlace], targets: list[Venue], all_places: list[Venue],
                 all_records: list[FsqPlace], anchors: list[Venue] | None = None) -> Plan:
    """Group the going-out records that are one venue (same rules as match.py), then match one record per
    venue against the places. Both the real load and the dry run use this, so their counts agree.

    `anchors` are records an earlier run put on the review list and nothing has linked since. A record
    that is, or may be, the twin of one waits with it: it is never added as a second place."""
    anchors = anchors or []
    waiting = {a.key for a in anchors}
    going = [p for p in todo if p.going_out and not p.closed]
    joined, twin_unsure = group_duplicates((as_venue(p) for p in going), anchors)
    held = {member for member, first in joined.items() if first in waiting}
    held |= {pair.osm.key for pair in twin_unsure if pair.other.key in waiting}
    members: dict[str, list[str]] = defaultdict(list)
    for member, first in sorted(joined.items()):
        if member not in held:
            members[first].append(member)
    twin_unsure = [pair for pair in twin_unsure if pair.osm.key not in held]
    apart = set(joined) | held | {pair.osm.key for pair in twin_unsure}
    keep = [p for p in todo if p.fsq_id not in apart]
    # A phone or website proves a twin of a place only if no other record in the file has it: the twins
    # and the held-back records are not counted, they are the same venue.
    counted = [as_venue(p) for p in all_records if p.fsq_id not in apart]
    result = match([as_venue(p) for p in keep], targets, all_osm=counted, all_others=all_places)
    # A possible twin of a record that goes to a person in this run waits with it too.
    asked = {pair.osm.key for pair in result.unsure}
    held |= {pair.osm.key for pair in twin_unsure if pair.other.key in asked}
    twin_unsure = [pair for pair in twin_unsure if pair.other.key not in asked]
    return Plan(result, dict(members), twin_unsure, held)


# Loading ----------------------------------------------------------------------------------------
# Runs inside the caller's transaction, like osm.load_osm. Every value is filed as the `fsq`
# source's value (place_field_values), so a purge or takedown of Foursquare reaches exactly what
# came from it.


@dataclass
class LoadReport:
    loaded: int = 0  # named rows read from the file inside the box
    matched: int = 0  # joined to a place already in the store this run
    new: int = 0  # going-out venues added as new places
    unsure: int = 0  # sent to the review list this run
    refreshed: int = 0  # linked on an earlier run; values refreshed
    waiting: int = 0  # already on the review list from an earlier run; left alone
    skipped_removed: int = 0  # linked to (or the certain twin of) a place we took down; not touched
    everyday_left: int = 0  # everyday rows with no sure place to join: never added
    closed_left: int = 0  # closed rows with no sure place to join: never added
    closures: int = 0  # closed rows of places we hold: sent to a person to confirm
    twins: int = 0  # more records of a venue already counted above: linked to its place, no place of their own
    twin_waiting: int = 0  # (possible) twins left unlinked this run: their other record is on the review list
    closed_twin: int = 0  # closed records of a place with an open record: stored, no closure asked
    hidden_by_rule: int = 0  # no place to go out to: hidden after this load (going_out.py)
    shown_again: int = 0  # hidden before; a second source or a person brought it back
    needs_person: int = 0  # the rule on places to go out to fits, but a person has to look; not changed

    def lines(self) -> list[str]:
        return [f"  {k:<16} {v:>7,}" for k, v in self.__dict__.items()]


# Targets: every place in the box, removed and held ones included (so a place we took down never comes
# back as new). A place Foursquare added alone is a target too: a second Foursquare record of the same
# venue joins it. The record already linked to a place is never matched again (it is not in the to-do).
PLACES_SQL = f"""
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), {SOURCE_CATEGORY}, p.status, p.phone, p.website,
       b.blocked, true AS target
FROM public.places p
CROSS JOIN LATERAL (
  SELECT (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL) AS blocked
) b
WHERE p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
"""

INSERT_PLACE = f"""
INSERT INTO public.places (name, category, subcategory, location, address, locality, country, phone, website,
                           instagram, status, source_ids, first_seen, last_seen)
VALUES (%(name)s, %(category)s, %(subcategory)s, {POINT}, %(address)s, %(locality)s, %(country)s, %(phone)s,
        %(website)s, %(instagram)s, 'unverified', jsonb_build_object('fsq', %(fsq_id)s::text), now(), now())
RETURNING id::text
"""

# The place's status is left alone: a person decides closures.
UPDATE_OWN_PLACE = f"""
UPDATE public.places SET name = %(name)s, category = %(category)s, subcategory = %(subcategory)s,
  location = {POINT}, address = %(address)s, locality = %(locality)s, country = %(country)s, phone = %(phone)s,
  website = %(website)s, instagram = %(instagram)s, last_seen = now()
WHERE id = %(place_id)s
"""

LINK_EXTERNAL_ID = """
INSERT INTO public.place_external_ids (place_id, system, external_id) VALUES (%(place_id)s, 'fsq', %(fsq_id)s)
ON CONFLICT (system, external_id) DO UPDATE SET place_id = excluded.place_id, updated_at = now()
"""

UPSERT_SOURCE = """
INSERT INTO public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
VALUES (%(place_id)s, 'fsq', %(fsq_id)s, %(licence)s, %(attribution)s, now(), %(version)s, %(raw)s::jsonb)
ON CONFLICT (source, source_id) DO UPDATE SET
  place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
  fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts
"""

# A closure waiting for a person on this place, from any source: not sent twice.
CLOSURE_WAITING = """
SELECT DISTINCT c.match_id::text
FROM public.candidates c JOIN public.verification_queue q ON q.candidate_id = c.id
WHERE c.kind = 'venue_change' AND c.fields ->> 'type' = 'closure_permanent'
  AND c.match_id = ANY(%(places)s::uuid[]) AND q.state <> 'decided'
"""

# This closure (same place, same date) was asked before, whatever the person answered: not asked again.
CLOSURE_ASKED = """
SELECT 1 FROM public.candidates
WHERE kind = 'venue_change' AND source_id = %(src)s AND match_id = %(place)s::uuid
  AND evidence ->> 'date_closed' = %(date)s
LIMIT 1
"""

# Records on the review list that no place holds yet. Their twins wait with them (see plan_matches).
WAITING_RECORDS = """
SELECT DISTINCT ON (c.evidence ->> 'fsq_id')
       c.evidence ->> 'fsq_id', c.fields ->> 'name', (c.fields ->> 'lng')::float8, (c.fields ->> 'lat')::float8,
       coalesce(c.fields ->> 'category', 'other'), c.fields ->> 'phone', c.fields ->> 'website'
FROM public.candidates c
WHERE c.source_id = %(src)s AND c.kind = 'place' AND c.evidence ->> 'fsq_id' IS NOT NULL
  AND c.fields ->> 'name' IS NOT NULL
  AND (c.fields ->> 'lng')::float8 BETWEEN %(min_lng)s AND %(max_lng)s
  AND (c.fields ->> 'lat')::float8 BETWEEN %(min_lat)s AND %(max_lat)s
  AND NOT EXISTS (SELECT 1 FROM public.place_external_ids e
                  WHERE e.system = 'fsq' AND e.external_id = c.evidence ->> 'fsq_id')
ORDER BY c.evidence ->> 'fsq_id'
"""

INSERT_CLOSURE = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, match_id, decision)
VALUES ('venue_change', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s, %(place)s::uuid, 'queued')
RETURNING id
"""

INSERT_CLOSURE_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, ARRAY['closure'], now() + interval '7 days')
"""


def _params(p: FsqPlace, **extra) -> dict:
    return {
        "fsq_id": p.fsq_id, "name": p.name, "category": p.category, "subcategory": p.subcategory,
        "lng": p.lng, "lat": p.lat, "address": p.address, "locality": p.locality, "country": p.country,
        "phone": p.phone, "website": p.website, "instagram": p.instagram,
        "licence": p.licence, "attribution": p.attribution, "raw": json.dumps(p.raw_facts), **extra,
    }


def place_venues(conn, bbox: BBox) -> tuple[list[Venue], list[Venue]]:
    with conn.cursor() as cur:
        cur.execute(PLACES_SQL, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat))
        rows = cur.fetchall()
    everyone = [Venue(*row[:8], blocked=row[8]) for row in rows]
    return [v for v, row in zip(everyone, rows, strict=True) if row[9]], everyone


def _merge_values(cur, place_id: str, p: FsqPlace, src: tuple) -> None:
    base = {"place_id": place_id, "src": src[0], "licence_class": src[1]}
    cur.execute(DROP_FIELD_VALUES, base)
    lost = sorted({r[0] for r in cur.fetchall()})
    cur.execute(ADD_FIELD_VALUES, {**base, "fields": json.dumps(p.fields()), "lng": p.lng, "lat": p.lat})
    cur.execute("SELECT private.recompute_place_fields(%s, %s::text[], false)", (place_id, lost))


def _closure(cur, src_id, place_id: str, name: str, p: FsqPlace, version: str, waiting: set[str]) -> bool:
    """Ask a person to confirm a closure Foursquare reports. Nothing on the place changes."""
    if place_id in waiting:
        return False
    cur.execute(CLOSURE_ASKED, {"src": src_id, "place": place_id, "date": p.closed_on})
    if cur.fetchone():
        return False
    sentence = f"Foursquare says this place closed on {p.closed_on}. Please confirm."
    evidence = {
        "kind": "source_says_closed", "text": sentence, "note": sentence, "source": SOURCE,
        "source_id": p.fsq_id, "url": p.raw_facts["url"], "date_closed": p.closed_on, "version": version,
        "licence": p.licence, "attribution": p.attribution,
    }
    cur.execute(INSERT_CLOSURE, {
        "fields": json.dumps({"place_id": place_id, "type": "closure_permanent", "name": name}),
        "evidence": json.dumps(evidence), "src": src_id, "place": place_id,
    })
    cur.execute(INSERT_CLOSURE_QUEUE, {"cand": cur.fetchone()[0]})
    waiting.add(place_id)
    return True


def load_fsq(conn, places: list[FsqPlace], bbox: BBox, version: str) -> tuple[LoadReport, MatchResult]:
    """Match and write Foursquare places. Returns the counts and this run's match result."""
    report = LoadReport(loaded=len(places))
    by_id = {p.fsq_id: p for p in places}
    ids = list(by_id)
    src = source_state(conn, SOURCE, lock=True)  # the row lock holds the switch until the load commits
    if src[2]:
        raise SourceStopped(f"the '{SOURCE}' source is {src[2]} in public.sources; nothing was loaded")
    with conn.cursor() as cur:
        cur.execute(
            "SELECT e.external_id, e.place_id::text, "
            "       CASE WHEN p.listing_status = 'removed' "
            "              OR private.admin_takedown_hold('places', p.id) IS NOT NULL "
            "            THEN 'removed' ELSE p.listing_status END, p.source_ids, p.name "
            "FROM public.place_external_ids e JOIN public.places p ON p.id = e.place_id "
            "WHERE e.system = 'fsq' AND e.external_id = ANY(%s)",
            (ids,),
        )
        linked = {r[0]: (r[1], r[2], r[3], r[4]) for r in cur.fetchall()}
        cur.execute(
            "SELECT DISTINCT evidence ->> 'fsq_id' FROM public.candidates "
            "WHERE source_id = %s AND kind = 'place' AND evidence ->> 'fsq_id' = ANY(%s)",
            (src[0], ids),
        )
        waiting = {r[0] for r in cur.fetchall()}
        cur.execute(CLOSURE_WAITING, {"places": [v[0] for v in linked.values()]})
        closure_waiting = {r[0] for r in cur.fetchall()}

        # The records of each place in this file, open and closed. A place with two records takes its
        # values from ONE of them (the lowest Foursquare ID among the open ones), so a reload gives the
        # same values every time and never flips between the records.
        open_of: dict[str, list[FsqPlace]] = defaultdict(list)
        closed_of: dict[str, list[FsqPlace]] = defaultdict(list)
        place_info: dict[str, tuple[list, str]] = {}  # place id -> (source_ids, name)
        new_places: set[str] = set()  # added this run: their values are already the first record's

        # 1. Records joined on an earlier run.
        for fsq_id, (place_id, listing, source_ids, name) in linked.items():
            p = by_id[fsq_id]
            if listing == "removed":
                report.skipped_removed += 1
                continue
            place_info[place_id] = (source_ids, name)
            (closed_of if p.closed else open_of)[place_id].append(p)
            if not p.closed:
                report.refreshed += 1
        report.waiting = len(waiting - set(linked))

        # 2. Everything else is matched against places in the box.
        todo = [by_id[i] for i in ids if i not in linked and i not in waiting]
        targets, all_places = place_venues(conn, bbox)
        cur.execute(WAITING_RECORDS, {"src": src[0], "min_lng": bbox.min_lng, "max_lng": bbox.max_lng,
                                      "min_lat": bbox.min_lat, "max_lat": bbox.max_lat})
        plan = plan_matches(todo, targets, all_places, places, [Venue(*row) for row in cur.fetchall()])
        result = plan.result
        names = {v.key: v.name for v in all_places}
        rep_place: dict[str, str] = {}  # record -> the place it joined or created, for the twins' sake

        def twins_of(fsq_id: str) -> list[FsqPlace]:
            return [by_id[k] for k in plan.members.get(fsq_id, [])]

        matched_places = [pair.other.key for pair in result.matched]
        if matched_places:
            cur.execute("SELECT id::text, source_ids FROM public.places WHERE id = ANY(%s::uuid[])",
                        (matched_places,))
            for pid, sids in cur.fetchall():
                place_info[pid] = (sids, names.get(pid, ""))
        for pair in result.matched:
            p, place_id = by_id[pair.osm.key], pair.other.key
            twins = twins_of(p.fsq_id)
            rep_place[p.fsq_id] = place_id
            place_info.setdefault(place_id, ([], names.get(place_id, p.name)))
            for q in [p, *twins]:
                cur.execute(LINK_EXTERNAL_ID, {"fsq_id": q.fsq_id, "place_id": place_id})
                raw = {**q.raw_facts, "match": pair.evidence() if q is p else {"reason": "twin_record"}}
                cur.execute(UPSERT_SOURCE, {**_params(q, place_id=place_id, version=version), "raw": json.dumps(raw)})
                (closed_of if q.closed else open_of)[place_id].append(q)
            if not p.closed:
                report.matched += 1
            report.twins += len(twins)

        # The certain twin of a removed or held place: add nothing, pin the ID so later runs skip it.
        for pair in result.skipped:
            for q in [by_id[pair.osm.key], *twins_of(pair.osm.key)]:
                cur.execute(LINK_EXTERNAL_ID, {"fsq_id": q.fsq_id, "place_id": pair.other.key})
                report.skipped_removed += 1

        _set(cur, "tonightly.source", SOURCE)
        for v in result.new:
            p = by_id[v.key]
            if p.closed:
                report.closed_left += 1
                continue
            if not p.going_out:
                report.everyday_left += 1
                continue
            cur.execute(INSERT_PLACE, _params(p))
            place_id = cur.fetchone()[0]
            rep_place[p.fsq_id] = place_id
            new_places.add(place_id)
            place_info[place_id] = ([SOURCE], p.name)
            report.new += 1
            for q in [p, *twins_of(p.fsq_id)]:
                if q is not p:  # the first record's ID is linked by the place's own source_ids
                    cur.execute(LINK_EXTERNAL_ID, {"fsq_id": q.fsq_id, "place_id": place_id})
                    report.twins += 1
                cur.execute(UPSERT_SOURCE, _params(q, place_id=place_id, version=version))
                open_of[place_id].append(q)

        # Values and closures, once per place, after every record of it is known.
        for place_id in sorted(set(open_of) | set(closed_of)):
            source_ids, name = place_info.get(place_id, ([], names.get(place_id, "")))
            records = sorted(open_of.get(place_id, []), key=lambda r: r.fsq_id)
            if records and place_id not in new_places:
                canon = records[0]
                if set(source_ids) == {SOURCE}:
                    _set(cur, "tonightly.source", SOURCE)
                    cur.execute(UPDATE_OWN_PLACE, _params(canon, place_id=place_id))
                else:
                    _touch(cur, place_id)
                    _merge_values(cur, place_id, canon, src)
                _set(cur, "tonightly.source", SOURCE)
            for q in records:
                if q.fsq_id in linked:  # (records matched or created this run were filed above)
                    cur.execute(UPSERT_SOURCE, _params(q, place_id=place_id, version=version))
            closed = sorted(closed_of.get(place_id, []), key=lambda r: r.fsq_id)
            for q in closed:
                if q.fsq_id in linked:
                    cur.execute(UPSERT_SOURCE, _params(q, place_id=place_id, version=version))
            if closed and records:
                report.closed_twin += len(closed)  # another record of this place is open: a person is not asked
            elif closed:
                cur.execute(CLOSURE_WAITING, {"places": [place_id]})
                closure_waiting |= {r[0] for r in cur.fetchall()}
                report.closures += _closure(cur, src[0], place_id, name, closed[0], version, closure_waiting)

        # Twins whose first record is on the review list wait with it: no second item, nothing linked.
        report.twin_waiting += len(plan.held)
        for pair in result.unsure:
            report.twin_waiting += len(plan.members.get(pair.osm.key, []))

        removed = {pair.osm.key: pair.other for pair in result.skipped}  # first record -> the removed place
        for pair in plan.twin_unsure:
            p = by_id[pair.osm.key]
            first = pair.other
            gone = removed.get(first.key)
            place_id = None if gone else rep_place.get(first.key)
            if gone:
                pair.reason = "weak_match_blocked"  # a person is told the other record's place was taken down
            evidence = {
                "fsq_id": p.fsq_id, "url": p.raw_facts["url"], "version": version,
                "category_labels": p.raw_facts["category_labels"],
                "licence": p.licence, "attribution": p.attribution, "match": pair.evidence(),
                "possible_place": {"id": gone.key if gone else place_id, "name": gone.name if gone else first.name,
                                   "removed_or_held": gone is not None, "same_file_record": first.key},
            }
            cur.execute(INSERT_CANDIDATE, {
                "fields": json.dumps({**p.fields(), "lat": p.lat, "lng": p.lng}), "evidence": json.dumps(evidence),
                "src": src[0], "match_id": place_id, "score": round(pair.name_score, 3),
            })
            cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0], "reasons": ["mid_confidence", "new_source"]})
            report.unsure += 1

        for pair in result.unsure:
            p = by_id[pair.osm.key]
            # Unsure everyday and closed rows are left out: a person would be asked about a place we
            # would never add, and the review list must stay short.
            if p.closed:
                report.closed_left += 1
                continue
            if not p.going_out:
                report.everyday_left += 1
                continue
            blocked = pair.other is not None and pair.other.blocked
            evidence = {
                "fsq_id": p.fsq_id, "url": p.raw_facts["url"], "version": version,
                "category_labels": p.raw_facts["category_labels"],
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
            cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0], "reasons": ["mid_confidence", "new_source"]})
            report.unsure += 1
        _set(cur, "tonightly.source", "")
    after_load(conn, "fsq", bbox, report)
    return report, result


def dry_run_counts(places: list[FsqPlace], result: MatchResult | Plan) -> dict[str, int]:
    """What a load would do, from a match against a file instead of the database. Given a Plan, it
    counts the way the real load does: twins join their first record's place and add nothing."""
    plan = result if isinstance(result, Plan) else Plan(result)
    result = plan.result
    by_id = {p.fsq_id: p for p in places}
    twins = plan.members
    counts = {"loaded": len(places), "matched": 0, "new": 0, "unsure": len(plan.twin_unsure), "everyday_left": 0,
              "closed_left": 0, "closures": 0,
              "skipped_removed": sum(1 + len(twins.get(x.osm.key, [])) for x in result.skipped)}
    if twins or plan.held:  # the keys appear only when there are twins, so a file with none reads as before
        counts["twins"] = sum(len(twins.get(p.osm.key, [])) for p in result.matched) \
            + sum(len(twins.get(v.key, [])) for v in result.new if by_id[v.key].going_out and not by_id[v.key].closed)
        counts["twin_waiting"] = len(plan.held) + sum(len(twins.get(x.osm.key, [])) for x in result.unsure)
    for pair in result.matched:
        counts["closures" if by_id[pair.osm.key].closed else "matched"] += 1
    for p in [by_id[v.key] for v in result.new] + [by_id[x.osm.key] for x in result.unsure]:
        if p.closed:
            counts["closed_left"] += 1
        elif not p.going_out:
            counts["everyday_left"] += 1
    counts["new"] = sum(1 for v in result.new if by_id[v.key].going_out and not by_id[v.key].closed)
    counts["unsure"] += sum(1 for x in result.unsure if by_id[x.osm.key].going_out and not by_id[x.osm.key].closed)
    return counts
