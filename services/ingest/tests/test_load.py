"""Loads the fixture into the local database inside a transaction, then rolls back."""

from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]


def test_load_upserts_and_keeps_first_seen(src_con, db_conn):
    rows = transform(src_con, NAIROBI, "fixture-release")
    counts = load_places(db_conn, rows, "fixture-release")
    assert sum(counts.values()) == 8

    with db_conn.cursor() as cur:
        cur.execute(
            "SELECT p.category, ps.licence, p.first_seen FROM places p "
            "JOIN place_sources ps ON ps.place_id = p.id AND ps.source = 'overture' "
            "WHERE p.source_ids ->> 'overture' = 'fixture-02'"
        )
        category, licence, first_seen = cur.fetchone()
        assert category == "food"
        assert licence == "Apache-2.0, CDLA-Permissive-2.0"

    # Pretend the first load happened yesterday, then load again. The second run must update in
    # place: same row count, first_seen kept from the first load, last_seen moved on.
    db_conn.execute(
        "UPDATE places SET first_seen = first_seen - interval '1 day', last_seen = last_seen - interval '1 day' "
        "WHERE source_ids ->> 'overture' LIKE 'fixture-%'"
    )
    load_places(db_conn, rows, "fixture-release-2")
    with db_conn.cursor() as cur:
        cur.execute(
            "SELECT count(*), bool_and(first_seen = %s - interval '1 day'), bool_and(last_seen > first_seen) "
            "FROM places WHERE source_ids ->> 'overture' LIKE 'fixture-%%'",
            (first_seen,),
        )
        n, first_seen_kept, last_seen_moved = cur.fetchone()
        assert n == 8
        assert first_seen_kept
        assert last_seen_moved
        cur.execute(
            "SELECT release FROM place_sources WHERE source = 'overture' AND source_id = 'fixture-02'"
        )
        assert cur.fetchone()[0] == "fixture-release-2"

    # The map function sees the places, but not the permanently closed one.
    with db_conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM jsonb_array_elements(places_pins(%s, %s, %s, %s)) e "
            "WHERE e ->> 'id' IN (SELECT id::text FROM places WHERE source_ids ->> 'overture' LIKE 'fixture-%%')",
            (NAIROBI.min_lng, NAIROBI.min_lat, NAIROBI.max_lng, NAIROBI.max_lat),
        )
        assert cur.fetchone()[0] == 7
