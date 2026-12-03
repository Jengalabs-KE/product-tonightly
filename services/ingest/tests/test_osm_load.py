"""Loads Overture then OSM fixtures into the local database inside a transaction, then rolls back."""

from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import osm
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
<<<<<<< HEAD
from tonightly_ingest.overture import PlaceRow, transform
=======
from tonightly_ingest.overture import transform
>>>>>>> origin/main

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
<<<<<<< HEAD


# Final fix (3 Dec): the two majors left open by the targeted check -------------------------------
# Made-up places on an empty spot of the Nairobi box. 0.001 degrees of latitude is about 111 m.

LAT, LNG = -1.2600, 36.7600
M220, M2500, M421, M180, M190 = 0.00198, 0.0225, 0.003786, 0.001619, 0.001709
VERSION = "2026-12-03T00:00:00Z"
KFC_SITE = "https://www.kfc.co.ke"


def overture_place(oid, name, dlat=0.0, *, phone=None, website=None):
    return PlaceRow(oid, name, "food", "fast_food_restaurant", LNG, round(LAT + dlat, 7), None, None, "KE",
                    phone, website, 0.9, "open", "CDLA-Permissive-2.0", "Overture Maps Foundation", {})


def osm_venue(num, name, dlat=0.0, **tags):
    """One OSM node shaped the way a real extract is. No `brand` tag unless the test passes one."""
    el = {"type": "node", "id": num, "lat": round(LAT + dlat, 7), "lon": LNG,
          "tags": {"amenity": "fast_food", "name": name, **tags}}
    return next(osm.shape([el], NAIROBI, VERSION))


def place_by_overture_id(cur, oid):
    cur.execute("SELECT id::text FROM places WHERE source_ids ->> 'overture' = %s", (oid,))
    return cur.fetchone()[0]


def osm_link(cur, osm_id):
    """The place an OSM ID is pinned to (place_external_ids), or None."""
    cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'osm' AND external_id = %s", (osm_id,))
    row = cur.fetchone()
    return row and row[0]


def osm_traces(cur, place_id):
    """How many OSM sources and OSM field values sit on a place."""
    cur.execute("SELECT count(*) FROM place_sources WHERE place_id = %s AND source = 'osm'", (place_id,))
    sources = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                "WHERE v.place_id = %s AND s.key = 'osm'", (place_id,))
    return sources, cur.fetchone()[0]


def review_entries(cur, osm_id):
    cur.execute(
        "SELECT c.match_id::text, c.evidence -> 'possible_place', c.evidence -> 'match', q.state "
        "FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
        "JOIN sources s ON s.id = c.source_id AND s.key = 'osm' WHERE c.evidence ->> 'osm_id' = %s", (osm_id,))
    return cur.fetchall()


def counts(report):
    """The counts of a run that are not zero, without `loaded`."""
    return {k: v for k, v in report.__dict__.items() if v and k != "loaded"}


def test_branch_suffix_with_a_shared_site_is_not_merged(db_conn):
    """Probe p_major_single_run: OSM "KFC" (no brand tag) and Overture "KFC Sarit Centre", 220 m apart,
    the site held once on each side. Never merged: the names do not match."""
    load_places(db_conn, [overture_place("probe-k3", "KFC Sarit Centre", M220, website="kfc.co.ke")], "probe")
    branch = [osm_venue(8001, "KFC", website=KFC_SITE)]

    report, _ = osm.load_osm(db_conn, branch, NAIROBI, VERSION)

    assert counts(report) == {"unsure": 1}
    with db_conn.cursor() as cur:
        sarit = place_by_overture_id(cur, "probe-k3")
        assert place_of(cur, "node/8001") is None and osm_link(cur, "node/8001") is None
        assert osm_traces(cur, sarit) == (0, 0)
        [(match_id, possible, evidence, state)] = review_entries(cur, "node/8001")
        assert (match_id, possible["name"], state) == (sarit, "KFC Sarit Centre", "open")
        assert evidence["shared_contact"] is True and evidence["reason"] == "weak_match"
    again, _ = osm.load_osm(db_conn, branch, NAIROBI, VERSION)
    assert counts(again) == {"waiting": 1}


