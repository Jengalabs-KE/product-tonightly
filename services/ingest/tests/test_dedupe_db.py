"""The duplicate job against the local database, inside a transaction that is rolled back (ps202).

Skips without DATABASE_URL. Made-up places only, in a corner of the Nairobi box no fixture uses."""

from __future__ import annotations

import json

from tonightly_ingest import dedupe
from tonightly_ingest.areas import BBox

BOX = BBox(min_lng=36.6600, min_lat=-1.4400, max_lng=36.6700, max_lat=-1.4150)  # holds the seed, up to 1.8 km north
LNG, LAT = 36.6650, -1.4350
M = 1 / 111_000


def add(cur, name, north_m, ids, *, status="open", listing="live"):
    cur.execute(
        "INSERT INTO public.places (name, category, location, status, listing_status, source_ids) "
        "VALUES (%s, 'drinks', extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography, "
        "%s, %s, %s::jsonb) RETURNING id::text",
        (name, LNG, LAT + north_m * M, status, listing, json.dumps(ids)),
    )
    return cur.fetchone()[0]


def counts(cur):
    cur.execute(
        "SELECT (SELECT count(*) FROM public.merges), "
        "       (SELECT count(*) FROM public.candidates WHERE evidence ? 'dedupe_pair'), "
        "       (SELECT count(*) FROM public.verification_queue), "
        "       (SELECT count(*) FROM public.places WHERE listing_status = 'hidden')")
    return cur.fetchone()


def seed(cur):
    ids = {
        "ov": add(cur, "Test Dedupe Bar", 0, {"overture": "ps202-db-ov"}),
        "osm": add(cur, "Test Dedupe Bar", 20, {"osm": "node/ps202-db-1"}),
        "osm2": add(cur, "Test Dedupe Bar", 35, {"osm": "node/ps202-db-2"}),
        "j1": add(cur, "Test Dedupe House 1", 600, {"osm": "node/ps202-db-3"}),
        "j2": add(cur, "Test Dedupe House 2", 620, {"osm": "node/ps202-db-4"}),
        "used": add(cur, "Test Dedupe Lounge", 1200, {"osm": "node/ps202-db-5"}),
        "k": add(cur, "Test Dedupe Lounge", 1210, {"overture": "ps202-db-ov2"}),
        "gone": add(cur, "Test Dedupe Pub", 1800, {"osm": "node/ps202-db-6"}, listing="removed"),
        "twin": add(cur, "Test Dedupe Pub", 1810, {"overture": "ps202-db-ov3"}),
    }
    return ids


USER = "00000000-0000-4000-8000-000000020202"


def add_user(cur):
    cur.execute("INSERT INTO auth.users (id, email) VALUES (%s::uuid, 'ps202@example.test')", (USER,))
    cur.execute("INSERT INTO public.users (id, handle, first_name, city_id) "
                "VALUES (%s::uuid, 'test_ps202', 'Test Ps', (SELECT id FROM public.cities WHERE slug = 'nairobi'))",
                (USER,))


def test_dry_run_writes_nothing(db_conn):
    with db_conn.cursor() as cur:
        seed(cur)
        before = counts(cur)
    report = dedupe.run(db_conn, BOX, dry_run=True)
    # osm and osm2 into ov; with nobody using either, the Lounge copy goes into its Overture twin.
    assert report.planned["merge"] == 3 and report.planned["ask"] == 1
    with db_conn.cursor() as cur:
        assert counts(cur) == before


def test_run_merges_asks_once_and_a_second_run_changes_nothing(db_conn):
    with db_conn.cursor() as cur:
        ids = seed(cur)
        # A save on "used": it is kept, and k (the Overture twin) is merged into it.
        add_user(cur)
        cur.execute("INSERT INTO public.saves (user_id, place_id) VALUES (%s::uuid, %s::uuid)", (USER, ids["used"]))
        before = counts(cur)
    report = dedupe.run(db_conn, BOX)
    assert report.failed == []
    with db_conn.cursor() as cur:
        # Three copies end in one kept record, no chain.
        cur.execute("SELECT kept_id::text, merged_id::text, by_staff FROM public.merges WHERE kept_id = %s::uuid "
                    "ORDER BY merged_id", (ids["ov"],))
        rows = cur.fetchall()
        assert {r[1] for r in rows} == {ids["osm"], ids["osm2"]}
        assert all(r[2] is None for r in rows)
        cur.execute("SELECT count(*) FROM public.merges WHERE merged_id = %s::uuid OR kept_id IN (%s::uuid, %s::uuid)",
                    (ids["ov"], ids["osm"], ids["osm2"]))
        assert cur.fetchone()[0] == 0
        # A used record is never hidden.
        cur.execute("SELECT listing_status FROM public.places WHERE id = %s::uuid", (ids["used"],))
        assert cur.fetchone()[0] == "live"
        # Removed places and their twins are left alone.
        cur.execute("SELECT count(*) FROM public.merges WHERE %s::uuid IN (kept_id, merged_id) "
                    "OR %s::uuid IN (kept_id, merged_id)", (ids["gone"], ids["twin"]))
        assert cur.fetchone()[0] == 0
        # Numbered branches go to a person once, with allowed reason codes.
        cur.execute("SELECT q.reason_codes, c.match_id::text FROM public.candidates c "
                    "JOIN public.verification_queue q ON q.candidate_id = c.id "
                    "WHERE c.evidence ->> 'dedupe_pair' = %s", ("|".join(sorted((ids["j1"], ids["j2"]))),))
        asks = cur.fetchall()
        assert len(asks) == 1 and asks[0][0] == ["mid_confidence"]
        after_first = counts(cur)
        assert after_first != before

    second = dedupe.run(db_conn, BOX)
    assert (second.merged, second.asked, second.failed) == (0, 0, [])
    with db_conn.cursor() as cur:
        assert counts(cur) == after_first


