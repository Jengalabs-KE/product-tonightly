"""Things to do from open map data (docs/product/20, row pex21).

Reads an OpenStreetMap extract with the place loader's own tags plus a few of its own
(DOWNLOAD_TAGS, so the one file can feed `cli osm --input` too), maps
each tag to a kind (categories.ACTIVITY_TAGS), joins it to a place where one exists,
and writes public.activities.

Credit: every value is filed under the "osm" source (activity_field_values, licence class "open"),
and activity_sources links the row to its OpenStreetMap page. The credit to show is
osm.ATTRIBUTION; a purge or takedown of OSM reaches exactly what came from it.

Rules:
  * One map record, one thing to do. Its ID is worked out from the record's page link, so it is the
    same on every run, and still found after a takedown has deleted the record's links.
  * A second run on the same extract writes nothing.
  * Never bring back what was taken down: a removed or held thing to do, or venue, is left alone,
    also when the map record has since been redrawn under a new ID.
  * Names and tags only: no description, photo or review is copied.
  * A tag alone is not enough: school grounds, video halls, lecture rooms, farm plots and records
    whose name does not say what they are, are left out (not_for_the_public).
  * Day parts: from the record's opening hours, else its place's hours (the database works them out,
    with its type rules). Never from the type of venue: with no hours the row stays hidden until a
    person or a source fills them.
  * A title goes live only with a strong signal (clear_title): it says what the thing is, or the
    record has a Wikidata or Wikipedia entry. Anything else is kept hidden for a person to look at.
  * A paused or opted-out "osm" source stops the run.
  * A place merged into another is followed to the record people see.

Run it after the place loader (cli osm), so most records already know their place.
"""

from __future__ import annotations

import json
import re
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime

from . import match, osm, switch
from .areas import BBox
from .categories import ACTIVITY_ONLY_TYPES, ACTIVITY_SPORT_BASES, ACTIVITY_SPORT_TAGS, ACTIVITY_TAGS

TITLE_MAX = 120  # public.activities.title
SAME_VENUE_M = 150  # two records of one name and kind this close are one venue drawn twice
PRIVATE_ACCESS = ("private", "no")
CLOSED = "closed_permanently"
DOWNLOAD_TAGS = {key: {**values, **ACTIVITY_ONLY_TYPES.get(key, {})} for key, values in osm.TAGS.items()}

# What the Nairobi map files under an activity tag but is not one. Each rule only leaves records out.
SCHOOL_AMENITIES = ("school", "kindergarten", "college", "university", "childcare")
SCHOOL_NAME = re.compile(r"\b(school|academy|primary|secondary|kindergarten|ecde|lecture|"
                         r"(education(al)?|learning) cent(re|er))s?\b", re.IGNORECASE)
# Shacks that show television or videos, and rooms that are not a theatre anyone can go to.
NOT_A_SCREEN = re.compile(r"v[ie]d[ie]o|dstv|\bshow\b|stadium|photo|\bstudio\b|auditorium|\bhall\b", re.IGNORECASE)
# Parks, gardens and markets are often a plot, a stall or a person's name: the name must say what it
# is, unless the record has a Wikidata or Wikipedia entry.
SAYS_WHAT_IT_IS = {
    "leisure=park": re.compile(r"park\b|gardens?\b|forest|arboretum|grounds?\b|trail|picnic", re.IGNORECASE),
    "leisure=garden": re.compile(r"park\b|gardens?\b|arboretum|botanic", re.IGNORECASE),
    "amenity=marketplace": re.compile(r"market|\bsoko\b|bazaar", re.IGNORECASE),
}
NOT_A_PARK = re.compile(r"car ?park|parking|bus ?park|proposed|planned|hot zone", re.IGNORECASE)
FARM_NAME = re.compile(r"vegetable|shamba|sukuma|farm|['\u2019]s\b", re.IGNORECASE)  # also "Someone's garden"

