"""The Commons job's database side: its source row, the places it may search, what it already shows,
and one short transaction that writes a run's plan. Network work happens before, never inside it.

Writer contract (B08): a paused or opted-out source gets error 55000 on any new row; the job treats
that as "stop", never as bad data. The source row is created paused on first use and never unpaused
here: switching it on is the founder's decision.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime

from .areas import BBox
from .commons_match import (
    SOURCE_KEY,
    SOURCE_NAME,
    SOURCE_URL,
    Diff,
    Held,
    Optout,
    Place,
    commons_venue_pattern,
    link_held,
)


class Stopped(Exception):
    """The source is switched off. Nothing was written."""


@dataclass(frozen=True)
class SourceState:
    id: str
    paused: bool
    opted_out: bool


ENSURE_SOURCE = """
INSERT INTO public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
VALUES (%(key)s, 'dataset', %(name)s, %(url)s, 'open', 2, 0.6, 'weekly photo refresh', true)
ON CONFLICT (key) DO NOTHING
"""
GET_SOURCE = "SELECT id::text, paused, opted_out, type, licence_class FROM public.sources WHERE key = %s"

PLACES_SQL = """
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), p.category, p.status, p.listing_status,
       private.admin_takedown_hold('places', p.id) IS NOT NULL
FROM public.places p
WHERE p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
"""

HELD_SOURCES = """
SELECT source_id, place_id::text, licence, attribution FROM public.place_sources WHERE source = %s
"""
HELD_PHOTOS = "SELECT id::text, place_id::text, outside_url FROM public.place_photos WHERE source_id = %s"

INSERT_SOURCE_ROW = """
INSERT INTO public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
VALUES (%(place_id)s, %(source)s, %(source_id)s, %(licence)s, %(attribution)s, now(), %(release)s, %(raw)s::jsonb)
ON CONFLICT (source, source_id) DO NOTHING
RETURNING source_id
"""
INSERT_PHOTO = """
INSERT INTO public.place_photos (place_id, outside_url, origin, source_id, credit, licence)
VALUES (%(place_id)s, %(outside_url)s, %(origin)s, %(source_id)s, %(credit)s, %(licence)s)
"""
UPDATE_SOURCE_ROW = """
UPDATE public.place_sources SET licence = %(licence)s, attribution = %(attribution)s, fetched_at = now(),
       release = %(release)s, raw_facts = %(raw)s::jsonb
WHERE source = %(source)s AND source_id = %(source_id)s
"""
UPDATE_PHOTO = """
UPDATE public.place_photos SET outside_url = %(outside_url)s, credit = %(credit)s, licence = %(licence)s,
       updated_at = now()
WHERE id = ANY(%(ids)s::uuid[])
"""

# Takedown: the provenance row is found by the file page link its attribution ends with (that link
# survives the 24-month raw_facts sweep), the photo by its URL.
TAKEDOWN_SOURCES = """
DELETE FROM public.place_sources
WHERE source = %(key)s
  AND (right(lower(attribution), length(%(page)s) + 2) = ', ' || lower(%(page)s)
       OR lower(raw_facts ->> 'file_page') = lower(%(page)s))
