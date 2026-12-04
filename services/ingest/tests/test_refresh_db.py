"""The "may have closed" mark and a full timetable run against the local database, inside a transaction
that is rolled back. Skips itself when DATABASE_URL is not set (the db_conn fixture)."""

from contextlib import nullcontext
from pathlib import Path

from tonightly_ingest import osm, refresh
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]
FIXTURES = Path(__file__).parent / "fixtures"
OSM_OLD = FIXTURES / "osm_overpass_sample.json"
OSM_NEW = FIXTURES / "osm_overpass_new.json"
OVERTURE_OLD = FIXTURES / "overture_places_sample.ndjson"


class NoCommit:
    """The test connection, with commit switched off so the rollback at the end of the test still works."""

    def __init__(self, conn):
        self._conn = conn

    def cursor(self):
        return self._conn.cursor()

    def commit(self):
        pass


def load_old_extracts(src_con, db_conn):
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    elements, version = osm.read_elements(OSM_OLD)
    osm.load_osm(db_conn, list(osm.shape(elements, NAIROBI, version)), NAIROBI, version)


def place_id(cur, source, source_id):
    cur.execute("SELECT place_id::text FROM place_sources WHERE source = %s AND source_id = %s", (source, source_id))
    row = cur.fetchone()
    return row and row[0]


def waiting_items(cur):
    cur.execute(
        "SELECT c.match_id::text, c.evidence ->> 'kind', q.reason_codes, q.state, q.decision "
        "FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
        "WHERE c.evidence ->> 'kind' = 'may_have_closed'"
    )
    return cur.fetchall()