# Which titles may go live. The map holds people's names and nicknames, shops, churches and offices
# under activity tags, so the rule is a list of what a good title says, not of what a bad one says.
NOT_A_THING_TO_DO = re.compile(
    r"\b(church|chapel|mosque|ministry|ministries|super ?market|mini ?mart|department|office|self[ -]?help|"
    r"group|association|sacco|barber\w*|salon|beauty|nails?|kinyozi|hardware|shop|wholesalers?|car ?wash|"
    r"clinic|hospital)\b", re.IGNORECASE)
POSSESSIVE = re.compile(r"\w['\u2019]s\b")
SAYS_THE_KIND = {kind: re.compile(rf"\b({words})\b", re.IGNORECASE) for kind, words in {
    "outdoors": r"park|gardens?|forest|arboretum|trail|picnic|nature|botanic(al)?|waterfalls?",
    "wildlife": r"zoo|orphanage|sanctuary|wildlife|aquarium|animal|giraffe|snake|reptile|elephant|national park",
    "sights_and_culture": r"museums?|galler(y|ies)|arts?|cultur(e|al) cent(re|er)|monument|memorial|heritage",
    "active_and_sport": r"gym(nasium)?|fitness|sports?|swimming|pool|golf|climbing|kart(ing)?|riding|equestrian|"
                        r"squash|tennis|skating|ice rink|dojo",
    "games_and_fun": r"arcade|bowling|lanes|billiards|pool|gaming|games|karaoke|paintball|laser|escape|golf|dance",
    "classes_and_making": r"danc(e|ing)|cook(ing|ery)|culinary|class(es)?|studio",
    "wellness": r"spa|sauna|yoga|massage|wellness",
    "family_and_kids": r"play(ground| ground| park| area| cent(re|er))?|water ?park|trampoline|theme ?park|"
                       r"fun ?park|kids?",
    "shows_and_screens": r"cinemas?|theat(re|er)s?|imax|movies|playhouse|picture house|performing arts|music",
    "views_and_sundowners": r"views?|view ?point|lookout|observation|sunset",
}.items()}

# Pure part ----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class TagHit:
    tag: str  # "leisure=park", or "sport=yoga" where the sport tag says more
    kind: str
    category: str  # the place category and subcategory of the tag, for the database's type rules
    subcategory: str
    closed: bool


@dataclass(frozen=True)
class Activity:
    place: osm.OsmPlace
    hit: TagHit

    @property
    def id(self) -> str:
        return activity_id(self.place.osm_id)

    @property
    def title(self) -> str:
        return self.place.name[:TITLE_MAX].strip()


def activity_id(osm_id: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"https://www.openstreetmap.org/{osm_id}"))


def _hit(key: str, value: str, tags: dict[str, str], closed: bool) -> TagHit:
    tag = f"{key}={value}"
    kind = ACTIVITY_TAGS[tag]
    category, subcategory = DOWNLOAD_TAGS[key][value]
    if tag in ACTIVITY_SPORT_BASES:
        for sport in (tags.get("sport") or "").split(";"):
            refined = f"sport={sport.strip()}"
            if refined in ACTIVITY_SPORT_TAGS:
                tag = refined
                kind = ACTIVITY_SPORT_TAGS[refined]
                break
    return TagHit(tag, kind, category, subcategory, closed)


def classify(tags: dict[str, str]) -> TagHit | None:
    """The thing to do a record's tags describe, or None. A live tag wins over a lifecycle one."""
    for key in osm.KEYS:
        value = tags.get(key)
        if f"{key}={value}" in ACTIVITY_TAGS:
            return _hit(key, value, tags, False)
    for key in osm.KEYS:
        for prefix in osm.CLOSED_PREFIXES:
            value = tags.get(f"{prefix}:{key}")
            if f"{key}={value}" in ACTIVITY_TAGS:
                return _hit(key, value, tags, True)
    return None