RETURNING place_id::text
"""
TAKEDOWN_PHOTOS = """
DELETE FROM public.place_photos
WHERE source_id = %(src)s AND lower(outside_url) = ANY(%(urls)s)
RETURNING id::text
"""
ADD_OPTOUT = "SELECT private.admin_add_optout(%s, 'url', %s::uuid)"
# Venue takedown: only this place's rows of this source (other sources' photos are never touched).
TAKEDOWN_PLACE_PHOTOS = """
DELETE FROM public.place_photos WHERE source_id = %(src)s AND place_id = %(place)s::uuid RETURNING id::text
"""
TAKEDOWN_PLACE_SOURCES = """
DELETE FROM public.place_sources WHERE source = %(key)s AND place_id = %(place)s::uuid RETURNING place_id::text
"""
ADD_VENUE_OPTOUT = "SELECT private.admin_add_optout(%s, 'venue', %s::uuid)"


def _release() -> str:
    return datetime.now(UTC).strftime("commons-%Y-%m-%d")


class PgStore:
    def __init__(self, conn) -> None:
        self.conn = conn

    def source(self, create: bool) -> SourceState | None:
        with self.conn.cursor() as cur:
            if create:
                cur.execute(ENSURE_SOURCE, {"key": SOURCE_KEY, "name": SOURCE_NAME, "url": SOURCE_URL})
            cur.execute(GET_SOURCE, (SOURCE_KEY,))
            row = cur.fetchone()
        if create:
            self.conn.commit()
        if row is None:
            return None
        if row[3] != "dataset" or row[4] != "open":
            raise SystemExit(f"Source {SOURCE_KEY} is not an open dataset (type {row[3]}, licence {row[4]}); refusing.")
        return SourceState(id=row[0], paused=row[1], opted_out=row[2])

    def is_stopped(self, src: SourceState) -> bool:
        """The kill switch, read fresh: True when the source is now paused or opted out (or gone)."""
        with self.conn.cursor() as cur:
            cur.execute("SELECT paused OR opted_out FROM public.sources WHERE id = %s", (src.id,))
            row = cur.fetchone()
        self.conn.rollback()   # end the read at once: the next one must see a fresh switch, and no lock is held
        return row is None or bool(row[0])

    def optouts(self) -> list[Optout]:
        with self.conn.cursor() as cur:
            cur.execute("SELECT pattern, scope FROM public.source_optouts")
            return [(r[0], r[1]) for r in cur.fetchall()]

    def places(self, bbox: BBox) -> list[Place]:
        with self.conn.cursor() as cur:
            cur.execute(PLACES_SQL, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat))
            return [Place(r[0], r[1], float(r[2]), float(r[3]), r[4], r[5], r[6], bool(r[7])) for r in cur.fetchall()]

    def held(self, src: SourceState) -> tuple[list[Held], list[str]]:
        with self.conn.cursor() as cur:
            cur.execute(HELD_SOURCES, (SOURCE_KEY,))
            sources = cur.fetchall()
            cur.execute(HELD_PHOTOS, (src.id,))
            photos = cur.fetchall()
        return link_held(sources, photos)

    def apply(self, src: SourceState, diff: Diff) -> None:
        """Write the plan in one transaction. A source switched off meanwhile stops it (55000)."""
        import psycopg

        release = _release()
        try:
            with self.conn.cursor() as cur:
                cur.execute("SELECT pg_advisory_xact_lock(hashtext('commons:' || %s))", (SOURCE_KEY,))
                cur.execute("SELECT paused OR opted_out FROM public.sources WHERE id = %s FOR SHARE", (src.id,))
                row = cur.fetchone()
                if row is None or row[0]:
                    raise Stopped(f"Source {SOURCE_KEY} was switched off during the run. Nothing was written.")
                ids = [pid for h, _ in diff.removes for pid in h.photo_ids] + diff.orphan_photo_ids
                if ids:
                    cur.execute("DELETE FROM public.place_photos WHERE id = ANY(%s::uuid[])", (ids,))
                pageids = [h.pageid for h, _ in diff.removes]
                if pageids:
                    cur.execute("DELETE FROM public.place_sources WHERE source = %s AND source_id = ANY(%s)",
                                (SOURCE_KEY, pageids))
                for h, p in diff.updates:
                    srow = p.source_row()
                    cur.execute(UPDATE_SOURCE_ROW, {**srow, "raw": json.dumps(srow["raw_facts"]), "release": release})
                    prow = p.photo_row(src.id)
                    if h.photo_ids:
                        cur.execute(UPDATE_PHOTO, {**prow, "ids": list(h.photo_ids)})
                    else:
                        cur.execute(INSERT_PHOTO, prow)
                for p in diff.adds:
                    srow = p.source_row()
                    cur.execute(INSERT_SOURCE_ROW, {**srow, "raw": json.dumps(srow["raw_facts"]), "release": release})
                    if cur.fetchone() is not None:
                        cur.execute(INSERT_PHOTO, p.photo_row(src.id))
            self.conn.commit()
        except psycopg.errors.ObjectNotInPrerequisiteState as exc:
            self.conn.rollback()
            raise Stopped(f"Source {SOURCE_KEY} is switched off. Nothing was written.") from exc
        except BaseException:
            self.conn.rollback()
            raise

    def takedown(self, file_page: str, urls: list[str], request: str | None) -> dict[str, int]:
        """Remove the file's photo and provenance rows and record the URL so no later run adds it again.
        Works whether the source is on or off."""
        try:
            with self.conn.cursor() as cur:
                cur.execute(GET_SOURCE, (SOURCE_KEY,))
                row = cur.fetchone()
                photos = 0
                sources = 0
                if row is not None:
                    cur.execute(TAKEDOWN_SOURCES, {"key": SOURCE_KEY, "page": file_page})
                    sources = len(cur.fetchall())
                    cur.execute(TAKEDOWN_PHOTOS, {"src": row[0], "urls": [u.lower() for u in urls]})
                    photos = len(cur.fetchall())
                cur.execute(ADD_OPTOUT, (file_page, request))
            self.conn.commit()
        except BaseException:
            self.conn.rollback()
            raise
        return {"photos_removed": photos, "provenance_removed": sources}

    def takedown_place(self, place_id: str, request: str | None) -> dict[str, int]:
        """A venue asks for its photos to go: in ONE transaction delete that place's Commons photo and
        provenance rows and add the venue opt-out. No network. Works whether the source is on or off
        and never touches another source's rows."""
        try:
            with self.conn.cursor() as cur:
                cur.execute(GET_SOURCE, (SOURCE_KEY,))
                row = cur.fetchone()
                photos = 0
                if row is not None:
                    cur.execute(TAKEDOWN_PLACE_PHOTOS, {"src": row[0], "place": place_id})
                    photos = len(cur.fetchall())
                cur.execute(TAKEDOWN_PLACE_SOURCES, {"key": SOURCE_KEY, "place": place_id})
                sources = len(cur.fetchall())
                cur.execute(ADD_VENUE_OPTOUT, (commons_venue_pattern(place_id), request))
            self.conn.commit()
        except BaseException:
            self.conn.rollback()
            raise
        return {"photos_removed": photos, "provenance_removed": sources}

    def status(self) -> dict:
        with self.conn.cursor() as cur:
            cur.execute(GET_SOURCE, (SOURCE_KEY,))
            row = cur.fetchone()
            if row is None:
                return {"source": "not created yet (created paused on the first run)"}
            cur.execute("SELECT count(*) FROM public.place_photos WHERE source_id = %s", (row[0],))
            photos = cur.fetchone()[0]
            cur.execute("SELECT count(*), count(DISTINCT place_id), max(fetched_at) FROM public.place_sources "
                        "WHERE source = %s", (SOURCE_KEY,))
            prov, places, last = cur.fetchone()
            cur.execute("SELECT count(*) FROM public.source_optouts WHERE scope = 'url' "
                        "AND (pattern LIKE '%%commons.wikimedia.org%%' OR pattern LIKE '%%upload.wikimedia.org%%')")
            taken = cur.fetchone()[0]
        state = "opted out" if row[2] else ("paused (kill switch off)" if row[1] else "on")
        return {"source": state, "photos": photos, "provenance_rows": prov, "places_with_photos": places,
                "last_fetched": str(last) if last else "never", "taken_down_urls": taken}
