"""Loads Overture then OSM fixtures into the local database inside a transaction, then rolls back."""

from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import osm
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]
FIXTURE = Path(__file__).parent / "fixtures" / "osm_overpass_sample.json"


def osm_places():
    elements, version = osm.read_elements(FIXTURE)
    return list(osm.shape(elements, NAIROBI, version)), version


def place_of(cur, osm_id):
    cur.execute("SELECT place_id FROM place_sources WHERE source = 'osm' AND source_id = %s", (osm_id,))
    row = cur.fetchone()
    return row and row[0]


def test_osm_joins_overture_one_record_per_venue(src_con, db_conn):
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    places, version = osm_places()
    report, _ = osm.load_osm(db_conn, places, NAIROBI, version)
    assert (report.loaded, report.matched, report.new, report.unsure) == (7, 3, 2, 2)

    with db_conn.cursor() as cur:
        # A venue in both sources is one record with both sources kept.
        bar = place_of(cur, "node/1001")
        cur.execute(
            "SELECT source, licence, attribution FROM place_sources WHERE place_id = %s ORDER BY source", (bar,))
        assert cur.fetchall() == [
            ("osm", "ODbL-1.0", "© OpenStreetMap contributors (ODbL 1.0)"),
            ("overture", "CDLA-Permissive-2.0", "Overture Maps Foundation"),
        ]
        cur.execute("SELECT count(*) FROM places WHERE name = 'Fixture Rooftop Bar'")
        assert cur.fetchone()[0] == 1
        cur.execute("SELECT source_ids, hours ->> '4', instagram FROM places WHERE id = %s", (bar,))
        source_ids, friday, instagram = cur.fetchone()
        assert source_ids == {"overture": "fixture-01"}  # Overture reloads still name their own source
        assert friday == '["16:00-02:00"]'  # hours come from OSM
        assert instagram == "https://www.instagram.com/fixture_rooftop"
        # Each source's value is kept per field; the shown one is marked current.
        cur.execute(
            "SELECT s.key, v.value #>> '{}', v.is_current "
            "FROM place_field_values v JOIN sources s ON s.id = v.source_id "
            "WHERE v.place_id = %s AND v.field = 'name' ORDER BY s.key", (bar,))
        assert cur.fetchall() == [("osm", "Fixture Rooftop Bar", False), ("overture", "Fixture Rooftop Bar", True)]
        cur.execute(
            "SELECT s.key FROM place_field_values v JOIN sources s ON s.id = v.source_id "
            "WHERE v.place_id = %s AND v.field = 'hours' AND v.is_current", (bar,))
        assert cur.fetchone()[0] == "osm"
        cur.execute("SELECT external_id FROM place_external_ids WHERE place_id = %s AND system = 'osm'", (bar,))
        assert cur.fetchone()[0] == "node/1001"

        # Near-name match keeps Overture's name, adds OSM's address.
        grill = place_of(cur, "way/2002")
        cur.execute("SELECT name, source_ids ->> 'overture' FROM places WHERE id = %s", (grill,))
        assert cur.fetchone() == ("Fixture Grill House", "fixture-02")

        # Same name 2 km apart stays two venues; the OSM one is new, from OSM alone.
        cur.execute("SELECT count(*) FROM places WHERE name = 'Fixture Dance Club'")
        assert cur.fetchone()[0] == 2
        club = place_of(cur, "node/1003")
        cur.execute("SELECT source_ids, category, status FROM places WHERE id = %s", (club,))
        assert cur.fetchone() == ({"osm": "node/1003"}, "nightlife", "unverified")
        cur.execute(
            "SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
            "WHERE v.place_id = %s AND s.key = 'osm' AND v.is_current", (club,))
        assert cur.fetchone()[0] >= 4

        # Unsure matches go to the review list, not merged and not published.
        for osm_id in ("node/1004", "node/1006"):
            assert place_of(cur, osm_id) is None
        cur.execute(
            "SELECT c.evidence ->> 'osm_id', c.decision, c.match_id IS NOT NULL, q.reason_codes, q.state "
            "FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
            "JOIN sources s ON s.id = c.source_id AND s.key = 'osm' ORDER BY 1")
        rows = cur.fetchall()
        assert [(r[0], r[1], r[2], r[4]) for r in rows] == [
            ("node/1004", "queued", True, "open"), ("node/1006", "queued", True, "open")]
        assert "closure" in rows[1][3]
        cur.execute("SELECT count(*) FROM places WHERE name = 'Fixture City Hotel'")
        assert cur.fetchone()[0] == 1

    # A second run refreshes in place: no new places, no second review entry.
    cur = db_conn.cursor()
    cur.execute("SELECT count(*) FROM places")
    before = cur.fetchone()[0]
    report2, _ = osm.load_osm(db_conn, places, NAIROBI, "2026-12-02T00:00:00Z")
    assert (report2.refreshed, report2.matched, report2.new, report2.unsure, report2.waiting) == (5, 0, 0, 0, 2)
    cur.execute("SELECT count(*) FROM places")
    assert cur.fetchone()[0] == before
    cur.execute("SELECT count(*) FROM candidates c JOIN sources s ON s.id = c.source_id AND s.key = 'osm'")
    assert cur.fetchone()[0] == 2
    cur.execute("SELECT release FROM place_sources WHERE source = 'osm' AND source_id = 'node/1001'")
    assert cur.fetchone()[0] == "2026-12-02T00:00:00Z"

    # Overture reloads after the join still work and keep each source's values apart.
    db_conn.execute("SELECT set_config('tonightly.source', 'overture', true)")
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release-2"), "fixture-release-2")
    cur.execute(
        "SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
        "WHERE s.key = 'osm' AND v.place_id = %s AND v.field = 'website'", (place_of(cur, "node/1001"),))
    assert cur.fetchone()[0] == 0  # Overture's website is not filed under OSM