def not_for_the_public(tags: dict[str, str], name: str, hit: TagHit) -> bool:
    """True where the record carries an activity tag but is not something to go and do."""
    if tags.get("amenity") in SCHOOL_AMENITIES or any(k.startswith("education:") for k in tags):
        return True
    if hit.kind not in ("classes_and_making", "wellness") and SCHOOL_NAME.search(name):
        return True
    if hit.kind == "shows_and_screens":
        return tags.get("shop") == "video" or bool(NOT_A_SCREEN.search(name))
    needed = SAYS_WHAT_IT_IS.get(hit.tag)
    if needed is None:
        return False
    if NOT_A_PARK.search(name):
        return True
    if hit.tag == "leisure=garden" and (
        tags.get("watsan:urban_agriculture") == "yes" or tags.get("garden:type") in ("residential", "community")
        or FARM_NAME.search(name)
    ):
        return True
    return not (needed.search(name) or "wikidata" in tags or "wikipedia" in tags)


def clear_title(tags: dict[str, str], name: str, hit: TagHit) -> bool:
    """True where there is a strong enough signal to show the record without a person looking."""
    if NOT_A_THING_TO_DO.search(name):
        return False
    if "wikidata" in tags or "wikipedia" in tags:
        return True
    # A market's name cannot tell a public market from one trader's stall.
    if hit.tag == "amenity=marketplace" or POSSESSIVE.search(name):
        return False
    return bool(SAYS_THE_KIND[hit.kind].search(name))


def select(places: Iterable[osm.OsmPlace]) -> list[Activity]:
    """The records that are things to do: a mapped activity tag, a usable name, open to the public."""
    found = []
    for p in places:
        tags = p.raw_facts.get("tags") or {}
        hit = classify(tags)
        if hit is None or tags.get("access") in PRIVATE_ACCESS or len(p.name[:TITLE_MAX].strip()) < 2:
            continue
        if not_for_the_public(tags, p.name, hit):
            continue
        found.append(Activity(p, hit))
    return found


def drop_twins(activities: list[Activity], known: set[str]) -> tuple[list[Activity], int]:
    """One venue is often drawn twice (a point and an outline). Records with the same name and kind
    close together count once: one already in the database first, else one with opening hours, else
    the lowest map ID.
    Records already in the database are always kept."""
    kept: dict[tuple[str, str, bool], list[match.Venue]] = {}
    out: list[Activity] = []
    dropped = 0
    for a in sorted(activities, key=lambda a: (a.id not in known, not a.place.hours, a.place.osm_id)):
        venue = osm.as_venue(a.place)
        # A closed record is never the twin of an open one: a venue may have reopened.
        near = kept.setdefault((match.normalise(a.title), a.hit.kind, a.hit.closed), [])
        if a.id not in known and any(match.distance_m(venue, v) <= SAME_VENUE_M for v in near):
            dropped += 1
            continue
        near.append(venue)
        out.append(a)
    return out, dropped


def checked_at(version: str) -> str | None:
    """The extract's own timestamp: the day the facts were true. None if the file gives none."""
    try:
        datetime.fromisoformat(version.replace("Z", "+00:00"))
    except ValueError:
        return None
    return version


# Database part ------------------------------------------------------------------------------------
# Runs inside the caller's transaction, like osm.load_osm.


@dataclass
class ActivityReport:
    read: int = 0  # records with an activity tag
    created: int = 0
    updated: int = 0  # values changed on an earlier run's row
    unchanged: int = 0
    with_place: int = 0  # created, updated or unchanged rows joined to a place
    closed: int = 0  # mapped as closed, or at a closed place: not added; a live row is hidden
    held: int = 0  # removed, hidden or under a takedown: left alone
    twins: int = 0  # the same venue drawn twice
    no_area: int = 0  # outside every area of a city: not added
    # Of the created rows, those kept hidden. A row is counted under the first reason that fits.
    hidden_title: int = 0  # the title is not a strong enough signal: for a person to look at
    hidden_no_day_parts: int = 0  # no hours to work day parts from