def test_later_run_does_not_merge_a_new_branch_on_the_chain_site(db_conn):
    """Probe p_major_rerun: two Overture branches hold kfc.co.ke. Run 1 joins OSM "KFC" to Overture "KFC"
    2.5 km away. Run 2 brings a third branch 220 m from "KFC Sarit Centre": it must not be merged into it."""
    load_places(db_conn, [overture_place("probe-k2", "KFC", M2500, website="kfc.co.ke"),
                          overture_place("probe-k3", "KFC Sarit Centre", M220, website="kfc.co.ke")], "probe")
    first = osm_venue(8002, "KFC", M2500, website=KFC_SITE)
    run1, _ = osm.load_osm(db_conn, [first], NAIROBI, VERSION)
    assert counts(run1) == {"matched": 1}

    third = osm_venue(8003, "KFC", website=KFC_SITE)
    run2, _ = osm.load_osm(db_conn, [first, third], NAIROBI, VERSION)

    assert run2.matched == 0 and run2.refreshed == 1
    assert counts(run2) == {"refreshed": 1, "new": 1}  # 220 m and no proof: its own place
    with db_conn.cursor() as cur:
        sarit = place_by_overture_id(cur, "probe-k3")
        assert osm_traces(cur, sarit) == (0, 0)
        assert str(place_of(cur, "node/8002")) == osm_link(cur, "node/8002") == place_by_overture_id(cur, "probe-k2")
        assert osm_link(cur, "node/8003") not in (None, sarit)  # the new place's own ID, from source_ids
        cur.execute("SELECT count(*) FROM places WHERE name LIKE 'KFC%'")
        assert cur.fetchone()[0] == 3


# The run-wide count on its own: these names pass the names-match rule (a spelling variant), so only
# the count over every place and every OSM venue keeps the branches apart.
PHONE = "+254 700 111 222"


def test_unique_phone_joins_a_spelling_variant(db_conn):
    """The control for the two tests below: with the phone held once on each side, the venue is joined."""
    load_places(db_conn, [overture_place("probe-f2", "Fixture Fried Chicken", M220, phone=PHONE)], "probe")
    report, result = osm.load_osm(db_conn, [osm_venue(8102, "Fixture Fryd Chikn", phone=PHONE)], NAIROBI, VERSION)
    assert counts(report) == {"matched": 1}
    assert result.matched[0].contact


def test_phone_held_by_a_joined_place_is_no_proof_on_a_later_run(db_conn):
    load_places(db_conn, [overture_place("probe-f1", "Fixture Fried Chicken", M2500, phone=PHONE),
                          overture_place("probe-f2", "Fixture Fried Chicken", M220, phone=PHONE)], "probe")
    first = osm_venue(8101, "Fixture Fried Chicken", M2500)  # no phone on the OSM side
    run1, _ = osm.load_osm(db_conn, [first], NAIROBI, VERSION)
    assert counts(run1) == {"matched": 1}

    run2, _ = osm.load_osm(db_conn, [first, osm_venue(8102, "Fixture Fryd Chikn", phone=PHONE)], NAIROBI, VERSION)

    assert run2.matched == 0
    with db_conn.cursor() as cur:
        assert osm_traces(cur, place_by_overture_id(cur, "probe-f2")) == (0, 0)


def test_phone_held_by_a_linked_osm_venue_is_no_proof_on_a_later_run(db_conn):
    # Overture gives the far branch another number, so only the OSM side shows the phone is shared.
    load_places(db_conn, [overture_place("probe-f1", "Fixture Fried Chicken", M2500, phone="+254 700 999 888"),
                          overture_place("probe-f2", "Fixture Fried Chicken", M220, phone=PHONE)], "probe")
    first = osm_venue(8101, "Fixture Fried Chicken", M2500, phone=PHONE)
    run1, _ = osm.load_osm(db_conn, [first], NAIROBI, VERSION)
    assert counts(run1) == {"matched": 1}
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM places WHERE phone = %s", (PHONE,))
        assert cur.fetchone()[0] == 1  # the joined place still shows Overture's number

    run2, _ = osm.load_osm(db_conn, [first, osm_venue(8102, "Fixture Fryd Chikn", phone=PHONE)], NAIROBI, VERSION)

    assert run2.matched == 0
    with db_conn.cursor() as cur:
        assert osm_traces(cur, place_by_overture_id(cur, "probe-f2")) == (0, 0)