def test_closed_osm_venue_alone_loads_as_closed(db_conn):
    places, version = osm_places()
    cinema = [p for p in places if p.osm_id == "node/1005"]
    report, _ = osm.load_osm(db_conn, cinema, NAIROBI, version)
    assert (report.new, report.matched) == (1, 0)
    with db_conn.cursor() as cur:
        cur.execute("SELECT status FROM places WHERE id = %s", (place_of(cur, "node/1005"),))
        assert cur.fetchone()[0] == "closed_permanently"


def remove_place(db_conn, place_id):
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.admin_remove_listing('places', %s::uuid, 'test_takedown')", (place_id,))


def test_takedown_stays_removed_after_next_osm_run(src_con, db_conn):
    """Review round 1, finding 1: removing a venue must hold across OSM reruns."""
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    places, version = osm_places()
    osm.load_osm(db_conn, places, NAIROBI, version)
    with db_conn.cursor() as cur:
        joined, only_osm = place_of(cur, "node/1001"), place_of(cur, "node/1003")
    remove_place(db_conn, str(joined))
    remove_place(db_conn, str(only_osm))
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM places")
        before = cur.fetchone()[0]

    report, _ = osm.load_osm(db_conn, places, NAIROBI, "2026-12-03T00:00:00Z")

    assert (report.new, report.matched, report.skipped_removed) == (0, 0, 2)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM places")
        assert cur.fetchone()[0] == before
        cur.execute("SELECT listing_status FROM places WHERE id = ANY(%s::uuid[])", ([str(joined), str(only_osm)],))
        assert [r[0] for r in cur.fetchall()] == ["removed", "removed"]
        cur.execute(
            "SELECT external_id, place_id::text FROM place_external_ids WHERE system = 'osm' "
            "AND external_id IN ('node/1001', 'node/1003') ORDER BY 1")
        assert cur.fetchall() == [("node/1001", str(joined)), ("node/1003", str(only_osm))]
        cur.execute("SELECT count(*) FROM place_sources WHERE source = 'osm' AND place_id = ANY(%s::uuid[])",
                    ([str(joined), str(only_osm)],))
        assert cur.fetchone()[0] == 0  # nothing is filled back in


def test_open_takedown_hold_blocks_osm_refresh(db_conn):
    places, version = osm_places()
    club = [p for p in places if p.osm_id == "node/1003"]
    osm.load_osm(db_conn, club, NAIROBI, version)
    with db_conn.cursor() as cur:
        place_id = place_of(cur, "node/1003")
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours')", (place_id,))
    report, _ = osm.load_osm(db_conn, club, NAIROBI, "2026-12-03T00:00:00Z")
    assert (report.skipped_removed, report.refreshed, report.new) == (1, 0, 0)


# Review round 2 ---------------------------------------------------------------------------------


def count_places(cur, name):
    cur.execute("SELECT count(*) FROM places WHERE name = %s", (name,))
    return cur.fetchone()[0]


