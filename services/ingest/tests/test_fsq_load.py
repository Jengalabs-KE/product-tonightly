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


@pytest.fixture(autouse=True)
def fsq_switched_on(request, db_conn):
    """The source ships paused. Every test but the one about that turns it on, inside the rolled-back transaction."""
    if "ships_paused" in request.node.name:
        return
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = false, opted_out = false WHERE key = 'fsq'")


def test_fsq_source_ships_paused_with_an_open_licence(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("SELECT type, licence_class, paused, opted_out FROM sources WHERE key = 'fsq'")
        assert cur.fetchone() == ("dataset", "open", True, False)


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
    with pytest.raises(RuntimeError, match="'fsq' source is (paused|opted out)"):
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


# Foursquare must not duplicate itself (part fix1) ------------------------------------------------------


def fsq_values(cur, place_id):
    cur.execute("SELECT name, phone FROM places WHERE id = %s", (place_id,))
    return cur.fetchone()


def test_two_records_of_one_venue_in_one_file_make_one_place_with_both_ids(db_conn):
    a = fsq_row(21, "Fixture Twin Grill", tel="+254 700 000 211")
    b = fsq_row(22, "Fixture Twin Grill", dlat=0.0002, tel="+254 700 000 222")
    plan = fsq.plan_matches([a, b], [], [], [a, b])
    report, _ = fsq.load_fsq(db_conn, [b, a], NAIROBI, VERSION)
    assert (report.new, report.twins, report.unsure) == (1, 1, 0)
    counts = fsq.dry_run_counts([a, b], plan)
    assert (counts["new"], counts["twins"]) == (report.new, report.twins)  # the dry run agrees
    with db_conn.cursor() as cur:
        place = fsq_link(cur, "fx-21")
        assert count_places(cur, "Fixture Twin Grill") == 1 and fsq_link(cur, "fx-22") == place
        first = fsq_values(cur, place)
    # A rerun, in the other order and with a new file version, adds nothing and does not flip the values.
    for version, order in (("file-2", [a, b]), ("file-3", [b, a])):
        again, _ = fsq.load_fsq(db_conn, order, NAIROBI, version)
        assert (again.new, again.matched, again.refreshed, again.unsure) == (0, 0, 2, 0)
        with db_conn.cursor() as cur:
            assert count_places(cur, "Fixture Twin Grill") == 1 and fsq_values(cur, place) == first


def test_a_second_record_in_a_later_file_joins_the_place_foursquare_added(db_conn):
    a = fsq_row(23, "Fixture Late Twin Cafe", labels=("Dining and Drinking > Cafe",))
    fsq.load_fsq(db_conn, [a], NAIROBI, VERSION)
    b = fsq_row(24, "Fixture Late Twin Cafe", dlat=0.0002, labels=("Dining and Drinking > Cafe",))
    report, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, "file-later")
    assert (report.new, report.matched, report.refreshed) == (0, 1, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Late Twin Cafe") == 1
        assert fsq_link(cur, "fx-24") == fsq_link(cur, "fx-23")
    again, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, "file-later-2")
    assert (again.new, again.matched, again.refreshed) == (0, 0, 2)


def test_two_branches_stay_two_places_or_go_to_review_once(db_conn):
    a = fsq_row(25, "Fixture Branch Grill")
    far = fsq_row(26, "Quiet Zebra Lounge", dlat=0.0002, labels=("Nightlife Spot > Lounge",))
    near = fsq_row(27, "Fixture Branch Grill 2", dlat=0.0009)  # about 100 m, another number: not sure
    report, _ = fsq.load_fsq(db_conn, [a, far, near], NAIROBI, VERSION)
    assert (report.new, report.unsure) == (2, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Branch Grill") == 1 and count_places(cur, "Quiet Zebra Lounge") == 1
        assert count_places(cur, "Fixture Branch Grill 2") == 0
        cur.execute("SELECT c.match_id::text FROM candidates c JOIN sources s ON s.id = c.source_id "
                    "WHERE s.key = 'fsq' AND c.evidence ->> 'fsq_id' = 'fx-27'")
        assert cur.fetchone()[0] == fsq_link(cur, "fx-25")  # asked about the place the first record made
        cur.execute("SELECT evidence -> 'possible_place' ->> 'id' FROM candidates "
                    "WHERE evidence ->> 'fsq_id' = 'fx-27'")
        assert cur.fetchone()[0] == fsq_link(cur, "fx-25")  # the new place's id is stored as text
    again, _ = fsq.load_fsq(db_conn, [a, far, near], NAIROBI, "file-2")
    assert (again.new, again.unsure, again.waiting) == (0, 0, 1)


def test_two_records_of_a_removed_place_are_never_revived(db_conn):
    load_places(db_conn, [overture_place("probe-f28", "Fixture Removed Twin Bistro")], VERSION)
    with db_conn.cursor() as cur:
        removed = place_by_overture_id(cur, "probe-f28")
    remove_place(db_conn, removed)
    a, b = fsq_row(28, "Fixture Removed Twin Bistro"), fsq_row(29, "Fixture Removed Twin Bistro")
    report, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, VERSION)
    assert (report.new, report.matched, report.skipped_removed) == (0, 0, 2)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Removed Twin Bistro") == 1
        assert fsq_link(cur, "fx-28") == removed and fsq_link(cur, "fx-29") == removed