@pytest.mark.parametrize("dlat", [M421, M190], ids=["421m", "190m"])
def test_unsure_twin_of_removed_place_goes_to_review_and_is_not_pinned(db_conn, dlat):
    """Probe p_swallow_same_name_branch: "Java House" near a removed "Java House" may be another branch.
    It goes to review on the first run and waits there on the next; its OSM ID is never pinned."""
    load_places(db_conn, [overture_place("probe-o2", "Java House")], "probe")
    with db_conn.cursor() as cur:
        removed = place_by_overture_id(cur, "probe-o2")
    remove_place(db_conn, removed)
    branch = [osm_venue(7002, "Java House", dlat)]

    report, _ = osm.load_osm(db_conn, branch, NAIROBI, VERSION)

    assert counts(report) == {"unsure": 1}
    with db_conn.cursor() as cur:
        assert osm_link(cur, "node/7002") is None
        [(match_id, possible, evidence, state)] = review_entries(cur, "node/7002")
        assert match_id is None  # a removed place is no merge target
        assert possible == {"id": removed, "name": "Java House", "removed_or_held": True}
        assert (evidence["reason"], state) == ("weak_match_blocked", "open")

    again, _ = osm.load_osm(db_conn, branch, NAIROBI, "2026-12-04T00:00:00Z")

    assert counts(again) == {"waiting": 1}
    with db_conn.cursor() as cur:
        assert osm_link(cur, "node/7002") is None
        assert len(review_entries(cur, "node/7002")) == 1
        assert count_places(cur, "Java House") == 1
        cur.execute("SELECT listing_status FROM places WHERE id = %s", (removed,))
        assert cur.fetchone()[0] == "removed"


def test_unsure_twin_of_held_place_is_not_merged_after_the_hold_lifts(db_conn):
    """Probe p_swallow_suffix_branch_then_hold_lifted: "Chicken Inn Yaya Centre" 180 m from a held
    "Chicken Inn". Not pinned while held, so not merged once the takedown is rejected."""
    load_places(db_conn, [overture_place("probe-o3", "Chicken Inn")], "probe")
    with db_conn.cursor() as cur:
        held = place_by_overture_id(cur, "probe-o3")
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)), "
            "now() + interval '24 hours') RETURNING id", (held,))
        takedown = cur.fetchone()[0]
    branch = [osm_venue(7003, "Chicken Inn Yaya Centre", M180)]

    report, _ = osm.load_osm(db_conn, branch, NAIROBI, VERSION)

    assert counts(report) == {"unsure": 1}
    with db_conn.cursor() as cur:
        assert osm_link(cur, "node/7003") is None
        [(match_id, possible, evidence, _)] = review_entries(cur, "node/7003")
        assert match_id is None and possible["removed_or_held"] is True
        assert evidence["reason"] == "weak_match_blocked"
        cur.execute("UPDATE takedown_requests SET state = 'rejected', decision_reason = 'test' WHERE id = %s",
                    (takedown,))
        cur.execute("SELECT private.admin_takedown_hold('places', %s::uuid)", (held,))
        assert cur.fetchone()[0] is None  # the hold is lifted

    after, _ = osm.load_osm(db_conn, branch, NAIROBI, "2026-12-04T00:00:00Z")

    assert counts(after) == {"waiting": 1}
    with db_conn.cursor() as cur:
        assert osm_link(cur, "node/7003") is None
        assert osm_traces(cur, held) == (0, 0)
        cur.execute("SELECT name, listing_status FROM places WHERE id = %s", (held,))
        assert cur.fetchone() == ("Chicken Inn", "live")
        assert len(review_entries(cur, "node/7003")) == 1
=======
>>>>>>> origin/main
