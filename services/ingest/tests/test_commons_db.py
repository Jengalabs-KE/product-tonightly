"""The Commons photo job against the local database, inside a transaction that is rolled back.
Skips itself when DATABASE_URL is not set (the db_conn fixture). Network calls go to a fake transport.

Written for the server gate; not run in the cloud session that wrote them (no database there).
"""

from __future__ import annotations

import json
import urllib.parse

import pytest
from test_commons import CONTACT, ROBOTS_OK, api, page

from tonightly_ingest import commons
from tonightly_ingest.areas import AREAS
from tonightly_ingest.commons_fetch import Response
from tonightly_ingest.commons_load import PgStore
from tonightly_ingest.commons_match import SOURCE_KEY, file_page_url, thumb_url

NAIROBI = AREAS["nairobi"]
LAT, LNG = -1.26911, 36.80123  # made-up point inside the Nairobi box
TITLE = "File:Plansy Test Rooftop Lounge terrace.jpg"


class NoCommit:
    """The test connection with commit and rollback switched off, so the fixture's rollback undoes everything."""

    def __init__(self, conn):
        self._conn = conn

    def cursor(self):
        return self._conn.cursor()

    def commit(self):
        pass

    def rollback(self):
        pass


class GeoTransport:
    """Answers a geosearch near our test place with `files`, a page-id query from `files`, else nothing."""

    def __init__(self, files):
        self.files = {str(f["pageid"]): f for f in files}

    def __call__(self, url, headers, timeout):
        if url.endswith("/robots.txt"):
            return Response(200, {"content-type": "text/plain"}, ROBOTS_OK)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).items()}
        if "pageids" in q:
            ids = q["pageids"].split("|")
            pages = [self.files.get(i, {"pageid": int(i), "missing": True}) for i in ids]
        elif q.get("ggscoord") == f"{LAT:.6f}|{LNG:.6f}":
            pages = list(self.files.values())
        else:
            pages = []
        return api({"batchcomplete": True, "query": {"pages": pages}})


def add_place(conn, name="Plansy Test Rooftop Lounge", category="drinks"):
    with conn.cursor() as cur:
        cur.execute("SELECT set_config('tonightly.source', 'overture', true)")
        cur.execute(
            """INSERT INTO public.places (name, category, location, status, source_ids, listing_status, country)
               VALUES (%s, %s, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography,
                       'open', jsonb_build_object('overture', 'test-commons-' || %s::text), 'live', 'KE')
               RETURNING id::text""",
            (name, category, LNG, LAT, name),
        )
        pid = cur.fetchone()[0]
        cur.execute("SELECT set_config('tonightly.source', '', true)")
    return pid


def switch(conn, on: bool):
    with conn.cursor() as cur:
        cur.execute("UPDATE public.sources SET paused = %s WHERE key = %s", (not on, SOURCE_KEY))


def run(conn, files, **kw):
    return commons.run_job(PgStore(NoCommit(conn)), CONTACT, NAIROBI, transport=GeoTransport(files),
                           client_opts={"sleep": lambda s: None}, log=lambda s: None, **kw)


def rows(conn, place_id):
    with conn.cursor() as cur:
        cur.execute("SELECT origin, outside_url, credit, licence, s.key FROM public.place_photos ph "
                    "JOIN public.sources s ON s.id = ph.source_id WHERE ph.place_id = %s", (place_id,))
        photos = cur.fetchall()
        cur.execute("SELECT source_id, licence, attribution, fetched_at IS NOT NULL, raw_facts "
                    "FROM public.place_sources WHERE place_id = %s AND source = %s", (place_id, SOURCE_KEY))
        prov = cur.fetchall()
    return photos, prov


@pytest.fixture()
def lounge(db_conn):
    return add_place(db_conn)


def near_file(pageid=900001, **kw):
    return page(pageid, TITLE, lat=LAT - 0.0003, lng=LNG, **kw)


def test_source_is_created_paused_and_a_paused_run_writes_nothing(db_conn, lounge):
    rep = run(db_conn, [near_file()])
    assert rep.state == "switched_off"
    with db_conn.cursor() as cur:
        cur.execute("SELECT type, licence_class, paused FROM public.sources WHERE key = %s", (SOURCE_KEY,))
        assert cur.fetchone() == ("dataset", "open", True)
    assert rows(db_conn, lounge) == ([], [])


def test_every_photo_has_source_licence_credit_link_and_fetched_time(db_conn, lounge):
    run(db_conn, [])  # creates the source, paused
    switch(db_conn, on=True)
    rep = run(db_conn, [near_file()])
    assert rep.state == "done", rep.lines()
    photos, prov = rows(db_conn, lounge)
    assert photos == [("link_only", thumb_url(TITLE), "Wikimedia Commons, CC BY-SA 4.0", "CC-BY-SA-4.0", SOURCE_KEY)]
    (pageid, licence, attribution, fetched, raw), = prov
    assert (pageid, licence, fetched) == ("900001", "CC-BY-SA-4.0", True)
    assert attribution.endswith(file_page_url(TITLE))
    assert set(raw) == {"file_page", "licence_url", "title", "distance_m"}
    assert "Sentinel" not in json.dumps(raw) + attribution