def test_a_split_pair_is_not_merged_again(db_conn):
    with db_conn.cursor() as cur:
        a = add(cur, "Test Split Bar", 0, {"overture": "ps202-db-split"})
        b = add(cur, "Test Split Bar", 15, {"osm": "node/ps202-db-split"})
        cur.execute("INSERT INTO public.merges (kind, kept_id, merged_id, undone_at) VALUES ('place', %s, %s, now())",
                    (b, a))
    report = dedupe.run(db_conn, BOX)
    assert report.merged == 0 and report.asked == 0
    assert report.planned.get("left_split_before") == 1


def test_a_place_joined_to_osm_reads_as_both_sources(db_conn):
    # Its source_ids hold only the Overture key; the OSM link is in place_sources and place_external_ids.
    with db_conn.cursor() as cur:
        a = add(cur, "Test Joined Hut", 0, {"overture": "ps202-db-join"})
        add(cur, "Test Joined Hut", 120, {"osm": "node/ps202-db-join2"})
        cur.execute("INSERT INTO public.place_sources (place_id, source, source_id, licence) "
                    "VALUES (%s, 'osm', 'node/ps202-db-join1', 'ODbL-1.0')", (a,))
        cur.execute("INSERT INTO public.place_external_ids (place_id, system, external_id) "
                    "VALUES (%s, 'osm', 'node/ps202-db-join1')", (a,))
    places, _, _ = dedupe.load_places(db_conn, BOX)
    assert {p.venue.key: p.sources for p in places}[a] == {"overture", "osm"}
    plan = dedupe.plan(places)
    assert plan.merges == []
    assert [x.reason for x in plan.asks] == ["same_source_apart"]


def _ask_state(cur, pair, *, state, decision=None, cand_decision="queued", decided_days_ago=0):
    cur.execute("SELECT id FROM public.sources WHERE key = 'staff'")
    src = cur.fetchone()[0]
    cur.execute(
        "INSERT INTO public.candidates (kind, fields, evidence, source_id, decision) "
        "VALUES ('place', '{}'::jsonb, %s::jsonb, %s, %s) RETURNING id",
        (json.dumps({"dedupe_pair": pair}), src, cand_decision))
    cid = cur.fetchone()[0]
    cur.execute(
        "INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by, state, decision, decided_at) "
        "VALUES (%s, ARRAY['mid_confidence'], now() + interval '7 days', %s, %s, "
        "        CASE WHEN %s = 'decided' THEN now() - make_interval(days => %s) END)",
        (cid, state, decision, state, decided_days_ago))


def test_a_pair_is_asked_only_while_open_after_a_reject_or_during_a_hold(db_conn):
    with db_conn.cursor() as cur:
        pairs = {}
        for tag in ("open", "rejected", "held_new", "held_old"):
            a = add(cur, f"Test Ask Rule {tag}", 0, {"osm": f"node/ps202-ask-{tag}-a"})
            b = add(cur, f"Test Ask Rule {tag}", 700 if tag == "open" else 0, {"osm": f"node/ps202-ask-{tag}-b"})
            pairs[tag] = "|".join(sorted((a, b)))
        _ask_state(cur, pairs["open"], state="open")
        _ask_state(cur, pairs["rejected"], state="decided", decision="reject", cand_decision="rejected",
                   decided_days_ago=30)
        _ask_state(cur, pairs["held_new"], state="decided", decision="hold", cand_decision="held", decided_days_ago=2)
        _ask_state(cur, pairs["held_old"], state="decided", decision="hold", cand_decision="held", decided_days_ago=9)
    _places, _split, asked = dedupe.load_places(db_conn, BOX)
    assert pairs["open"] in asked and pairs["rejected"] in asked and pairs["held_new"] in asked
    assert pairs["held_old"] not in asked  # a dropped hold is planned again


def test_the_ask_row_reads_in_the_queue_bench(db_conn):
    with db_conn.cursor() as cur:
        add(cur, "Test Bench Pub 1", 0, {"overture": "ps202-db-bench1"})
        add(cur, "Test Bench Pub 2", 20, {"osm": "node/ps202-db-bench2"})
    dedupe.run(db_conn, BOX)
    with db_conn.cursor() as cur:
        cur.execute("SELECT fields ->> 'name', evidence ->> 'text', evidence ->> 'hide_id' FROM public.candidates "
                    "WHERE evidence ? 'dedupe_pair' AND fields ->> 'name' LIKE 'Test Bench Pub%'")
        name, text, hide = cur.fetchone()
    assert "Test Bench Pub 1" in name and "Test Bench Pub 2" in name
    assert "/places/" in text and hide in text