def test_a_closed_duplicate_does_not_ask_to_close_a_place_whose_other_record_is_open(db_conn):
    a, b = fsq_row(30, "Fixture Two Record Pub"), fsq_row(31, "Fixture Two Record Pub")
    fsq.load_fsq(db_conn, [a, b], NAIROBI, VERSION)
    closed = replace(b, closed_on="2026-11-30", raw_facts={**b.raw_facts, "date_closed": "2026-11-30"})
    report, _ = fsq.load_fsq(db_conn, [a, closed], NAIROBI, "file-2")
    assert (report.closures, report.closed_twin, report.new) == (0, 1, 0)
    with db_conn.cursor() as cur:
        place = fsq_link(cur, "fx-30")
        cur.execute("SELECT status FROM places WHERE id = %s", (place,))
        assert cur.fetchone()[0] == "unverified"  # nothing closed
        cur.execute("SELECT count(*) FROM candidates WHERE kind = 'venue_change' AND match_id = %s", (place,))
        assert cur.fetchone()[0] == 0
    # If every record is closed, a person is asked once.
    both = [replace(p, closed_on="2026-11-30", raw_facts={**p.raw_facts, "date_closed": "2026-11-30"}) for p in (a, b)]
    last, _ = fsq.load_fsq(db_conn, both, NAIROBI, "file-3")
    assert last.closures == 1


# Twins of a record that is waiting, or of a removed place ------------------------------------------------


def candidate_of(cur, fsq_id):
    cur.execute("SELECT match_id::text, evidence -> 'possible_place' FROM candidates WHERE evidence ->> 'fsq_id' = %s",
                (fsq_id,))
    return cur.fetchall()


def test_a_twin_of_a_waiting_record_never_becomes_a_second_place(db_conn):
    load_places(db_conn, [overture_place("probe-f41", "Fixture Opal Bar")], VERSION)
    a = fsq_row(41, "Fixture Opal Bar Westlands", dlat=0.0017)  # about 190 m from the place: not sure
    b = fsq_row(42, "Fixture Opal Bar Westlands", dlat=0.0020)  # about 33 m from a: the same venue
    first, _ = fsq.load_fsq(db_conn, [a], NAIROBI, VERSION)
    assert (first.unsure, first.new) == (1, 0)
    for version in ("file-2", "file-3"):
        later, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, version)
        assert (later.new, later.matched, later.waiting, later.twin_waiting, later.unsure) == (0, 0, 1, 1, 0)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Opal Bar Westlands") == 0
        assert fsq_link(cur, "fx-42") is None and candidate_of(cur, "fx-42") == []


def test_a_possible_twin_of_a_removed_places_record_goes_to_a_person(db_conn):
    load_places(db_conn, [overture_place("probe-f43", "Fixture Gone Grill")], VERSION)
    with db_conn.cursor() as cur:
        removed = place_by_overture_id(cur, "probe-f43")
    remove_place(db_conn, removed)
    a = fsq_row(43, "Fixture Gone Grill")
    b = fsq_row(44, "Fixture Gone Grill 2", dlat=0.0009)
    report, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, VERSION)
    assert (report.new, report.skipped_removed, report.unsure) == (0, 1, 1)
    with db_conn.cursor() as cur:
        assert count_places(cur, "Fixture Gone Grill 2") == 0
        [(match_id, possible)] = candidate_of(cur, "fx-44")
        assert match_id is None and possible["id"] == removed and possible["removed_or_held"] is True
    again, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, "file-2")
    assert (again.new, again.unsure, again.waiting) == (0, 0, 1)


def test_same_name_records_far_apart_in_one_file_are_not_merged(db_conn):
    a = fsq_row(45, "Fixture Hundred Metre Grill")
    b = fsq_row(46, "Fixture Hundred Metre Grill", dlat=0.001)  # about 110 m
    report, _ = fsq.load_fsq(db_conn, [a, b], NAIROBI, VERSION)
    assert (report.new, report.twins, report.unsure) == (1, 0, 1)
    with db_conn.cursor() as cur:
        assert fsq_link(cur, "fx-46") is None


def test_a_decided_closure_is_not_asked_again(db_conn):
    open_row = fsq_row(47, "Fixture Reopened Pub")
    fsq.load_fsq(db_conn, [open_row], NAIROBI, VERSION)
    closed = replace(open_row, closed_on="2026-11-30",
                     raw_facts={**open_row.raw_facts, "date_closed": "2026-11-30"})
    first, _ = fsq.load_fsq(db_conn, [closed], NAIROBI, "file-2")
    assert first.closures == 1
    with db_conn.cursor() as cur:
        cur.execute("UPDATE verification_queue SET state = 'decided' WHERE candidate_id IN "
                    "(SELECT id FROM candidates WHERE kind = 'venue_change' AND match_id = %s::uuid)",
                    (fsq_link(cur, "fx-47"),))
        assert cur.rowcount == 1
    again, _ = fsq.load_fsq(db_conn, [closed], NAIROBI, "file-3")
    assert again.closures == 0
