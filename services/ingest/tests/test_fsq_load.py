"""Foursquare open places into the local database, inside a transaction that is rolled back.

Database tests: they skip without DATABASE_URL. Run them on the server where Docker is.
"""

from dataclasses import replace

import pytest

from tonightly_ingest import fsq, osm
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import PlaceRow

NAIROBI = AREAS["nairobi"]
LAT, LNG = -1.2700, 36.7500  # an empty spot of the box
VERSION = "file-fixture"


def overture_place(oid, name, dlat=0.0, category="food", subcategory="restaurant"):
    return PlaceRow(oid, name, category, subcategory, LNG, round(LAT + dlat, 7), None, None, "KE",
                    None, None, 0.9, "open", "CDLA-Permissive-2.0", "Overture Maps Foundation", {})


def fsq_row(num, name, dlat=0.0, labels=("Dining and Drinking > Restaurant",), closed=None, **extra):
    row = {"fsq_place_id": f"fx-{num}", "name": name, "latitude": round(LAT + dlat, 7), "longitude": LNG,
           "country": "KE", "fsq_category_labels": list(labels), "date_closed": closed, **extra}
    return next(fsq.shape([row], NAIROBI, VERSION))


def place_by_overture_id(cur, oid):
    cur.execute("SELECT id::text FROM places WHERE source_ids ->> 'overture' = %s", (oid,))
    return cur.fetchone()[0]


def fsq_link(cur, fsq_id):
    cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'fsq' AND external_id = %s", (fsq_id,))
    row = cur.fetchone()
    return row and row[0]


def count_places(cur, name):
    cur.execute("SELECT count(*) FROM places WHERE name = %s", (name,))
    return cur.fetchone()[0]


def remove_place(db_conn, place_id):
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.admin_remove_listing('places', %s::uuid, 'test_takedown')", (place_id,))