def test_a_rerun_adds_no_duplicate_and_a_relicensed_or_deleted_file_is_removed(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])
    run(db_conn, [near_file()])
    photos, prov = rows(db_conn, lounge)
    assert len(photos) == 1 and len(prov) == 1

    run(db_conn, [near_file(licence="cc-by-4.0", short="CC BY 4.0")])
    photos, prov = rows(db_conn, lounge)
    assert photos[0][3] == "CC-BY-4.0" and prov[0][1] == "CC-BY-4.0"

    run(db_conn, [near_file(licence="cc-by-sa-3.0", short="CC BY-SA 3.0")])
    assert rows(db_conn, lounge) == ([], [])

    run(db_conn, [near_file()])
    assert len(rows(db_conn, lounge)[0]) == 1
    run(db_conn, [{"pageid": 900001, "title": TITLE, "missing": True}])
    assert rows(db_conn, lounge) == ([], [])


def test_a_taken_down_url_is_removed_and_never_added_again(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])
    rep = commons.takedown(PgStore(NoCommit(db_conn)), file_page_url(TITLE), None)
    assert rep.counts == {"photos_removed": 1, "provenance_removed": 1}
    assert rows(db_conn, lounge) == ([], [])
    with db_conn.cursor() as cur:
        cur.execute("SELECT scope FROM public.source_optouts WHERE pattern = lower(%s)", (file_page_url(TITLE),))
        assert cur.fetchone() == ("url",)
    run(db_conn, [near_file()])
    assert rows(db_conn, lounge) == ([], [])


def test_a_paused_source_photos_are_not_readable(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])

    def anon_count():
        with db_conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE anon")
            cur.execute("SELECT count(*) FROM public.place_photos WHERE place_id = %s", (lounge,))
            n = cur.fetchone()[0]
            cur.execute("RESET ROLE")
        return n

    assert anon_count() == 1
    switch(db_conn, on=False)
    assert anon_count() == 0


def test_purge_source_removes_every_commons_photo(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.purge_source((SELECT id FROM public.sources WHERE key = %s), NULL)", (SOURCE_KEY,))
    assert rows(db_conn, lounge) == ([], [])


def test_a_venue_opt_out_removes_the_place_photos(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])
    with db_conn.cursor() as cur:
        cur.execute("INSERT INTO public.source_optouts (pattern, scope) VALUES (%s, 'venue')", (lounge,))
    run(db_conn, [near_file()])
    assert rows(db_conn, lounge) == ([], [])


def test_a_venue_takedown_acts_at_once_while_paused_and_leaves_other_sources_alone(db_conn, lounge):
    run(db_conn, [])
    switch(db_conn, on=True)
    run(db_conn, [near_file()])
    with db_conn.cursor() as cur:
        # Not a Google source: the database refuses a place photo from one (ps204).
        cur.execute("SELECT id::text, key FROM public.sources WHERE key <> %s AND NOT paused AND NOT opted_out "
                    "AND key NOT LIKE 'google%%' AND coalesce(url_or_handle, '') !~* 'google[.]' ORDER BY key LIMIT 1",
                    (SOURCE_KEY,))
        other = cur.fetchone()
        if other is None:
            pytest.skip("no other active source to test against")
        cur.execute("INSERT INTO public.place_photos (place_id, outside_url, origin, source_id, credit, licence) "
                    "VALUES (%s, 'https://example.invalid/other.jpg', 'link_only', %s, 'Other', 'CC0-1.0') "
                    "RETURNING id::text", (lounge, other[0]))
        other_photo = cur.fetchone()[0]
    switch(db_conn, on=False)  # paused: the takedown must still work
    rep = commons.takedown_place(PgStore(NoCommit(db_conn)), lounge, None)
    assert rep.counts == {"photos_removed": 1, "provenance_removed": 1}
    # Every Commons photo and its provenance are gone; only the other source's photo is left.
    kept = [("link_only", "https://example.invalid/other.jpg", "Other", "CC0-1.0", other[1])]
    assert rows(db_conn, lounge) == (kept, [])
    with db_conn.cursor() as cur:
        cur.execute("SELECT scope FROM public.source_optouts WHERE pattern = %s",
                    (f"{SOURCE_KEY}:{lounge}",))
        assert cur.fetchone() == ("venue",)
        cur.execute("SELECT count(*) FROM public.source_optouts WHERE pattern = %s", (lounge,))
        assert cur.fetchone()[0] == 0  # no plain id: other jobs would read it
        cur.execute("SELECT count(*) FROM public.place_photos WHERE id = %s::uuid", (other_photo,))
        assert cur.fetchone()[0] == 1
