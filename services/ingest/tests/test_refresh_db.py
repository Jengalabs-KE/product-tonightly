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


def test_a_timetable_run_on_an_old_and_a_new_extract_marks_the_vanished_place(db_conn, tmp_path):
    def run(osm_input, **kwargs):
        pullers = refresh.make_pullers(NAIROBI, tmp_path, osm_input=str(osm_input), overture_input=str(OVERTURE_OLD))
        return refresh.run_due(
            area="nairobi", data_dir=tmp_path, pullers=pullers, sources=["overture", "osm"], force=True,
            connect=lambda: nullcontext(NoCommit(db_conn)), **kwargs,
        )

    first = {o.source: o for o in run(OSM_OLD)}
    assert first["osm"].record.status == "ok" and first["osm"].record.vanished == 0
    second = {o.source: o for o in run(OSM_NEW, accept_drift=True)}  # 7 -> 8 places is more than 5%
    rec = second["osm"].record
    assert (rec.added, rec.changed, rec.vanished) == (3, 2, 2)
    assert rec.marked == 1  # the dance club is a place; the hills resort only ever reached the review list
    with db_conn.cursor() as cur:
        items = waiting_items(cur)
        assert len(items) == 1 and items[0][0] == place_id(cur, "osm", "node/1003")
        cur.execute("SELECT count(*) FROM place_sources WHERE source = 'osm' AND source_id = 'node/1003'")
        assert cur.fetchone()[0] == 1  # still there
