"""Load shaped place rows into Postgres (places + place_sources), keeping history columns."""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Iterable

import psycopg

from .overture import PlaceRow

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

# New places get first_seen = now(); places seen again keep first_seen and move last_seen.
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
"""

UPSERT_SOURCES = """
INSERT INTO public.place_sources AS ps (
  place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts
)
SELECT p.id, 'overture', s.overture_id, s.licence, s.attribution, now(), s.release, s.raw_facts
FROM stage_overture s
JOIN public.places p ON p.source_ids ->> 'overture' = s.overture_id
ON CONFLICT (source, source_id) DO UPDATE SET
  place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
  fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts
"""


def _stage_values(row: PlaceRow, release: str) -> tuple:
    return (
        row.overture_id, row.name, row.category, row.subcategory, row.lng, row.lat, row.address,
        row.locality, row.country, row.phone, row.website, row.confidence, row.status,
        row.licence, row.attribution, release, json.dumps(row.raw_facts),
    )


def load_places(conn: psycopg.Connection, rows: Iterable[PlaceRow], release: str) -> Counter:
    """Upsert rows inside the caller's transaction. Returns the count per category loaded."""
    counts: Counter = Counter()
    with conn.cursor() as cur:
        cur.execute("DROP TABLE IF EXISTS stage_overture")
        cur.execute(CREATE_STAGE)
        with cur.copy(f"COPY stage_overture ({', '.join(STAGE_COLUMNS)}) FROM STDIN") as copy:
            for row in rows:
                copy.write_row(_stage_values(row, release))
                counts[row.category] += 1
        # Name the writer: a place that took over a merged place's Overture key may also hold an OSM ID.
        cur.execute("SELECT set_config('tonightly.source', 'overture', true)")
        cur.execute(UPSERT_PLACES)
        cur.execute("SELECT set_config('tonightly.source', '', true)")
        cur.execute(UPSERT_SOURCES)
    return counts


def category_counts(conn: psycopg.Connection, bbox) -> list[tuple[str, int]]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT category, count FROM public.place_category_counts(%s, %s, %s, %s)",
            (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat),
        )
        return [(c, int(n)) for c, n in cur.fetchall()]
