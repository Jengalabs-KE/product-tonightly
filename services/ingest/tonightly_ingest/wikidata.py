"""Wikidata venues: landmarks, museums, theatres, stadiums, parks, malls, hotels and more, with item IDs.

Wikidata's structured data is public domain (CC0-1.0). We still credit "Wikidata" and keep the item ID
and link on every record, so the source can be switched off, purged or taken down by itself.

What we keep: venue facts only. Item ID, label (English, then Swahili), class, point, official website,
street address, and a closed or dissolved date. The query asks for nothing else: no people (items that
are an instance of human are filtered out), no owners, founders or directors, no emails, no phone
numbers, no images. The shaper reads only those fields, so anything else in a reply is dropped.

The live fetch is OFF. On 8 Dec 2026 https://query.wikidata.org/robots.txt said
"User-agent: * / Disallow: /sparql". So the fetcher reads robots.txt first and stops when it refuses,
before sending any query, and the migration adds the `wikidata` source paused. Saved replies load with
`--input`. See services/ingest/README.md ("Wikidata") for what was read and the options.

Rules a live run follows when robots.txt allows it: one request at a time, a User-Agent that names the
job and a team contact (INGEST_CONTACT; with it unset nothing is sent), Retry-After honoured, back-off
on 429 and 5xx, a time-out, the reply cached. A partial or broken reply raises: nothing is loaded.
"""

from __future__ import annotations

import email.utils
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .areas import BBox
from .going_out import SOURCE_CATEGORY, after_load
from .match import CLOSED, MatchResult, Venue, match

SOURCE = "wikidata"
SPARQL_URL = "https://query.wikidata.org/sparql"
ROBOTS_URL = "https://query.wikidata.org/robots.txt"
LICENCE = "CC0-1.0"
ATTRIBUTION = "Wikidata"
EXTRACT_VERSION = "wikidata-venues/1"  # change when the query or the shaping changes
CLIENT = "PlansyIngest/0.1"
ITEM_URL = "https://www.wikidata.org/wiki/"

# The allow list of classes: Wikidata class ID -> (our category, subcategory). An item matches if it
# is an instance of the class or of a subclass of it. Listed most specific first: when an item is in
# several classes, the first listed one names it ("art museum" before "museum", "zoo" before "park").
# Every class must come before its parents that are also listed; a test checks this against saved links.
# Tourist attraction (Q570116) is left out on purpose: it is a broad parent and adds no subcategory.
CLASSES: dict[str, tuple[str, str]] = {
    "Q207694": ("culture", "museum"),  # art museum
    "Q33506": ("culture", "museum"),  # museum
    "Q1007870": ("culture", "art_gallery"),  # art gallery
    "Q153562": ("culture", "theatre_venue"),  # opera house
    "Q24354": ("culture", "theatre_venue"),  # theatre building
    "Q41253": ("culture", "movie_theater"),  # cinema
    "Q1060829": ("nightlife", "music_venue"),  # concert hall
    "Q1329623": ("culture", "cultural_center"),  # cultural centre
    "Q4989906": ("culture", "historic_site"),  # monument
    "Q483110": ("events", "stadium_arena"),  # stadium
    "Q46169": ("getaways", "nature_reserve"),  # national park
    "Q179049": ("getaways", "nature_reserve"),  # nature reserve
    "Q167346": ("family", "garden"),  # botanical garden
    "Q43501": ("family", "zoo"),  # zoo (a subclass of park, so listed before it)
    "Q194195": ("family", "amusement_park"),  # amusement park
    "Q22698": ("family", "park"),  # park
    "Q11315": ("family", "shopping_center"),  # shopping mall
    "Q27686": ("hospitality", "hotel"),  # hotel
    "Q622425": ("nightlife", "dance_club"),  # nightclub
    "Q187456": ("drinks", "bar"),  # bar
    "Q30022": ("food", "cafe"),  # coffeehouse
    "Q11707": ("food", "restaurant"),  # restaurant
}
HUMAN = "Q5"

# Every property the query names. A test checks the query names no other.
PROPERTIES = {
    "P31": "instance of",
    "P279": "subclass of",
    "P625": "coordinate location",
    "P856": "official website",
    "P6375": "street address",
    "P576": "dissolved, abolished or demolished date",
    "P3999": "date of official closure",
}
VARIABLES = ("item", "labelEn", "labelSw", "class", "coord", "website", "address", "dissolved", "closure")