def test_vanished_place_is_marked_may_have_closed_for_a_person(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    with db_conn.cursor() as cur:
        club = place_id(cur, "osm", "node/1003")  # an OSM-only place (the new extract drops it)
        assert club and waiting_items(cur) == []
        cur.execute("SELECT status, listing_status FROM places WHERE id = %s", (club,))
        before_status = cur.fetchone()

        sent = refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-1", version="2026-12-08")
        assert sent == 1
        assert waiting_items(cur) == [(club, "may_have_closed", ["closure"], "open", None)]
        # The place itself is untouched: same status, still listed.
        cur.execute("SELECT status, listing_status FROM places WHERE id = %s", (club,))
        assert cur.fetchone() == before_status


def test_marking_deletes_nothing(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    with db_conn.cursor() as cur:
        def counts():
            cur.execute("SELECT (SELECT count(*) FROM places), (SELECT count(*) FROM place_sources), "
                        "(SELECT count(*) FROM place_field_values), (SELECT count(*) FROM place_external_ids)")
            return cur.fetchone()

        before = counts()
        # Every OSM id the old extract held, as if all of them had vanished.
        elements, version = osm.read_elements(OSM_OLD)
        every_id = [p.osm_id for p in osm.shape(elements, NAIROBI, version)]
        refresh.mark_may_have_closed(db_conn, "osm", every_id, run_id="run-1", version="2026-12-08")
        assert counts() == before


def test_a_place_already_waiting_is_not_marked_twice(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    assert refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-1", version="v1") == 1
    assert refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-2", version="v2") == 0
    with db_conn.cursor() as cur:
        assert len(waiting_items(cur)) == 1


STAFF = "00000000-0000-4000-8000-0000000b2301"


def make_curator(conn):
    """A made-up curator for the queue function (the same set-up the vendor-import tests use)."""
    conn.execute(
        "insert into auth.users (id, email) values (%s, 'pbp23s-curator@example.test') on conflict do nothing", (STAFF,)
    )
    conn.execute(
        "insert into public.users (id, handle, first_name, city_id) "
        "values (%s, 'test_pbp23s_curator', 'Test Curator', (select id from public.cities where slug = 'nairobi')) "
        "on conflict do nothing", (STAFF,),
    )
    conn.execute(
        "insert into public.staff_roles (user_id, role) values (%s, 'curator') on conflict do nothing", (STAFF,)
    )
    return STAFF


def decide(conn, place, decision, reason=None):
    item = conn.execute(
        "select q.id from verification_queue q join candidates c on c.id = q.candidate_id "
        "where c.match_id = %s and q.state <> 'decided'", (place,),
    ).fetchone()[0]
    return conn.execute(
        "select private.admin_queue_decide(%s, %s, %s, null, null, %s)", (make_curator(conn), item, decision, reason)
    ).fetchone()[0]


def place_state(cur, place):
    cur.execute("SELECT status, listing_status FROM places WHERE id = %s", (place,))
    return cur.fetchone()


def test_the_mark_is_a_closure_candidate_a_person_can_act_on(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    with db_conn.cursor() as cur:
        club = place_id(cur, "osm", "node/1003")
        refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-1", version="2026-12-08")
        cur.execute("SELECT c.kind, c.fields, c.evidence ->> 'text', c.match_id::text FROM candidates c "
                    "WHERE c.evidence ->> 'kind' = 'may_have_closed'")
        kind, fields, text, match_id = cur.fetchone()
        assert kind == "venue_change" and match_id == club
        assert fields["place_id"] == club and fields["type"] == "closure_permanent" and fields["name"]
        assert "may have closed" in text


def test_publishing_the_mark_closes_the_place_and_makes_no_second_place(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    with db_conn.cursor() as cur:
        club = place_id(cur, "osm", "node/1003")
        refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-1", version="2026-12-08")
        cur.execute("SELECT count(*) FROM places")
        places_before = cur.fetchone()[0]
        assert place_state(cur, club)[0] != "closed_permanently"

        result = decide(db_conn, club, "publish")
        assert result["decision"] == "publish" and result["record"]["table"] == "venue_changes"
        assert place_state(cur, club)[0] == "closed_permanently"
        cur.execute("SELECT count(*) FROM places")
        assert cur.fetchone()[0] == places_before  # no second copy of the place
        cur.execute("SELECT type FROM venue_changes WHERE place_id = %s", (club,))
        assert cur.fetchall() == [("closure_permanent",)]


def test_rejecting_the_mark_leaves_the_place_as_it_was(src_con, db_conn):
    load_old_extracts(src_con, db_conn)
    with db_conn.cursor() as cur:
        club = place_id(cur, "osm", "node/1003")
        refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-1", version="2026-12-08")
        before = place_state(cur, club)
        decide(db_conn, club, "reject", "Still open: the owner confirmed")
        assert place_state(cur, club) == before
        cur.execute("SELECT count(*) FROM venue_changes WHERE place_id = %s", (club,))
        assert cur.fetchone()[0] == 0
        # Decided, so a later run may send it again if it is still missing.
        assert refresh.mark_may_have_closed(db_conn, "osm", ["node/1003"], run_id="run-2", version="v2") == 1


def test_a_timetable_run_on_an_old_and_a_new_extract_marks_the_vanished_place(db_conn, tmp_path):
    def run(osm_input, sources=("overture", "osm"), **kwargs):
        pullers = refresh.make_pullers(NAIROBI, tmp_path, osm_input=str(osm_input), overture_input=str(OVERTURE_OLD))
        return refresh.run_due(
            area="nairobi", data_dir=tmp_path, pullers=pullers, sources=list(sources), force=True,
            connect=lambda: nullcontext(NoCommit(db_conn)), **kwargs,
        )

    first = {o.source: o for o in run(OSM_OLD)}
    assert first["osm"].record.status == "ok" and first["osm"].record.vanished == 0
    stopped = {o.source: o for o in run(OSM_NEW, sources=["osm"])}  # 7 -> 8 places is more than 5%: stopped
    assert stopped["osm"].state == "drift"
    second = {o.source: o for o in run(OSM_NEW, sources=["osm"], accept_drift=True)}  # a person looked: accepted
    rec = second["osm"].record
    assert (rec.added, rec.changed, rec.vanished) == (3, 2, 2)
    assert rec.marked == 1  # the dance club is a place; the hills resort only ever reached the review list
    with db_conn.cursor() as cur:
        items = waiting_items(cur)
        assert len(items) == 1 and items[0][0] == place_id(cur, "osm", "node/1003")
        cur.execute("SELECT count(*) FROM place_sources WHERE source = 'osm' AND source_id = 'node/1003'")
        assert cur.fetchone()[0] == 1  # still there