def test_removed_overture_place_is_not_resurrected_by_first_osm_run(src_con, db_conn):
    """Finding 1 (a): remove the rooftop bar's Overture place, then the first OSM run."""
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    with db_conn.cursor() as cur:
        cur.execute("SELECT id::text FROM places WHERE source_ids ->> 'overture' = 'fixture-01'")
        removed = cur.fetchone()[0]
    remove_place(db_conn, removed)
    places, version = osm_places()

    report, _ = osm.load_osm(db_conn, places, NAIROBI, version)

    assert report.skipped_removed == 1
    assert report.new == 2  # not 3: the rooftop bar did not come back
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Rooftop Bar") == 1
        cur.execute("SELECT listing_status FROM places WHERE name = 'Fixture Rooftop Bar'")
        assert cur.fetchone()[0] == "removed"
        # The OSM ID now sits on the removed row, so later runs skip it by ID.
        cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'osm' AND external_id = 'node/1001'")
        assert cur.fetchone()[0] == removed
        cur.execute("SELECT count(*) FROM place_sources WHERE source = 'osm' AND place_id = %s", (removed,))
        assert cur.fetchone()[0] == 0
    again, _ = osm.load_osm(db_conn, places, NAIROBI, "2026-12-03T00:00:00Z")
    assert (again.new, again.matched, again.skipped_removed) == (0, 0, 1)


def test_removed_osm_place_is_not_resurrected_under_a_new_osm_id(db_conn):
    """Finding 1 (b): a removed OSM-only venue comes back as a new OSM ID (node redrawn as a way)."""
    places, version = osm_places()
    club = [p for p in places if p.osm_id == "node/1003"]
    osm.load_osm(db_conn, club, NAIROBI, version)
    with db_conn.cursor() as cur:
        removed = str(place_of(cur, "node/1003"))
    remove_place(db_conn, removed)

    redrawn = [replace(club[0], osm_id="way/9003")]
    report, _ = osm.load_osm(db_conn, redrawn, NAIROBI, version)

    assert (report.new, report.skipped_removed) == (0, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Dance Club") == 1
        cur.execute("SELECT place_id::text FROM place_external_ids WHERE external_id = 'way/9003'")
        assert cur.fetchone()[0] == removed


def test_osm_twin_of_a_held_place_adds_nothing(src_con, db_conn):
    """Finding 4: a place under an open takedown is not a target for OSM values."""
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    with db_conn.cursor() as cur:
        cur.execute("SELECT id::text FROM places WHERE source_ids ->> 'overture' = 'fixture-01'")
        held = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours')", (held,))
    places, version = osm_places()
    report, _ = osm.load_osm(db_conn, places, NAIROBI, version)
    assert report.new == 2 and report.skipped_removed == 1
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'osm'", (held,))
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s AND source = 'osm'", (held,))
        assert cur.fetchone()[0] == 0
        assert count_places(cur, "Fixture Rooftop Bar") == 1


def test_paused_osm_source_stops_the_load(db_conn):
    """Finding 5: a purged (paused) source is not loaded again by the next run."""
    places, version = osm_places()
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = true WHERE key = 'osm'")
    with pytest.raises(RuntimeError, match="paused or opted out"):
        osm.load_osm(db_conn, places, NAIROBI, version)


# Review round 3 ---------------------------------------------------------------------------------


def _osm_place(osm_id, name, lng, lat, **kw):
    places, _ = osm_places()
    return replace(places[0], osm_id=osm_id, name=name, lng=lng, lat=lat, **kw)


def test_unsure_twin_of_removed_place_goes_to_review_and_is_not_pinned(src_con, db_conn):
    """Check finding A: the other branch is queued, naming the removed place; no ID is pinned."""
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    with db_conn.cursor() as cur:
        cur.execute("SELECT id::text, name, extensions.st_x(location::extensions.geometry), "
                    "extensions.st_y(location::extensions.geometry) FROM places "
                    "WHERE source_ids ->> 'overture' = 'fixture-01'")
        removed, name, lng, lat = cur.fetchone()
    remove_place(db_conn, removed)
    branch = _osm_place("node/7002", name, lng, lat + 0.0017)  # ~190 m: same name, not a match
    report, result = osm.load_osm(db_conn, [branch], NAIROBI, "v")
    assert (report.skipped_removed, report.unsure, report.new) == (0, 1, 0)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_external_ids WHERE external_id = 'node/7002'")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT match_id, evidence #>> '{possible_place,removed_or_held}' FROM candidates "
                    "WHERE evidence ->> 'osm_id' = 'node/7002'")
        assert cur.fetchone() == (None, "true")