def sparql_query(bbox: BBox) -> str:
    """One query for every item with a point in the box whose class is on the allow list."""
    classes = " ".join(f"wd:{q}" for q in CLASSES)
    return f"""SELECT ?item ?labelEn ?labelSw ?class ?coord ?website ?address ?dissolved ?closure WHERE {{
  SERVICE wikibase:box {{
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point({bbox.min_lng} {bbox.min_lat})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point({bbox.max_lng} {bbox.max_lat})"^^geo:wktLiteral .
  }}
  VALUES ?class {{ {classes} }}
  ?item wdt:P31/wdt:P279* ?class .
  FILTER NOT EXISTS {{ ?item wdt:P31 wd:{HUMAN} . }}
  OPTIONAL {{ ?item rdfs:label ?labelEn . FILTER(LANG(?labelEn) = "en") }}
  OPTIONAL {{ ?item rdfs:label ?labelSw . FILTER(LANG(?labelSw) = "sw") }}
  OPTIONAL {{ ?item wdt:P856 ?website . }}
  OPTIONAL {{ ?item wdt:P6375 ?address . }}
  OPTIONAL {{ ?item wdt:P576 ?dissolved . }}
  OPTIONAL {{ ?item wdt:P3999 ?closure . }}
}}"""


# Fetching ------------------------------------------------------------------------------------------


class SourceSkipped(Exception):  # noqa: N818 (a skip, not an error: the refresh run reports it and goes on)
    """The run did not happen, by rule: the source is switched off or no contact is set. Nothing sent."""


class RobotsRefused(RuntimeError):
    """robots.txt does not allow the query endpoint for our User-Agent. Nothing was sent."""


class PartialReply(ValueError):
    """The reply is cut off, not JSON, or not a full SPARQL result. Nothing is loaded."""


class FetchFailed(RuntimeError):
    """The server kept refusing (429 or 5xx) after the allowed tries, or answered with another error."""


@dataclass
class Response:
    status: int
    headers: dict[str, str]
    body: bytes


Http = Callable[[str, dict[str, str], float], Response]  # url, headers, timeout -> response


def urllib_get(url: str, headers: dict[str, str], timeout: float) -> Response:
    req = urllib.request.Request(url, headers=headers)  # noqa: S310 (fixed https URLs)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310
            return Response(res.status, {k.lower(): v for k, v in res.headers.items()}, res.read())
    except urllib.error.HTTPError as err:
        return Response(err.code, {k.lower(): v for k, v in (err.headers or {}).items()}, err.read() or b"")


_CONTACT_RE = re.compile(r"^(https://[^\s()]+|[^\s@()<>]+@[^\s@()<>]+\.[a-z]{2,})$", re.IGNORECASE)


def user_agent(contact: str | None) -> str:
    """Wikimedia's form: client/version (contact) library. The contact comes from INGEST_CONTACT only."""
    contact = (contact or "").strip()
    if not contact:
        raise SourceSkipped("INGEST_CONTACT is not set: Wikidata asks for a contact in the User-Agent, "
                            "so nothing was sent (set it to the team contact Nilay names, decision D11)")
    if not _CONTACT_RE.match(contact):
        raise SourceSkipped("INGEST_CONTACT must be one https:// web page or one email address; nothing was sent")
    return f"{CLIENT} ({contact}) python-urllib"


def robots_allow(ua: str, http: Http, url: str = SPARQL_URL, timeout: float = 30) -> None:
    """Read robots.txt now, every run. Raise RobotsRefused unless it allows the endpoint for us."""
    res = http(ROBOTS_URL, {"User-Agent": ua, "Accept-Encoding": "identity"}, timeout)
    if res.status in (401, 403):
        raise RobotsRefused(f"robots.txt answered {res.status}: treated as a refusal; nothing was sent")
    if res.status >= 500:
        raise FetchFailed(f"robots.txt answered {res.status}: cannot tell if the query is allowed; nothing was sent")
    if res.status >= 400:
        return  # no robots.txt: no rules
    parser = urllib.robotparser.RobotFileParser()
    parser.parse(res.body.decode("utf-8", "replace").splitlines())
    if not parser.can_fetch(ua, url):
        raise RobotsRefused(f"{ROBOTS_URL} disallows {urllib.parse.urlsplit(url).path} for our User-Agent; "
                            "nothing was sent")


