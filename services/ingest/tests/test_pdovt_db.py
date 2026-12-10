"""Weekly Overture refresh against the real schema: takedowns, the switch and provenance. Each test runs
inside a transaction that is rolled back. Skips itself without a database (run on the server with
`bash services/ingest/bin/run.sh --pytest tests/test_pdovt_db.py`)."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import geofabrik, osm, switch
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_overture
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]


def place_id(cur, oid):
    cur.execute("SELECT id FROM places WHERE source_ids ->> 'overture' = %s", (oid,))
    row = cur.fetchone()
    return row and row[0]


def remove(db_conn, pid):
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.admin_remove_listing('places', %s::uuid, 'test_takedown')", (pid,))


def hold(db_conn, pid):
    with db_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours')", (str(pid),))


def renamed(rows, oid, name):
    return [replace(r, name=name) if r.overture_id == oid else r for r in rows]


def test_overture_reload_never_updates_or_revives_a_removed_place(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "r1")
    load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        pid = place_id(cur, "fixture-01")
    remove(db_conn, pid)
    report = load_overture(db_conn, renamed(rows, "fixture-01", "Renamed After Takedown"), "r2")
    assert report.skipped_removed == 1
    with db_conn.cursor() as cur:
        cur.execute("SELECT listing_status, name <> 'Renamed After Takedown' FROM places WHERE id = %s", (pid,))
        assert cur.fetchone() == ("removed", True)
        cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s", (pid,))
        assert cur.fetchone()[0] == 0  # no source row comes back


def test_overture_reload_leaves_a_held_place_alone(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "r1")
    load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        pid = place_id(cur, "fixture-01")
        cur.execute("SELECT name, (SELECT release FROM place_sources WHERE place_id = %s) FROM places WHERE id = %s",
                    (pid, pid))
        before = cur.fetchone()
    hold(db_conn, pid)
    report = load_overture(db_conn, renamed(rows, "fixture-01", "Renamed While Held"), "r2")
    assert report.skipped_removed == 1
    with db_conn.cursor() as cur:
        cur.execute("SELECT name, (SELECT release FROM place_sources WHERE place_id = %s) FROM places WHERE id = %s",
                    (pid, pid))
        assert cur.fetchone() == before


def test_a_removed_place_under_a_new_overture_id_is_not_added_again(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "r1")
    load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        pid = place_id(cur, "fixture-01")
    remove(db_conn, pid)
    twin = [replace(r, overture_id="fixture-01-new-id") for r in rows if r.overture_id == "fixture-01"]
    report = load_overture(db_conn, twin, "r2")
    assert (report.upserted, report.twins_pinned) == (0, 1)
    with db_conn.cursor() as cur:
        assert place_id(cur, "fixture-01-new-id") is None
        cur.execute("SELECT place_id FROM place_external_ids WHERE system = 'overture' AND external_id = %s",
                    ("fixture-01-new-id",))
        assert cur.fetchone()[0] == pid
    again = load_overture(db_conn, twin, "r3")  # later runs skip it by the pinned ID
    assert (again.upserted, again.skipped_removed) == (0, 1)


@pytest.mark.parametrize("change", [
    {"name": "Completely Different Pharmacy"},
    {"lat": -1.2000, "lng": 36.9000},  # far from the taken-down place
])
def test_an_id_held_for_review_stays_out_when_a_later_release_changes_it(src_con, db_conn, change):
    rows = transform(src_con, NAIROBI, "r1")
    load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        pid = place_id(cur, "fixture-01")
    remove(db_conn, pid)
    old = next(r for r in rows if r.overture_id == "fixture-01")
    # Same name, about 300 m off, no shared phone or site: maybe the same place, maybe not.
    maybe = replace(old, overture_id="fixture-maybe", lat=old.lat + 0.0027, phone=None, website=None)
    first = load_overture(db_conn, [maybe], "r2")
    assert (first.upserted, first.twins_pinned, first.held_for_review) == (0, 0, 1)
    later = load_overture(db_conn, [replace(maybe, **change)], "r3")
    assert (later.upserted, later.held_for_review, later.waiting) == (0, 0, 1)
    with db_conn.cursor() as cur:
        assert place_id(cur, "fixture-maybe") is None
        cur.execute("SELECT count(*) FROM place_sources WHERE source_id = 'fixture-maybe'")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM candidates WHERE evidence ->> 'overture_id' = 'fixture-maybe'")
        assert cur.fetchone()[0] == 1  # on the list once


def test_a_paused_overture_source_writes_nothing(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "r1")
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = true WHERE key = 'overture'")
        cur.execute("SELECT count(*) FROM places WHERE source_ids ->> 'overture' LIKE 'fixture-%%'")
        before = cur.fetchone()[0]
    with pytest.raises(switch.SourceStopped):
        load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM places WHERE source_ids ->> 'overture' LIKE 'fixture-%%'")
        assert cur.fetchone()[0] == before


def test_overture_provenance_is_complete(src_con, db_conn):
    load_overture(db_conn, transform(src_con, NAIROBI, "2026-11-18.0"), "2026-11-18.0", "2026-12-08T00:00:00Z")
    with db_conn.cursor() as cur:
        cur.execute(
            "SELECT bool_and(source = 'overture' AND source_id LIKE 'fixture-%%' AND licence <> '' "
            "AND attribution LIKE 'Overture Maps Foundation, overturemaps.org%%' AND release = '2026-11-18.0' "
            "AND fetched_at = '2026-12-08T00:00:00Z'), count(*) FROM place_sources WHERE source_id LIKE 'fixture-%%'")
        ok, n = cur.fetchone()
        assert ok and n == 8


def test_a_venue_answer_still_wins_after_an_overture_reload(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "r1")
    load_overture(db_conn, rows, "r1")
    with db_conn.cursor() as cur:
        pid = place_id(cur, "fixture-01")
        cur.execute(
            "INSERT INTO place_field_values (place_id, field, value, source_id, licence_class) "
            "SELECT %s, 'phone', to_jsonb('+254 700 000 999'::text), id, licence_class "
            "FROM sources WHERE key = 'staff'",
            (pid,))
        cur.execute("SELECT private.recompute_place_fields(%s, '{}'::text[], false)", (pid,))
    load_overture(db_conn, [replace(r, phone="+254 20 111 1111") if r.overture_id == "fixture-01" else r
                            for r in rows], "r2")
    with db_conn.cursor() as cur:
        cur.execute("SELECT phone FROM places WHERE id = %s", (pid,))
        assert cur.fetchone()[0] == "+254 700 000 999"


def test_osm_load_keeps_fetch_time_and_no_personal_tags(db_conn):
    els, version = geofabrik.read_elements(Path(__file__).parent / "fixtures" / "geofabrik_sample.osm", NAIROBI)
    places = list(osm.shape(els, NAIROBI, version))
    osm.load_osm(db_conn, places, NAIROBI, version, "2026-12-08T00:00:00Z")
    with db_conn.cursor() as cur:
        cur.execute("SELECT fetched_at = '2026-12-08T00:00:00Z', raw_facts -> 'tags' FROM place_sources "
                    "WHERE source = 'osm' AND source_id = 'node/1001'")
        on_time, tags = cur.fetchone()
        assert on_time and "note" not in tags and "contact:person" not in tags


def test_osm_tags_that_name_or_reach_a_person_are_dropped():
    dropped = ("email", "contact:email", "contact:mobile", "operator", "description", "description:sw")
    kept = ("name", "phone", "contact:phone", "website", "operator:type", "opening_hours")
    assert set(osm.venue_tags(dict.fromkeys(dropped + kept, "x"))) == set(kept)