@dataclass(frozen=True)
class PlaceInfo:
    id: str
    listing_status: str
    status: str
    held: bool
    hours: dict | None
    city_id: str | None
    area_id: str | None


RELIABILITY_SQL = "SELECT reliability FROM public.sources WHERE id = %s"

# The place loader's links, each followed up through merges: (map ID, a place on the chain, whether
# that place is the one people see, whether it is removed or under a takedown).
LINKS_SQL = """
WITH RECURSIVE up (external_id, place_id) AS (
  SELECT external_id, place_id FROM public.place_external_ids
  WHERE system = 'osm' AND external_id = ANY(%s)
  UNION
  SELECT u.external_id, m.kept_id FROM up u
  JOIN public.merges m ON m.kind = 'place' AND m.merged_id = u.place_id AND m.undone_at IS NULL
)
SELECT u.external_id, u.place_id::text,
       NOT EXISTS (SELECT 1 FROM public.merges m
                    WHERE m.kind = 'place' AND m.merged_id = u.place_id AND m.undone_at IS NULL),
       p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL
FROM up u JOIN public.places p ON p.id = u.place_id
"""

PLACES_SQL = """
SELECT id::text, listing_status, status,
       listing_status = 'removed' OR private.admin_takedown_hold('places', id) IS NOT NULL,
       hours, city_id::text, area_id::text
FROM public.places WHERE id = ANY(%s::uuid[])
"""

EXISTING_SQL = """
SELECT id::text, listing_status,
       listing_status = 'removed' OR coalesce(review_reason IN ('takedown', 'domain_removed'), false)
         OR private.admin_takedown_hold('activities', id) IS NOT NULL
FROM public.activities WHERE id = ANY(%s::uuid[])
"""

# Things to do that were taken down keep their title and area: a redrawn map record must not bring
# one back under a new ID.
TAKEN_DOWN_SQL = """
SELECT title, area_id::text FROM public.activities
WHERE listing_status = 'removed' OR review_reason IN ('takedown', 'domain_removed')
   OR private.admin_takedown_hold('activities', id) IS NOT NULL
"""

WHERE_SQL = f"""
SELECT c.id::text, c.slug,
       (SELECT a.id::text FROM public.areas a
         WHERE a.city_id = c.id AND a.polygon IS NOT NULL AND extensions.st_covers(a.polygon, {osm.POINT})
         ORDER BY a.priority LIMIT 1)
FROM public.cities c
WHERE extensions.st_covers(c.bbox, {osm.POINT})
ORDER BY c.slug LIMIT 1
"""

DAY_PARTS_SQL = "SELECT day_parts FROM private.day_parts_from_hours(%s::jsonb, %s, %s, %s)"

INSERT_ACTIVITY = f"""
INSERT INTO public.activities (id, city_id, area_id, title, kind, place_id, point, day_parts, open_rule,
                               listing_status, confidence, last_checked)
VALUES (%(id)s, %(city_id)s, %(area_id)s, %(title)s, %(kind)s, %(place_id)s, {osm.POINT},
        %(day_parts)s::text[], %(open_rule)s, %(listing_status)s, %(confidence)s,
        coalesce(%(checked)s::timestamptz, now()))
"""

LINK_SOURCE = """
INSERT INTO public.activity_sources AS l (activity_id, source_id, url, first_seen, last_checked, confidence)
VALUES (%(id)s, %(src)s, %(url)s, coalesce(%(checked)s::timestamptz, now()),
        coalesce(%(checked)s::timestamptz, now()), %(confidence)s)
ON CONFLICT (activity_id, source_id, (coalesce(url, ''))) DO UPDATE SET last_checked = excluded.last_checked
WHERE %(checked)s::timestamptz > l.last_checked
"""

