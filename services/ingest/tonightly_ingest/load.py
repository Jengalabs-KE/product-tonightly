"""Load shaped Overture rows into Postgres (places + place_sources), keeping history columns.

Rules, in the order the loader applies them inside the caller's transaction:

1. The source switch: `public.sources` row `overture` is read with a shared lock. Paused or opted out
   raises SourceStopped before anything is written (a pause flipped after the download still stops it).
2. Writes name their source (`tonightly.source = overture`), so the field-provenance trigger files every
   column this load changes under Overture and puts back the winning values: a venue's own answer or our
   checks still win on a place with other sources (private.recompute_place_fields).
3. Takedowns: a place that is removed, or under an open or decided takedown
   (private.admin_takedown_hold), is never updated, re-linked or re-published. Rows for it are dropped
   before the upsert, found by the place's Overture ID or by an Overture ID pinned on it earlier
   (place_external_ids).
4. New twins: an Overture ID we have never seen is matched (match.py, the OSM step's rules) against the
   removed and held places in the box. A certain twin is not added; its new ID is pinned on the removed
   place so later runs skip it by ID. An unsure one is not added either; it goes to a person's review
   list once, and its ID stays out of every later release, whatever its name or pin says by then.
5. Provenance: place_sources keeps source tag, source ID, licence, credit line, release and fetch time.
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field

import psycopg

from .categories import is_kept_out
from .going_out import after_load, box_of
from .match import Venue, match
from .overture import PlaceRow
from .switch import require_running

STAGE_COLUMNS = (
    "overture_id", "name", "category", "subcategory", "lng", "lat", "address", "locality",
    "country", "phone", "website", "confidence", "status", "licence", "attribution",
    "release", "raw_facts",
)

CREATE_STAGE = """
CREATE TEMP TABLE stage_overture (
  overture_id text primary key, name text, category text, subcategory text,
  lng double precision, lat double precision, address text, locality text, country text,
  phone text, website text, confidence real, status text, licence text, attribution text,
  release text, raw_facts jsonb
) ON COMMIT DROP
"""

# Staged rows that point at a removed or held place, by its Overture ID or an Overture ID pinned on it.
DROP_BLOCKED = """
WITH hit AS (
  SELECT s.overture_id, p.id FROM stage_overture s JOIN public.places p ON p.source_ids ->> 'overture' = s.overture_id
  UNION
  SELECT s.overture_id, e.place_id FROM stage_overture s
    JOIN public.place_external_ids e ON e.system = 'overture' AND e.external_id = s.overture_id
)
DELETE FROM stage_overture s USING hit h JOIN public.places p ON p.id = h.id
WHERE s.overture_id = h.overture_id
  AND (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL)
RETURNING s.overture_id
"""

# Staged rows with no place yet: neither a place's Overture ID nor a pinned one.
UNSEEN = """
SELECT s.overture_id, s.name, s.lng, s.lat, s.category, s.status, s.phone, s.website FROM stage_overture s
WHERE NOT EXISTS (SELECT 1 FROM public.places p WHERE p.source_ids ->> 'overture' = s.overture_id)
  AND NOT EXISTS (SELECT 1 FROM public.place_external_ids e
                   WHERE e.system = 'overture' AND e.external_id = s.overture_id)
"""

# Removed and held places near the unseen rows. Prefilter on the takedown targets, then the database's
# own rule (admin_takedown_hold) decides.
BLOCKED_NEAR = """
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), p.category, p.status, p.phone, p.website
FROM public.places p
WHERE p.location OPERATOR(extensions.&&)
      extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
  AND (p.listing_status = 'removed'
       OR (p.id IN (SELECT (t ->> 'id')::uuid FROM public.takedown_requests r
                      CROSS JOIN jsonb_array_elements(r.targets) t WHERE t ->> 'table' = 'places')
           AND private.admin_takedown_hold('places', p.id) IS NOT NULL))
