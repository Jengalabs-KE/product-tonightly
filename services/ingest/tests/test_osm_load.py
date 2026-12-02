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


# Check c1, findings A and chain rule ---------------------------------------------------------------


def _overture_place(db_conn, name, lat, ov_id, website=None):
    """One live Overture place, written straight to the database (the fixture holds only a few)."""
    with db_conn.cursor() as cur:
        cur.execute("SELECT id, licence_class FROM sources WHERE key = 'overture'")
        src = cur.fetchone()
        cur.execute(
            "INSERT INTO places (name, category, location, website, status, source_ids, first_seen, last_seen) "
            "VALUES (%s, 'food', extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography, "
            "%s, 'unverified', jsonb_build_object('overture', %s::text), now(), now()) RETURNING id::text",
            (name, 36.82, lat, website, ov_id))
        place_id = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, "
            "raw_facts) "
            "VALUES (%s, 'overture', %s, 'CDLA-Permissive-2.0', 'Overture Maps Foundation', now(), 'r', '{}'::jsonb)",
            (place_id, ov_id))
    return place_id, src


def _osm_venue(osm_id, name, lat, website=None, brand=False):
    tags = {"amenity": "restaurant", "name": name, **({"brand": name} if brand else {})}
    return osm.OsmPlace(
        osm_id=osm_id, name=name, category="food", subcategory="restaurant", lng=36.82, lat=lat,
        address=None, locality=None, country="KE", phone=None, website=website, instagram=None, hours=None,
        status="unverified", licence="ODbL-1.0", attribution="© OpenStreetMap contributors (ODbL 1.0)",
        raw_facts={"version": "v", "osm_type": "node", "matched_tag": "amenity", "tags": tags,
                   "url": f"https://www.openstreetmap.org/{osm_id}"},
    )


def test_unsure_twin_of_a_removed_place_is_skipped_but_not_pinned(db_conn):
    """Finding A: a different branch 421 m from a removed "Java House" is not swallowed for good."""
    removed, _ = _overture_place(db_conn, "Java House", -1.28, "probe-o2")
    remove_place(db_conn, removed)
    branch = _osm_venue("node/7002", "Java House", -1.28 + 0.0038)  # ~420 m: same name, unsure grade
    report, _ = osm.load_osm(db_conn, [branch], NAIROBI, "v")
    assert (report.new, report.skipped_removed) == (0, 1)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_external_ids WHERE external_id = 'node/7002'")
        assert cur.fetchone()[0] == 0  # not pinned to the removed row
        assert count_places(cur, "Java House") == 1


def test_unsure_twin_of_a_held_place_is_not_merged_after_the_hold_is_lifted(db_conn):
    """Finding A: "Chicken Inn Yaya Centre" 180 m from a held "Chicken Inn" goes to review, never merged."""
    held, _ = _overture_place(db_conn, "Chicken Inn", -1.28, "probe-o3")
    with db_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours') RETURNING id", (held,))
        req = cur.fetchone()[0]
    branch = _osm_venue("node/7003", "Chicken Inn Yaya Centre", -1.28 + 0.0016)
    report, _ = osm.load_osm(db_conn, [branch], NAIROBI, "v")
    assert (report.new, report.skipped_removed) == (0, 1)
    with db_conn.cursor() as cur:
        cur.execute("DELETE FROM takedown_requests WHERE id = %s", (req,))  # the hold is lifted
    report, _ = osm.load_osm(db_conn, [branch], NAIROBI, "v")
    assert (report.refreshed, report.matched) == (0, 0)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s AND source = 'osm'", (held,))
        assert cur.fetchone()[0] == 0  # nothing from the other branch is filed on "Chicken Inn"


def test_chain_branch_with_brand_site_is_not_merged_on_a_later_run(db_conn):
    """Chain rule: on a later run, joined branches still make the site a chain's, so no contact proof."""
    site = "https://www.kfc.co.ke"
    _overture_place(db_conn, "KFC", -1.30, "probe-k2", website=site)  # joined already, 2.5 km away
    sarit, _ = _overture_place(db_conn, "KFC Sarit Centre", -1.28, "probe-k3", website=site)
    first = _osm_venue("node/8002", "KFC", -1.30, website=site)
    osm.load_osm(db_conn, [first], NAIROBI, "v")  # run 1: joins "KFC" by name
    third = _osm_venue("node/8003", "KFC", -1.28 + 0.002, website=site)  # 220 m from Sarit Centre
    report, result = osm.load_osm(db_conn, [first, third], NAIROBI, "v")
    assert report.matched == 0 and not result.matched
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s AND source = 'osm'", (sarit,))
        assert cur.fetchone()[0] == 0
