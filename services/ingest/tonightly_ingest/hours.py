"""Opening hours for places that have none, read from the map data we already hold.

A place can sit in the database with no hours while its OpenStreetMap record (place_sources,
source "osm") still carries an opening_hours tag in raw_facts. This step reads that tag, parses it
with the reader the OSM loader uses (osm.parse_hours) and, when it parses, files the hours as the
"osm" source's value for the place (place_field_values) and lets the winners be picked
(private.recompute_place_fields), the same path the OSM loader takes for a place with other
sources. So the hours carry the OSM source and its credit, "© OpenStreetMap contributors
(ODbL 1.0)", and a purge or takedown of OSM reaches them. The database then works out the place's
day parts from the new hours.

Rules:
  * Never overwrite: only places whose hours are empty are read, and each is locked for the run.
  * Never guess: text the reader cannot parse stays as it is in raw_facts, and nothing is written.
  * A paused or opted-out "osm" source is skipped: nothing is read and nothing is written.
  * A removed place, or one under an open takedown, is left alone.
  * A second run changes nothing: a filled place has hours and is not read again.

No network call: every value comes from rows already in the database. The choosing, parsing and
shaping are plain functions (tested without a database); fill_hours is the database part.
"""

from __future__ import annotations

import json
from collections.abc import Iterable
from dataclasses import dataclass

from .areas import BBox
from .osm import parse_hours

# Pure part --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class SourceRow:
    """One OSM record of a place that has no hours."""

    place_id: str
    osm_id: str  # "node/123": place_sources.source_id
    raw_facts: dict | None


@dataclass(frozen=True)
class Fill:
    """Hours to write for one place, and the OSM record they were read from."""

    place_id: str
    osm_id: str
    text: str  # the opening_hours tag as mapped
    hours: dict[str, list[str]]  # {"0": ["09:00-17:00"]}, 0 = Monday


@dataclass
class HoursReport:
    places: int = 0  # places with no hours that have a map record
    filled: int = 0  # hours read from the map record and written (dry run: that would be written)
    no_text: int = 0  # the map record has no opening hours
    unparsed: int = 0  # opening hours we cannot read; left as they are
    source_off: bool = False  # the "osm" source is paused or opted out: the run was skipped

    def counts(self) -> dict[str, int]:
        return {"places": self.places, "filled": self.filled, "no_text": self.no_text, "unparsed": self.unparsed}


def opening_hours_text(raw_facts: dict | None) -> str | None:
    """The opening_hours tag of an OSM record as the loader stored it (raw_facts.tags), or None."""
    if not isinstance(raw_facts, dict):
        return None
    for holder in (raw_facts.get("tags"), raw_facts):
        if isinstance(holder, dict):
            text = holder.get("opening_hours")
            if isinstance(text, str) and text.strip():
                return text.strip()
    return None


def choose(rows: Iterable[SourceRow]) -> tuple[list[Fill], HoursReport]:
    """One fill per place whose map record has hours we can read, and the counts.

    A place joined to several OSM records takes the first one, by OSM ID, that parses, so a rerun
    picks the same record.
    """
    by_place: dict[str, list[SourceRow]] = {}
    for row in rows:
        by_place.setdefault(row.place_id, []).append(row)

    report = HoursReport(places=len(by_place))
    fills: list[Fill] = []
    for place_id in sorted(by_place):
        had_text = False
        for row in sorted(by_place[place_id], key=lambda r: r.osm_id):
            text = opening_hours_text(row.raw_facts)
            if text is None:
                continue
            had_text = True
            hours = parse_hours(text)
            if hours:
                fills.append(Fill(place_id, row.osm_id, text, hours))
                break
        else:
            if had_text:
                report.unparsed += 1
            else:
                report.no_text += 1
    report.filled = len(fills)
    return fills, report


def field_value(hours: dict[str, list[str]]) -> str:
    """The hours as the JSON stored in place_field_values and places.hours (weekdays in order)."""
    return json.dumps({day: list(hours[day]) for day in sorted(hours)})


# Database part ------------------------------------------------------------------------------------
# Runs inside the caller's transaction, like osm.load_osm.

SOURCE_SQL = "SELECT id::text, licence_class, paused OR opted_out FROM public.sources WHERE key = 'osm'"

CANDIDATES_SQL = """
SELECT p.id::text, s.source_id, s.raw_facts
FROM public.places p
JOIN public.place_sources s ON s.place_id = p.id AND s.source = 'osm'
WHERE p.hours IS NULL
  AND p.listing_status <> 'removed'
  AND private.admin_takedown_hold('places', p.id) IS NULL
"""
IN_BOX = (
    "  AND p.location OPERATOR(extensions.&&) "
    "extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography\n"
)
ORDER = "ORDER BY p.id, s.source_id\n"
LOCK = "FOR UPDATE OF p\n"  # hours cannot appear on a place between the read and the write

DROP_OLD_VALUE = """
DELETE FROM public.place_field_values
WHERE place_id = %(place_id)s::uuid AND source_id = %(src)s::uuid AND field = 'hours'
"""

# The value is dated as the map record it was read from, not as today.
ADD_VALUE = """
INSERT INTO public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, is_current)
SELECT s.place_id, 'hours', %(hours)s::jsonb, %(src)s::uuid, %(licence_class)s::text, s.fetched_at, false
FROM public.place_sources s
WHERE s.source = 'osm' AND s.source_id = %(osm_id)s AND s.place_id = %(place_id)s::uuid
"""

RECOMPUTE = "SELECT private.recompute_place_fields(%s::uuid, '{}'::text[], false)"


def fill_hours(conn, bbox: BBox | None = None, dry_run: bool = False) -> HoursReport:
    """Read map opening hours for places with none and write the ones that parse.

    With dry_run the counts are worked out and nothing is written or locked.
    """
    with conn.cursor() as cur:
        cur.execute(SOURCE_SQL)
        src = cur.fetchone()
        if src is None:
            raise RuntimeError("the 'osm' source is missing from public.sources; run the migrations")
        if src[2]:
            return HoursReport(source_off=True)

        sql, params = CANDIDATES_SQL, ()
        if bbox is not None:
            sql, params = sql + IN_BOX, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat)
        sql += ORDER
        if not dry_run:
            sql += LOCK
        cur.execute(sql, params)
        fills, report = choose(SourceRow(*row) for row in cur.fetchall())
        if dry_run:
            return report

        report.filled = 0
        for fill in fills:
            values = {
                "place_id": fill.place_id, "osm_id": fill.osm_id, "src": src[0], "licence_class": src[1],
                "hours": field_value(fill.hours),
            }
            cur.execute(DROP_OLD_VALUE, values)
            cur.execute(ADD_VALUE, values)
            if cur.rowcount != 1:
                continue  # the map record went away, or the place is one we may not write to
            cur.execute(RECOMPUTE, (fill.place_id,))
            report.filled += 1
    return report