def test_fsq_source_row_exists_with_open_licence(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("SELECT type, licence_class, paused, opted_out FROM sources WHERE key = 'fsq'")
        assert cur.fetchone() == ("dataset", "open", False, False)


def test_clear_twin_joins_and_adds_no_place(db_conn):
    load_places(db_conn, [overture_place("probe-f1", "Fixture Mama Grill")], VERSION)
    row = fsq_row(1, "Fixture Mama Grill", tel="+254 700 000111", website="https://mama.example.com")
    report, _ = fsq.load_fsq(db_conn, [row], NAIROBI, VERSION)
    assert (report.matched, report.new, report.unsure) == (1, 0, 0)
    with db_conn.cursor() as cur:
        place = place_by_overture_id(cur, "probe-f1")
        assert count_places(cur, "Fixture Mama Grill") == 1
        assert fsq_link(cur, "fx-1") == place
        cur.execute("SELECT licence, attribution FROM place_sources WHERE source = 'fsq' AND source_id = 'fx-1'")
        assert cur.fetchone() == ("Apache-2.0", fsq.ATTRIBUTION)
        cur.execute("SELECT source_ids FROM places WHERE id = %s", (place,))
        assert cur.fetchone()[0] == {"overture": "probe-f1"}  # Overture reloads still name their own source
        cur.execute("SELECT v.field FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'fsq' ORDER BY 1", (place,))
        fields = [r[0] for r in cur.fetchall()]
        assert "phone" in fields and "status" not in fields and "email" not in fields
    again, _ = fsq.load_fsq(db_conn, [row], NAIROBI, "file-second")
    assert (again.refreshed, again.matched, again.new) == (1, 0, 0)


def test_unsure_twin_goes_to_review(db_conn):
    load_places(db_conn, [overture_place("probe-f2", "Fixture Java Grill")], VERSION)
    row = fsq_row(2, "Fixture Java Grill Westlands", dlat=0.00135)  # about 150 m away
    report, _ = fsq.load_fsq(db_conn, [row], NAIROBI, VERSION)
    assert (report.unsure, report.new, report.matched) == (1, 0, 0)
    with db_conn.cursor() as cur:
        cur.execute(
            "SELECT c.match_id::text, q.reason_codes FROM candidates c "
            "JOIN verification_queue q ON q.candidate_id = c.id JOIN sources s ON s.id = c.source_id "
            "WHERE s.key = 'fsq' AND c.evidence ->> 'fsq_id' = 'fx-2'")
        match_id, reasons = cur.fetchone()
        assert match_id == place_by_overture_id(cur, "probe-f2")
        assert "mid_confidence" in reasons
    again, _ = fsq.load_fsq(db_conn, [row], NAIROBI, VERSION)
    assert (again.waiting, again.unsure) == (1, 0)


def test_everyday_row_joins_but_never_creates(db_conn):
    load_places(db_conn, [overture_place("probe-f3", "Fixture Chemist", category="other", subcategory="pharmacy")],
                VERSION)
    labels = ("Health and Medicine > Pharmacy",)
    joins = fsq_row(3, "Fixture Chemist", labels=labels)
    alone = fsq_row(4, "Fixture Hardware", dlat=0.02, labels=("Retail > Hardware Store",))
    report, _ = fsq.load_fsq(db_conn, [joins, alone], NAIROBI, VERSION)
    assert (report.matched, report.new, report.everyday_left) == (1, 0, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Hardware") == 0
        assert fsq_link(cur, "fx-3") == place_by_overture_id(cur, "probe-f3")


def test_new_going_out_venue_is_added_with_its_source(db_conn):
    report, _ = fsq.load_fsq(db_conn, [fsq_row(5, "Fixture Jazz Cellar", labels=("Nightlife Spot > Jazz Club",))],
                             NAIROBI, VERSION)
    assert report.new == 1
    with db_conn.cursor() as cur:
        cur.execute("SELECT status, source_ids, category FROM places WHERE name = 'Fixture Jazz Cellar'")
        assert cur.fetchone() == ("unverified", {"fsq": "fx-5"}, "nightlife")


def test_closed_row_never_creates_and_a_linked_one_goes_to_a_person(db_conn):
    load_places(db_conn, [overture_place("probe-f6", "Fixture Old Tavern", category="drinks", subcategory="pub")],
                VERSION)
    open_row = fsq_row(6, "Fixture Old Tavern", labels=("Dining and Drinking > Bar > Pub",))
    fsq.load_fsq(db_conn, [open_row], NAIROBI, VERSION)
    closed_row = replace(open_row, closed_on="2026-11-30", raw_facts={**open_row.raw_facts,
                                                                       "date_closed": "2026-11-30"})
    never = fsq_row(7, "Fixture Closed Club", dlat=0.03, labels=("Nightlife Spot > Night Club",), closed="2026-10-01")
    report, _ = fsq.load_fsq(db_conn, [closed_row, never], NAIROBI, "file-second")
    assert (report.closures, report.new, report.closed_left) == (1, 0, 1)
    with db_conn.cursor() as cur:
        place = place_by_overture_id(cur, "probe-f6")
        cur.execute("SELECT status FROM places WHERE id = %s", (place,))
        assert cur.fetchone()[0] == "open"  # nothing closed automatically
        cur.execute("SELECT q.reason_codes FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
                    "WHERE c.kind = 'venue_change' AND c.match_id = %s", (place,))
        assert cur.fetchone()[0] == ["closure"]
        assert count_places(cur, "Fixture Closed Club") == 0
    again, _ = fsq.load_fsq(db_conn, [closed_row], NAIROBI, "file-third")
    assert again.closures == 0  # already waiting for a person


def test_removed_place_is_never_revived(db_conn):
    load_places(db_conn, [overture_place("probe-f8", "Fixture Removed Bistro")], VERSION)
    with db_conn.cursor() as cur:
        removed = place_by_overture_id(cur, "probe-f8")
    remove_place(db_conn, removed)
    row = fsq_row(8, "Fixture Removed Bistro")
    report, _ = fsq.load_fsq(db_conn, [row], NAIROBI, VERSION)
    assert (report.new, report.matched, report.skipped_removed) == (0, 0, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Removed Bistro") == 1
        assert fsq_link(cur, "fx-8") == removed
        cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s AND source = 'fsq'", (removed,))
        assert cur.fetchone()[0] == 0
    again, _ = fsq.load_fsq(db_conn, [row], NAIROBI, "file-second")
    assert (again.new, again.skipped_removed) == (0, 1)


def test_held_place_takes_no_fsq_values(db_conn):
    load_places(db_conn, [overture_place("probe-f9", "Fixture Held Diner")], VERSION)
    with db_conn.cursor() as cur:
        held = place_by_overture_id(cur, "probe-f9")
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours')", (held,))
    report, _ = fsq.load_fsq(db_conn, [fsq_row(9, "Fixture Held Diner")], NAIROBI, VERSION)
    assert (report.new, report.skipped_removed) == (0, 1)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'fsq'", (held,))
        assert cur.fetchone()[0] == 0


@pytest.mark.parametrize("flag", ["paused", "opted_out"])
def test_paused_fsq_source_loads_nothing(db_conn, flag):
    with db_conn.cursor() as cur:
        cur.execute(f"UPDATE sources SET {flag} = true WHERE key = 'fsq'")  # noqa: S608 (fixed names)
        cur.execute("SELECT count(*) FROM places")
        before = cur.fetchone()[0]
    with pytest.raises(RuntimeError, match="paused or opted out"):
        fsq.load_fsq(db_conn, [fsq_row(10, "Fixture Paused Cafe")], NAIROBI, VERSION)
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM places")
        assert cur.fetchone()[0] == before


def test_osm_joins_a_place_foursquare_added(db_conn):
    """A place Foursquare added is a target for OpenStreetMap, so OSM does not add it twice."""
    fsq.load_fsq(db_conn, [fsq_row(11, "Fixture Shared Cafe", labels=("Dining and Drinking > Cafe",))],
                 NAIROBI, VERSION)
    el = {"type": "node", "id": 9911, "lat": LAT, "lon": LNG,
          "tags": {"amenity": "cafe", "name": "Fixture Shared Cafe"}}
    report, _ = osm.load_osm(db_conn, list(osm.shape([el], NAIROBI, VERSION)), NAIROBI, VERSION)
    assert (report.matched, report.new) == (1, 0)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Shared Cafe") == 1