"""

PIN_ID = """
INSERT INTO public.place_external_ids (place_id, system, external_id) VALUES (%(place_id)s, 'overture', %(id)s)
ON CONFLICT (system, external_id) DO UPDATE SET place_id = excluded.place_id, updated_at = now()
"""

WAITING = """
SELECT DISTINCT evidence ->> 'overture_id' FROM public.candidates
WHERE source_id = %s AND kind = 'place' AND evidence ->> 'overture_id' = ANY(%s)
"""

INSERT_CANDIDATE = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision)
VALUES ('place', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s, NULL, %(score)s, 'queued')
RETURNING id
"""

INSERT_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, ARRAY['mid_confidence', 'new_source'], now() + interval '7 days')
"""

# New places get first_seen = now(); places seen again keep first_seen and move last_seen. A removed
# place's row never reaches here (DROP_BLOCKED), and the database keeps a removed row's fields anyway.
UPSERT_PLACES = """
INSERT INTO public.places AS p (
  name, category, subcategory, location, address, locality, country, phone, website,
  source_ids, confidence, status, first_seen, last_seen
)
SELECT name, category, subcategory,
       extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
       address, locality, country, phone, website,
       jsonb_build_object('overture', overture_id), confidence, status, now(), now()
FROM stage_overture
ON CONFLICT ((source_ids ->> 'overture')) WHERE source_ids ? 'overture'
DO UPDATE SET
  name = excluded.name, category = excluded.category, subcategory = excluded.subcategory,
  location = excluded.location, address = excluded.address, locality = excluded.locality,
  country = excluded.country, phone = excluded.phone, website = excluded.website,
  confidence = excluded.confidence, status = excluded.status, last_seen = now()
WHERE p.listing_status <> 'removed'
"""

UPSERT_SOURCES = """
INSERT INTO public.place_sources AS ps (
  place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts
)
SELECT p.id, 'overture', s.overture_id, s.licence, s.attribution, coalesce(%(fetched_at)s::timestamptz, now()),
       s.release, s.raw_facts
FROM stage_overture s
JOIN public.places p ON p.source_ids ->> 'overture' = s.overture_id
ON CONFLICT (source, source_id) DO UPDATE SET
  place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
  fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts
"""


@dataclass
class OvertureReport:
    upserted: int = 0  # rows written (new or refreshed)
    skipped_removed: int = 0  # rows for a removed or held place: not touched
    twins_pinned: int = 0  # new IDs that are certainly a removed or held place: not added, ID pinned
    held_for_review: int = 0  # new IDs that may be a removed or held place: not added, sent to a person
    waiting: int = 0  # IDs sent to a person on an earlier run: still not added
    hidden_by_rule: int = 0  # no place to go out to: hidden after this load (going_out.py)
    shown_again: int = 0  # hidden before; a second source or a person brought it back
    needs_person: int = 0  # the rule on places to go out to fits, but a person has to look; not changed
    categories: Counter = field(default_factory=Counter)

    def note(self) -> str:
        parts = [f"{self.upserted:,} places upserted"]
        for key in ("skipped_removed", "twins_pinned", "held_for_review", "waiting", "hidden_by_rule", "shown_again",
                    "needs_person"):
            if getattr(self, key):
                parts.append(f"{key.replace('_', ' ')} {getattr(self, key):,}")
        return ", ".join(parts)


def _stage_values(row: PlaceRow, release: str) -> tuple:
    return (
        row.overture_id, row.name, row.category, row.subcategory, row.lng, row.lat, row.address,
        row.locality, row.country, row.phone, row.website, row.confidence, row.status,
        row.licence, row.attribution, release, json.dumps(row.raw_facts),
    )


def _hold_back_twins(cur, src_id, rows_by_id: dict[str, PlaceRow], release: str, report: OvertureReport) -> None:
    cur.execute(UNSEEN)
    unseen = [Venue(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7]) for r in cur.fetchall()]
    if not unseen:
        return
    # An ID already on the review list stays out until a person acts, even if a new release has
    # renamed it or moved its pin away from the taken-down place (as osm.load_osm does).
    cur.execute(WAITING, (src_id, [v.key for v in unseen]))
    waiting = {r[0] for r in cur.fetchall()}
    report.waiting = len(waiting)
    if waiting:
        cur.execute("DELETE FROM stage_overture WHERE overture_id = ANY(%s)", (sorted(waiting),))
    todo = [v for v in unseen if v.key not in waiting]
    if not todo:
        return
    pad = 0.01  # about 1 km: the matcher never joins places further apart than this
    box = (min(v.lng for v in todo) - pad, min(v.lat for v in todo) - pad,
           max(v.lng for v in todo) + pad, max(v.lat for v in todo) + pad)
    cur.execute(BLOCKED_NEAR, box)
    blocked = [Venue(*r, blocked=True) for r in cur.fetchall()]
    if not blocked:
        return
    result = match(todo, blocked, all_osm=unseen)  # a phone or site is unique only across all of them
    drop: list[str] = []
    for pair in result.skipped:  # certain twin of a removed or held place
        cur.execute(PIN_ID, {"place_id": pair.other.key, "id": pair.osm.key})
        drop.append(pair.osm.key)
    report.twins_pinned = len(result.skipped)
    unsure = [p for p in result.unsure if p.other is not None and p.other.blocked]
    if unsure:
        for pair in unsure:
            drop.append(pair.osm.key)
            row = rows_by_id[pair.osm.key]
            evidence = {
                "overture_id": row.overture_id, "release": release, "licence": row.licence,
                "attribution": row.attribution, "match": pair.evidence(),
                "possible_place": {"id": pair.other.key, "name": pair.other.name, "removed_or_held": True},
                "text": "A new Overture ID close to a place we took down. Not added; a person decides.",
            }
            fields = {"name": row.name, "category": row.category, "subcategory": row.subcategory,
                      "lat": row.lat, "lng": row.lng, "address": row.address, "phone": row.phone,
                      "website": row.website, "status": row.status}
            cur.execute(INSERT_CANDIDATE, {"fields": json.dumps(fields), "evidence": json.dumps(evidence),
                                           "src": src_id, "score": round(pair.name_score, 3)})
            cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0]})
    report.held_for_review = len(unsure)
    if drop:
        cur.execute("DELETE FROM stage_overture WHERE overture_id = ANY(%s)", (drop,))


def load_overture(conn: psycopg.Connection, rows: Iterable[PlaceRow], release: str,
                  fetched_at: str | None = None) -> OvertureReport:
    """Upsert rows inside the caller's transaction, under the rules in the module text."""
    report = OvertureReport()
    src_id, _ = require_running(conn, "overture")  # SourceStopped: nothing written
    rows_by_id = {r.overture_id: r for r in rows if not is_kept_out(r.subcategory)}
    with conn.cursor() as cur:
        cur.execute("SELECT set_config('tonightly.source', 'overture', true)")
        cur.execute("DROP TABLE IF EXISTS stage_overture")
        cur.execute(CREATE_STAGE)
        with cur.copy(f"COPY stage_overture ({', '.join(STAGE_COLUMNS)}) FROM STDIN") as copy:
            for row in rows_by_id.values():
                copy.write_row(_stage_values(row, release))
        cur.execute(DROP_BLOCKED)
        report.skipped_removed = len({r[0] for r in cur.fetchall()})
        _hold_back_twins(cur, src_id, rows_by_id, release, report)
        cur.execute("SELECT overture_id FROM stage_overture")
        loaded = [r[0] for r in cur.fetchall()]
        cur.execute(UPSERT_PLACES)
        cur.execute(UPSERT_SOURCES, {"fetched_at": fetched_at})
        cur.execute("SELECT set_config('tonightly.source', '', true)")
    box = box_of((rows_by_id[i].lng, rows_by_id[i].lat) for i in loaded)
    if box:
        after_load(conn, "overture", box, report)
    report.upserted = len(loaded)
    report.categories = Counter(rows_by_id[i].category for i in loaded)
    return report


def load_places(conn: psycopg.Connection, rows: Iterable[PlaceRow], release: str,
                fetched_at: str | None = None) -> Counter:
    """Upsert rows inside the caller's transaction. Returns the count per category loaded."""
    return load_overture(conn, rows, release, fetched_at).categories


def category_counts(conn: psycopg.Connection, bbox) -> list[tuple[str, int]]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT category, count FROM public.place_category_counts(%s, %s, %s, %s)",
            (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat),
        )
        return [(c, int(n)) for c, n in cur.fetchall()]