BUMP_CHECKED = """
UPDATE public.activities SET last_checked = %(checked)s::timestamptz
WHERE id = %(id)s AND (last_checked IS NULL OR last_checked < %(checked)s::timestamptz)
"""

OSM_VALUES = "SELECT field, value FROM public.activity_field_values WHERE activity_id = %s AND source_id = %s"
DROP_VALUES = "DELETE FROM public.activity_field_values WHERE activity_id = %s AND source_id = %s"
ADD_VALUES = """
INSERT INTO public.activity_field_values (activity_id, field, value, source_id, licence_class, fetched_at)
SELECT %(id)s::uuid, f.key, f.value, %(src)s::uuid, %(licence_class)s, coalesce(%(checked)s::timestamptz, now())
FROM jsonb_each(%(fields)s::jsonb) f
"""
RECOMPUTE = "SELECT private.activity_recompute_fields(%s::uuid, %s::text[], false)"

# Held rows carry no review_reason: the database's list has no value for them.
HIDE_LIVE = """
UPDATE public.activities SET listing_status = 'hidden'
WHERE id = %(id)s AND listing_status = 'live' AND (%(unclear)s OR day_parts = '{}')
"""

SHOW_FILLED = """
UPDATE public.activities SET listing_status = 'live'
WHERE id = %(id)s AND listing_status = 'hidden' AND review_reason IS NULL AND day_parts <> '{}'
"""

HIDE_CLOSED = """
UPDATE public.activities SET listing_status = 'hidden', review_reason = 'not_found'
WHERE id = %s AND listing_status = 'live'
"""


def _places_for(cur, conn, activities: list[Activity], every_place: list[osm.OsmPlace], bbox: BBox):
    """({map ID: its place}, {map IDs that touch a taken-down venue}).

    The place loader's own link comes first. A record it has not linked is matched with the same
    matcher; only a certain match counts, and an unsure one is left with no place."""
    cur.execute(LINKS_SQL, ([a.place.osm_id for a in activities],))
    found: dict[str, str] = {}
    blocked: set[str] = set()
    for osm_id, place_id, seen, taken_down in cur.fetchall():
        if seen:
            found[osm_id] = place_id
        if taken_down:
            blocked.add(osm_id)

    unlinked = [a for a in activities if a.place.osm_id not in found and a.place.osm_id not in blocked]
    if unlinked:
        _, everyone = osm.place_venues(conn, bbox)
        result = match.match(
            [osm.as_venue(a.place) for a in unlinked], everyone,
            all_osm=[osm.as_venue(p) for p in every_place], all_others=everyone,
        )
        found.update({pair.osm.key: pair.other.key for pair in result.matched})
        blocked.update(pair.osm.key for pair in result.skipped)
        blocked.update(pair.osm.key for pair in result.unsure if pair.other is not None and pair.other.blocked)

    cur.execute(PLACES_SQL, (list(set(found.values())),))
    info = {row[0]: PlaceInfo(*row) for row in cur.fetchall()}
    return {osm_id: info[place_id] for osm_id, place_id in found.items()}, blocked


def _day_parts(cur, a: Activity, place: PlaceInfo | None, city: str) -> list[str]:
    hours = a.place.hours or (place.hours if place else None)
    if not hours:
        return []
    cur.execute(DAY_PARTS_SQL, (json.dumps(hours), a.hit.category, a.hit.subcategory, city))
    return list(cur.fetchone()[0])


