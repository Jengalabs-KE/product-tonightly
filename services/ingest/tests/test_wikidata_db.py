"""Wikidata in the local database, inside a transaction that is rolled back. Skips with no database.

Run on the server: bash services/ingest/bin/run.sh --pytest tests/test_wikidata_db.py
"""

from pathlib import Path

import pytest

from tonightly_ingest import wikidata
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]
FIXTURE = Path(__file__).parent / "fixtures" / "wikidata_reply_sample.json"


def items():
    rows, fetched_at, version = wikidata.read_reply(FIXTURE)
    return list(wikidata.shape(rows, NAIROBI, fetched_at, version))


def switch_on(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("UPDATE public.sources SET paused = false, opted_out = false WHERE key = 'wikidata'")


def overture_place(cur, overture_id):
    cur.execute("SELECT place_id FROM place_sources WHERE source = 'overture' AND source_id = %s", (overture_id,))
    return cur.fetchone()[0]


def test_the_source_ships_paused_and_the_database_refuses_its_rows(src_con, db_conn):
    with db_conn.cursor() as cur:
        cur.execute("SELECT type, licence_class, paused, fills_gaps_only FROM sources WHERE key = 'wikidata'")
        assert cur.fetchone() == ("dataset", "open", True, True)
    assert wikidata.source_state(db_conn) == "the 'wikidata' source is paused in public.sources"
    with pytest.raises(wikidata.SourceSkipped):
        wikidata.load_wikidata(db_conn, items(), NAIROBI)
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    psycopg = pytest.importorskip("psycopg")
    with db_conn.cursor() as cur, pytest.raises(psycopg.errors.ObjectNotInPrerequisiteState):
        cur.execute("INSERT INTO place_sources (place_id, source, source_id, licence, attribution, fetched_at) "
                    "SELECT place_id, 'wikidata', 'Q1', 'CC0-1.0', 'Wikidata', now() FROM place_sources LIMIT 1")


def test_wikidata_joins_fills_gaps_and_never_overrides(src_con, db_conn):
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    switch_on(db_conn)
    report = wikidata.load_wikidata(db_conn, items(), NAIROBI)
    assert (report.loaded, report.matched, report.new, report.unsure, report.closed_not_added) == (6, 1, 2, 2, 1)

    with db_conn.cursor() as cur:
        hotel = overture_place(cur, "fixture-04")
        # Overture's values stay shown; Wikidata's are kept, not current.
        cur.execute("SELECT website, address FROM places WHERE id = %s", (hotel,))
        assert cur.fetchone() == ("https://example.com/4", "4 Example Road")
        cur.execute("SELECT v.field, v.is_current FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'wikidata' ORDER BY v.field", (hotel,))
        values = dict(cur.fetchall())
        assert values and not any(values.values())
        cur.execute("SELECT external_id FROM place_external_ids WHERE place_id = %s AND system = 'wikidata'", (hotel,))
        assert cur.fetchone()[0] == "Q900000001"
        cur.execute("SELECT licence, attribution, release, raw_facts ->> 'url', raw_facts ->> 'item_id' "
                    "FROM place_sources WHERE source = 'wikidata' AND source_id = 'Q900000001'")
        assert cur.fetchone() == ("CC0-1.0", "Wikidata", "wikidata-venues/1+2026-12-08T10:00:00Z",
                                  "https://www.wikidata.org/wiki/Q900000001", "Q900000001")

        # A new place from Wikidata alone: its values are the shown ones, with the reply's fetch time.
        cur.execute("SELECT p.id, p.source_ids, p.address FROM places p WHERE p.name = 'Fixture Sculpture Museum'")
        museum, source_ids, address = cur.fetchone()
        assert source_ids == {"wikidata": "Q900000002"} and address == "10 Museum Hill Road"
        cur.execute("SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'wikidata' AND v.is_current", (museum,))
        assert cur.fetchone()[0] >= 4

        # Closed and new: never added. Closed and matching an open place: sent to a person.
        cur.execute("SELECT count(*) FROM places WHERE name = 'Fixture Gone Club'")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT q.reason_codes FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
                    "WHERE c.evidence ->> 'wikidata_id' = 'Q900000004'")
        assert "closure" in cur.fetchone()[0]


def test_a_place_we_took_down_is_never_updated_relinked_or_recreated(src_con, db_conn):
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    switch_on(db_conn)
    with db_conn.cursor() as cur:
        hotel = overture_place(cur, "fixture-04")
        cur.execute("SELECT private.admin_remove_listing('places', %s::uuid, 'test_takedown')", (str(hotel),))
    report = wikidata.load_wikidata(db_conn, items(), NAIROBI)
    assert report.skipped_removed == 1
    again = wikidata.load_wikidata(db_conn, items(), NAIROBI)  # the next monthly run: skipped by item ID
    assert again.skipped_removed == 1 and again.new == 0
    with db_conn.cursor() as cur:
        cur.execute("SELECT listing_status FROM places WHERE id = %s", (hotel,))
        assert cur.fetchone()[0] == "removed"
        cur.execute("SELECT count(*) FROM places WHERE name = 'Fixture City Hotel'")
        assert cur.fetchone()[0] == 1
        cur.execute("SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'wikidata'", (hotel,))
        assert cur.fetchone()[0] == 0