def retry_after(value: str | None, now: float) -> float | None:
    """Seconds to wait from a Retry-After header (seconds or an HTTP date)."""
    if not value:
        return None
    value = value.strip()
    if value.isdigit():
        return float(value)
    try:
        when = email.utils.parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return None
    return max(0.0, when.timestamp() - now)


MAX_TRIES = 4
BACKOFF_S = 10.0  # first wait with no Retry-After; doubles each try
MAX_WAIT_S = 900.0  # a Retry-After longer than this ends the run instead of waiting
TIMEOUT_S = 75.0  # the query service stops a query at 60 s


def fetch(
    bbox: BBox,
    out: Path,
    *,
    contact: str | None,
    http: Http = urllib_get,
    sleep: Callable[[float], None] = time.sleep,
    clock: Callable[[], float] = time.time,
) -> Path:
    """Robots check, then one query, one at a time, with back-off. Writes the reply to `out`."""
    ua = user_agent(contact)  # no contact: skipped before any request
    robots_allow(ua, http)
    url = SPARQL_URL + "?" + urllib.parse.urlencode({"query": sparql_query(bbox), "format": "json"})
    headers = {"User-Agent": ua, "Accept": "application/sparql-results+json", "Accept-Encoding": "identity"}
    wait = BACKOFF_S
    for attempt in range(1, MAX_TRIES + 1):
        res = http(url, headers, TIMEOUT_S)
        if res.status == 200:
            doc = parse_reply(res.body)
            doc["plansy"] = {"fetched_at": datetime.fromtimestamp(clock(), UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                             "extract_version": EXTRACT_VERSION}
            out.parent.mkdir(parents=True, exist_ok=True)
            tmp = out.with_suffix(".part")
            tmp.write_text(json.dumps(doc))
            tmp.rename(out)
            return out
        if res.status != 429 and res.status < 500:
            raise FetchFailed(f"the query service answered {res.status}; not retried")
        if attempt == MAX_TRIES:
            break
        delay = retry_after(res.headers.get("retry-after"), clock())
        delay = wait if delay is None else delay
        if delay > MAX_WAIT_S:
            raise FetchFailed(f"the query service asked us to wait {delay:.0f}s; try the run again later")
        sleep(delay)
        wait = min(wait * 2, MAX_WAIT_S)
    raise FetchFailed(f"the query service answered {res.status} {MAX_TRIES} times; try the run again later")


def parse_reply(body: bytes | str) -> dict:
    """A full SPARQL JSON result, or PartialReply. A query that times out mid-stream still answers 200
    with JSON cut short, so a reply that does not parse is partial, never "fewer places"."""
    try:
        doc = json.loads(body)
    except (ValueError, UnicodeDecodeError) as exc:
        raise PartialReply(f"the reply is not complete JSON ({exc}); nothing loaded") from None
    if not isinstance(doc, dict):
        raise PartialReply("the reply is not a SPARQL result; nothing loaded")
    names = (doc.get("head") or {}).get("vars")
    bindings = (doc.get("results") or {}).get("bindings")
    if not isinstance(names, list) or not isinstance(bindings, list):
        raise PartialReply("the reply has no head.vars or results.bindings; nothing loaded")
    missing = {"item", "class", "coord"} - set(names)
    if missing:
        raise PartialReply(f"the reply lacks {sorted(missing)}; it is not this job's query; nothing loaded")
    return doc


def read_reply(path: Path) -> tuple[list[dict], str, str]:
    """(rows, fetch time, version label) from a saved reply. A broken file raises PartialReply."""
    doc = parse_reply(Path(path).read_bytes())
    meta = doc.get("plansy") or {}
    fetched_at = str(meta.get("fetched_at") or "local-file")
    return list(doc["results"]["bindings"]), fetched_at, f"{EXTRACT_VERSION}+{fetched_at}"


# Shaping -------------------------------------------------------------------------------------------

_QID = re.compile(r"^https?://www\.wikidata\.org/entity/(Q\d+)$")
_POINT = re.compile(r"^Point\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$")


@dataclass
class WikidataPlace:
    qid: str
    name: str
    name_lang: str
    category: str
    subcategory: str
    wd_class: str
    lng: float
    lat: float
    website: str | None
    address: str | None
    closed_on: str | None
    status: str
    fetched_at: str
    version: str
    licence: str = LICENCE
    attribution: str = ATTRIBUTION
    extract_version: str = EXTRACT_VERSION

    @property
    def url(self) -> str:
        return ITEM_URL + self.qid

    def fields(self) -> dict:
        values = {"name": self.name, "category": self.category, "subcategory": self.subcategory,
                  "address": self.address, "website": self.website, "status": self.status}
        return {k: v for k, v in values.items() if v is not None}

    def provenance(self) -> dict:
        return {"source": SOURCE, "item_id": self.qid, "url": self.url, "licence": self.licence,
                "credit": self.attribution, "fetched_at": self.fetched_at, "extract_version": self.extract_version}

    def raw_facts(self) -> dict:
        """Facts only, for place_sources.raw_facts."""
        return {**self.provenance(), "class": self.wd_class, "name_lang": self.name_lang,
                "closed_on": self.closed_on, "version": self.version}


def _val(row: dict, key: str) -> str | None:
    cell = row.get(key)
    if not isinstance(cell, dict):
        return None
    value = str(cell.get("value") or "").strip()
    return value or None


def _website(value: str | None) -> str | None:
    if not value or "@" in value.split("//", 1)[-1].split("/", 1)[0] or not re.match(r"^https?://", value, re.I):
        return None  # only a web address; never a mailto or an address with a user part
    return value


def _address(value: str | None) -> str | None:
    if not value or "@" in value or re.search(r"\+?\d[\d\s-]{8,}\d", value):
        return None  # a street address holds no email address and no phone number
    return value[:300]


def _clean_name(value: str | None, qid: str) -> str | None:
    if not value or value == qid:
        return None
    return value[:200]


def shape(rows: Iterable[dict], bbox: BBox, fetched_at: str, version: str) -> Iterator[WikidataPlace]:
    """One venue per item. Rows with a class off the allow list, no label, no point, or a point
    outside the box are dropped; so is anything not named in VARIABLES."""
    items: dict[str, dict[str, Any]] = {}
    for row in rows:
        m = _QID.match(_val(row, "item") or "")
        cls = _QID.match(_val(row, "class") or "")
        if not m or not cls or cls.group(1) not in CLASSES:
            continue
        qid = m.group(1)
        it = items.setdefault(qid, {"classes": set(), "coords": set(), "websites": set(), "addresses": set(),
                                    "closed": set(), "en": set(), "sw": set()})
        it["classes"].add(cls.group(1))
        pt = _POINT.match(_val(row, "coord") or "")
        if pt:
            it["coords"].add((float(pt.group(1)), float(pt.group(2))))
        for key, target, clean in (("website", "websites", _website), ("address", "addresses", _address)):
            v = clean(_val(row, key))
            if v:
                it[target].add(v)
        for key in ("dissolved", "closure"):
            v = _val(row, key)
            if v:
                it["closed"].add(v[:10])
        for key, lang in (("labelEn", "en"), ("labelSw", "sw")):
            v = _clean_name(_val(row, key), qid)
            if v:
                it[lang].add(v)
    for qid in sorted(items, key=lambda q: int(q[1:])):
        it = items[qid]
        name, lang = (min(it["en"]), "en") if it["en"] else (min(it["sw"]), "sw") if it["sw"] else (None, "")
        inside = sorted(p for p in it["coords"] if bbox.contains(*p))
        if name is None or not inside:
            continue
        wd_class = next(q for q in CLASSES if q in it["classes"])
        category, subcategory = CLASSES[wd_class]
        closed_on = min(it["closed"]) if it["closed"] else None
        lng, lat = inside[0]
        yield WikidataPlace(
            qid=qid, name=name, name_lang=lang, category=category, subcategory=subcategory, wd_class=wd_class,
            lng=round(lng, 7), lat=round(lat, 7),
            website=min(it["websites"]) if it["websites"] else None,
            address=min(it["addresses"]) if it["addresses"] else None,
            closed_on=closed_on, status=CLOSED if closed_on else "unverified",
            fetched_at=fetched_at, version=version,
        )


def as_venue(p: WikidataPlace) -> Venue:
    return Venue(p.qid, p.name, p.lng, p.lat, p.category, p.status, None, p.website)


# Sorting into matched, new, unsure ------------------------------------------------------------------


@dataclass
class Plan:
    """What a load will do, before it writes. Pure: tested without a database."""

    result: MatchResult
    new: list[WikidataPlace] = field(default_factory=list)
    closed_not_added: list[WikidataPlace] = field(default_factory=list)


def plan(todo: Iterable[WikidataPlace], targets: Iterable[Venue], *, all_items: Iterable[WikidataPlace] = (),
         all_places: Iterable[Venue] | None = None) -> Plan:
    """Match Wikidata items to places. A closed item never becomes a new place. A closed item that
    matches a place not marked closed goes to review (the matcher's status_conflict), never merged."""
    todo = list(todo)
    by_id = {p.qid: p for p in todo}
    all_items = list(all_items) or todo
    result = match([as_venue(p) for p in todo], list(targets), all_osm=[as_venue(p) for p in all_items],
                   all_others=all_places)
    out = Plan(result)
    for v in result.new:
        (out.closed_not_added if v.status == CLOSED else out.new).append(by_id[v.key])
    return out


# Loading -------------------------------------------------------------------------------------------
# Runs inside the caller's transaction. Every value is the `wikidata` source's, in place_field_values,
# with the reply's fetch time. The `wikidata` source fills gaps only: private.recompute_place_fields
# ranks it after every other open source (migration 20261209112100_pdwkd_wikidata_source.sql), so it
# never replaces a venue's, our checks', Overture's or OpenStreetMap's value.

SOURCE_ROW = "SELECT id, licence_class, paused, opted_out FROM public.sources WHERE key = 'wikidata'"

LINKED_SQL = """
SELECT e.external_id, e.place_id::text,
       CASE WHEN p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL
            THEN 'removed' ELSE p.listing_status END,
       p.source_ids, p.status
FROM public.place_external_ids e JOIN public.places p ON p.id = e.place_id
WHERE e.system = 'wikidata' AND e.external_id = ANY(%s)
"""

WAITING_SQL = """
SELECT DISTINCT evidence ->> 'wikidata_id' FROM public.candidates
WHERE source_id = %s AND kind = 'place' AND evidence ->> 'wikidata_id' = ANY(%s)
"""

# Match targets: every place in the box that no Wikidata item has joined yet, and every removed or
# held place (so a taken-down venue is never added again, also under a new item ID).
PLACES_SQL = f"""
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), {SOURCE_CATEGORY}, p.status, p.phone, p.website,
       b.blocked,
       (b.blocked OR NOT EXISTS (
          SELECT 1 FROM public.place_sources s WHERE s.place_id = p.id AND s.source = 'wikidata')) AS target
FROM public.places p
CROSS JOIN LATERAL (
  SELECT (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL) AS blocked
) b
WHERE p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
"""

POINT = "extensions.st_setsrid(extensions.st_makepoint(%(lng)s, %(lat)s), 4326)::extensions.geography"

INSERT_PLACE = f"""
INSERT INTO public.places (name, category, subcategory, location, address, website, status, source_ids,
                           first_seen, last_seen)
VALUES (%(name)s, %(category)s, %(subcategory)s, {POINT}, %(address)s, %(website)s, %(status)s,
        jsonb_build_object('wikidata', %(qid)s::text), now(), now())
RETURNING id
"""

UPDATE_OWN_PLACE = f"""
UPDATE public.places SET name = %(name)s, category = %(category)s, subcategory = %(subcategory)s,
  location = {POINT}, address = %(address)s, website = %(website)s, status = %(status)s, last_seen = now()
WHERE id = %(place_id)s
"""

TOUCH_PLACE = "UPDATE public.places SET last_seen = now() WHERE id = %(place_id)s"

LINK_EXTERNAL_ID = """
INSERT INTO public.place_external_ids (place_id, system, external_id) VALUES (%(place_id)s, 'wikidata', %(qid)s)
ON CONFLICT (system, external_id) DO UPDATE SET place_id = excluded.place_id, updated_at = now()
"""

DROP_FIELD_VALUES = """
DELETE FROM public.place_field_values WHERE place_id = %(place_id)s AND source_id = %(src)s RETURNING field
"""

ADD_FIELD_VALUES = f"""
INSERT INTO public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, is_current)
SELECT %(place_id)s::uuid, f.key, f.value, %(src)s::uuid, %(licence_class)s::text, %(fetched_at)s::timestamptz, false
FROM jsonb_each(%(fields)s::jsonb) f
UNION ALL
SELECT %(place_id)s::uuid, 'location', to_jsonb({POINT}), %(src)s::uuid, %(licence_class)s::text,
       %(fetched_at)s::timestamptz, false
"""

UPSERT_SOURCE = """
INSERT INTO public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
VALUES (%(place_id)s, 'wikidata', %(qid)s, %(licence)s, %(attribution)s, %(fetched_at)s::timestamptz, %(version)s,
        %(raw)s::jsonb)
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


@dataclass
class LoadReport:
    loaded: int = 0  # venues read from the reply
    matched: int = 0  # joined to an existing place this run
    new: int = 0  # added as new places
    unsure: int = 0  # sent to the review list this run (closed items that match an open place too)
    refreshed: int = 0  # joined on an earlier run; values refreshed
    waiting: int = 0  # already on the review list; left alone
    closed_not_added: int = 0  # closed in Wikidata and nowhere else: never added
    skipped_removed: int = 0  # joined to, or the certain twin of, a place we took down: not touched
    hidden_by_rule: int = 0  # no place to go out to: hidden after this load (going_out.py)
    shown_again: int = 0  # hidden before; a second source or a person brought it back
    needs_person: int = 0  # the rule on places to go out to fits, but a person has to look; not changed


def _fetched(p: WikidataPlace) -> str | None:
    return p.fetched_at if p.fetched_at != "local-file" else None


def _params(p: WikidataPlace, **extra: Any) -> dict:
    return {
        "qid": p.qid, "name": p.name, "category": p.category, "subcategory": p.subcategory, "lng": p.lng,
        "lat": p.lat, "address": p.address, "website": p.website, "status": p.status, "licence": p.licence,
        "attribution": p.attribution, "fetched_at": _fetched(p) or datetime.now(UTC).isoformat(),
        "version": p.version, "raw": json.dumps(p.raw_facts()), **extra,
    }


def _set(cur: Any, key: str, value: str) -> None:
    cur.execute("SELECT set_config(%s, %s, true)", (key, value))


def _merge_values(cur: Any, place_id: str, p: WikidataPlace, src: tuple, *, fields: dict | None = None) -> None:
    base = {"place_id": place_id, "src": src[0], "licence_class": src[1]}
    cur.execute(DROP_FIELD_VALUES, base)
    lost = sorted({r[0] for r in cur.fetchall()})
    cur.execute(ADD_FIELD_VALUES, {**base, "fields": json.dumps(p.fields() if fields is None else fields),
                                   "lng": p.lng, "lat": p.lat, "fetched_at": _params(p)["fetched_at"]})
    cur.execute("SELECT private.recompute_place_fields(%s, %s::text[], false)", (place_id, lost))


def _touch(cur: Any, place_id: str) -> None:
    _set(cur, "tonightly.recompute", "on")  # only last_seen moves; nothing is filed under Wikidata
    cur.execute(TOUCH_PLACE, {"place_id": place_id})
    _set(cur, "tonightly.recompute", "off")


def _queue(cur: Any, src: tuple, p: WikidataPlace, *, match_id: str | None, score: float, evidence: dict,
           reasons: list[str]) -> None:
    cur.execute(INSERT_CANDIDATE, {
        "fields": json.dumps({**p.fields(), "lat": p.lat, "lng": p.lng}),
        "evidence": json.dumps({"wikidata_id": p.qid, **p.provenance(), "class": p.wd_class,
                                "closed_on": p.closed_on, **evidence}),
        "src": src[0], "match_id": match_id, "score": round(score, 3),
    })
    cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0], "reasons": reasons})


def source_state(conn: Any) -> str | None:
    """None when the source may run; else why not. A missing row is an error (run the migrations)."""
    with conn.cursor() as cur:
        cur.execute(SOURCE_ROW)
        row = cur.fetchone()
    if row is None:
        raise RuntimeError("the 'wikidata' source is missing from public.sources; run the migrations")
    if row[2] or row[3]:
        return f"the 'wikidata' source is {'opted out' if row[3] else 'paused'} in public.sources"
    return None


def load_wikidata(conn: Any, places: list[WikidataPlace], bbox: BBox) -> LoadReport:
    """Match and write Wikidata venues. A stopped source writes nothing (and the database refuses too)."""
    report = LoadReport(loaded=len(places))
    by_id = {p.qid: p for p in places}
    ids = list(by_id)
    with conn.cursor() as cur:
        cur.execute(SOURCE_ROW)
        row = cur.fetchone()
        if row is None:
            raise RuntimeError("the 'wikidata' source is missing from public.sources; run the migrations")
        if row[2] or row[3]:
            raise SourceSkipped("the 'wikidata' source is paused or opted out; nothing was written")
        src = (row[0], row[1])
        cur.execute(LINKED_SQL, (ids,))
        # A staff removal deletes a place's sources but keeps its outside IDs, so a removed or held
        # place is found here by item ID and left alone.
        linked = {r[0]: (r[1], r[2], r[3], r[4]) for r in cur.fetchall()}
        cur.execute(WAITING_SQL, (src[0], ids))
        waiting = {r[0] for r in cur.fetchall()}

        # 1. Joined on an earlier run: refresh Wikidata's values.
        for qid, (place_id, listing, source_ids, shown_status) in linked.items():
            p = by_id[qid]
            if listing == "removed":
                report.skipped_removed += 1
                continue
            if set(source_ids) == {SOURCE}:
                _set(cur, "tonightly.source", SOURCE)
                cur.execute(UPDATE_OWN_PLACE, _params(p, place_id=place_id))
            else:
                _touch(cur, place_id)
                fields = p.fields()
                if p.status == CLOSED and shown_status != CLOSED:
                    # Closed in Wikidata, open elsewhere: a person decides; the status is not filed.
                    fields.pop("status", None)
                    if qid not in waiting:
                        _queue(cur, src, p, match_id=place_id, score=1.0,
                               evidence={"reason": "closed_in_wikidata"}, reasons=["closure", "new_source"])
                _merge_values(cur, place_id, p, src, fields=fields)
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id))
            report.refreshed += 1
        report.waiting = len(waiting - set(linked))

        # 2. Everything else is matched against places in the box.
        todo = [by_id[i] for i in ids if i not in linked and i not in waiting]
        cur.execute(PLACES_SQL, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat))
        rows = cur.fetchall()
        everyone = [Venue(*r[:8], blocked=r[8]) for r in rows]
        targets = [v for v, r in zip(everyone, rows, strict=True) if r[9]]
        decided = plan(todo, targets, all_items=places, all_places=everyone)
        result = decided.result

        for pair in result.matched:
            p, place_id = by_id[pair.osm.key], pair.other.key
            _touch(cur, place_id)
            cur.execute(LINK_EXTERNAL_ID, {"qid": p.qid, "place_id": place_id})
            _merge_values(cur, place_id, p, src)
            raw = {**p.raw_facts(), "match": pair.evidence()}
            cur.execute(UPSERT_SOURCE, {**_params(p, place_id=place_id), "raw": json.dumps(raw)})
        report.matched = len(result.matched)

        for pair in result.skipped:  # the certain twin of a removed or held place: pin the ID, add nothing
            cur.execute(LINK_EXTERNAL_ID, {"qid": pair.osm.key, "place_id": pair.other.key})
        report.skipped_removed += len(result.skipped)

        _set(cur, "tonightly.source", SOURCE)
        for p in decided.new:
            cur.execute(INSERT_PLACE, _params(p))
            place_id = cur.fetchone()[0]
            cur.execute(UPSERT_SOURCE, _params(p, place_id=place_id))
        report.new = len(decided.new)
        report.closed_not_added = len(decided.closed_not_added)

        for pair in result.unsure:
            p = by_id[pair.osm.key]
            blocked = pair.other is not None and pair.other.blocked
            reasons = ["mid_confidence", "new_source"] + (["closure"] if pair.reason == "status_conflict" else [])
            _queue(cur, src, p, match_id=pair.other.key if pair.other and not blocked else None,
                   score=pair.name_score, reasons=reasons, evidence={
                       "match": pair.evidence(),
                       "possible_place": None if pair.other is None else {
                           "id": pair.other.key, "name": pair.other.name, "removed_or_held": blocked}})
        report.unsure = len(result.unsure)
        _set(cur, "tonightly.source", "")
    after_load(conn, "wikidata", bbox, report)
    return report