def load_activities(conn, places: list[osm.OsmPlace], bbox: BBox, version: str) -> ActivityReport:
    """Write the things to do among the shaped map records. Returns the counts."""
    activities = select(places)
    report = ActivityReport(read=len(activities))
    checked = checked_at(version)
    with conn.cursor() as cur:
        # The kill switch, read again inside the writing transaction, with a shared lock.
        src_id, licence_class = switch.require_running(conn, "osm")
        cur.execute(RELIABILITY_SQL, (src_id,))
        reliability = cur.fetchone()[0]

        cur.execute(EXISTING_SQL, ([a.id for a in activities],))
        existing = {row[0]: (row[1], row[2]) for row in cur.fetchall()}
        cur.execute(TAKEN_DOWN_SQL)
        taken_down = {(match.normalise(title), area) for title, area in cur.fetchall()}

        activities, report.twins = drop_twins(activities, set(existing))
        place_of, blocked = _places_for(cur, conn, activities, places, bbox)

        for a in activities:
            p = a.place
            listing, left_alone = existing.get(a.id, (None, False))
            place = place_of.get(p.osm_id)
            if left_alone or p.osm_id in blocked or (place and (place.held or place.listing_status == "hidden")):
                report.held += 1
                continue
            if a.hit.closed or (place and place.status == CLOSED):
                cur.execute(HIDE_CLOSED, (a.id,))
                report.closed += 1
                continue
            if place and place.listing_status != "live":
                place = None  # not published yet: the thing to do stands on its own

            cur.execute(WHERE_SQL, {"lng": p.lng, "lat": p.lat})
            where = cur.fetchone()
            city_id, city, area_id = where if where else (None, None, None)
            if place and place.city_id and place.area_id:
                city_id, area_id = place.city_id, place.area_id
            if city_id is None or area_id is None:
                report.no_area += 1
                continue
            if listing is None and (match.normalise(a.title), area_id) in taken_down:
                report.held += 1
                continue

            day_parts = _day_parts(cur, a, place, city)
            clear = clear_title(p.raw_facts.get("tags") or {}, p.name, a.hit)
            fields = {
                "title": a.title,
                "kind": a.hit.kind,
                "area_id": area_id,
                "point": {"type": "Point", "coordinates": [p.lng, p.lat]},
                "day_parts": day_parts,
            }
            if place:
                fields["place_id"] = place.id
                if place.hours:
                    fields["open_rule"] = "place_hours"
                report.with_place += 1

            row = {
                "id": a.id, "src": src_id, "licence_class": licence_class, "confidence": reliability,
                "checked": checked, "url": p.raw_facts["url"], "fields": json.dumps(fields),
            }
            if listing is None:
                cur.execute(INSERT_ACTIVITY, {
                    **row, "city_id": city_id, "area_id": area_id, "title": a.title, "kind": a.hit.kind,
                    "place_id": fields.get("place_id"), "lng": p.lng, "lat": p.lat, "day_parts": day_parts,
                    "open_rule": fields.get("open_rule"),
                    "listing_status": "live" if clear and day_parts else "hidden",
                })
                cur.execute(LINK_SOURCE, row)
                cur.execute(ADD_VALUES, row)
                report.created += 1
                if not clear:
                    report.hidden_title += 1
                elif not day_parts:
                    report.hidden_no_day_parts += 1
                continue

            cur.execute(LINK_SOURCE, row)
            cur.execute(OSM_VALUES, (a.id, src_id))
            current = dict(cur.fetchall())
            if current == fields:
                report.unchanged += 1
            else:
                cur.execute(DROP_VALUES, (a.id, src_id))
                cur.execute(ADD_VALUES, row)
                cur.execute(RECOMPUTE, (a.id, sorted(set(current) - set(fields))))
                report.updated += 1
                # Hide a row renamed to an unclear title or left with no day parts. Show one that was
                # waiting for hours only. A row a person published under its title is not re-judged.
                unclear = current.get("title") != a.title and not clear
                cur.execute(HIDE_LIVE, {"id": a.id, "unclear": unclear})
                if clear and day_parts and current.get("day_parts") == []:
                    cur.execute(SHOW_FILLED, {"id": a.id})
            if checked:
                cur.execute(BUMP_CHECKED, row)
    return report
