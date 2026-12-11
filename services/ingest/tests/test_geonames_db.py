"""GeoNames area names against the real schema: the switch trigger, the read policy, and a takedown
that survives the next load. Needs the local database (skips without it); everything rolls back.

    bash services/ingest/bin/run.sh --pytest tests/test_geonames_db.py
"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime

import pytest
from geonames_fixture import ALTERNATES, EXPECTED_NAMES, GEO_DIR, RECORDS, alt_text, dump_text

from tonightly_ingest import geonames

NOW = datetime(2026, 12, 9, 6, 0, tzinfo=UTC)


def rows():
    geo = geonames.load_geo(GEO_DIR)
    recs = geonames.parse_dump(dump_text(RECORDS), min_rows=1)
    return geonames.shape(recs, geonames.parse_alternates(alt_text(ALTERNATES), min_rows=1), geo)


def set_switch(conn, paused=False, opted_out=False):
    conn.execute("UPDATE public.sources SET paused = %s, opted_out = %s WHERE key = 'geonames'", (paused, opted_out))


def visible_as(conn, role):
    conn.execute(f"SET LOCAL ROLE {role}")
    try:
        return {r[0] for r in conn.execute(
            "SELECT external_id || '|' || name_key FROM public.area_names").fetchall()}
    finally:
        conn.execute("RESET ROLE")


def test_the_source_ships_paused(db_conn):
    row = db_conn.execute(
        "SELECT type, licence_class, paused FROM public.sources WHERE key = 'geonames'").fetchone()
    assert row == ("dataset", "open", True)


def test_a_paused_source_cannot_write_area_names(db_conn):
    set_switch(db_conn, paused=True)
    with pytest.raises(RuntimeError, match="stopped"):
        geonames.load(db_conn, rows(), version="v", fetched_at=NOW)
    src = db_conn.execute("SELECT id FROM public.sources WHERE key = 'geonames'").fetchone()[0]
    db_conn.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="paused") as err:
        db_conn.execute(
            "INSERT INTO public.area_names (source_id, external_id, name, name_key, name_kind, feature_code, location,"
            " url, licence, credit, extract_version, fetched_at, facts_hash) VALUES (%s, '1', 'X', 'x', 'name', 'PPL',"
            " 'SRID=4326;POINT(36.8 -1.28)', 'u', 'l', 'c', 'v', now(), 'h')", (src,))
    assert getattr(err.value, "sqlstate", None) == "55000"
    db_conn.execute("ROLLBACK TO SAVEPOINT s")


def test_pausing_after_a_load_hides_every_name_and_refuses_updates(db_conn):
    set_switch(db_conn)
    geonames.load(db_conn, rows(), version="v", fetched_at=NOW)
    assert len(visible_as(db_conn, "anon")) == len(rows())
    set_switch(db_conn, paused=True)
    assert visible_as(db_conn, "anon") == set()
    assert visible_as(db_conn, "authenticated") == set()
    db_conn.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="paused"):
        db_conn.execute("UPDATE public.area_names SET gone_at = now()")
    db_conn.execute("ROLLBACK TO SAVEPOINT s")


def test_a_takedown_hides_at_once_and_survives_the_next_load(db_conn):
    set_switch(db_conn)
    geonames.load(db_conn, rows(), version="v1", fetched_at=NOW)
    geonames.take_down(db_conn, geonameid="100010", name=None, reason="test")
    geonames.take_down(db_conn, geonameid=None, name="Alpha Est", reason="test")
    seen = visible_as(db_conn, "anon")
    assert not any(k.startswith("100010|") or k.endswith("|alpha est") for k in seen)
    report = geonames.load(db_conn, rows(), version="v2", fetched_at=NOW)
    assert report.taken_down == 2
    seen = visible_as(db_conn, "anon")
    assert not any(k.startswith("100010|") or k.endswith("|alpha est") for k in seen)
    assert "100001|alpha estate" in seen


@pytest.mark.parametrize(("taken", "dumped"), [
    ("Alpha Mtaa", "Al\u200bpha Mtaa"),
    ("Alpha Mtaa", "\u0410lpha Mt\u0430a"),
    ("Alpha Mtaa", "\uff21\uff4c\uff50\uff48\uff41\u3000Mtaa"),
    ("Ng'ando", "Ng\u2019ando"),
    ("Alpha-Beta", "Alpha\u2013Beta"),
    ("G\u0129th\u0169rai", "Gi\u0303thu\u0303rai"),
    ("Al\u00adpha Mtaa", "ALPHA MTAA"),
])
def test_a_load_does_not_bring_a_name_back_in_other_characters(db_conn, taken, dumped):
    set_switch(db_conn)
    row = replace(rows()[0], geonameid="950001", name=dumped)
    other = replace(row, geonameid="950002", name="Githurai Ngando Test")
    geonames.take_down(db_conn, geonameid=None, name=taken, reason="test")
    report = geonames.load(db_conn, [row, other], version="v", fetched_at=NOW)
    assert report.taken_down == 1
    assert {k.split("|")[0] for k in visible_as(db_conn, "anon")} == {"950002"}


def test_a_takedown_covers_one_id_one_name_or_one_name_on_one_id(db_conn):
    geonames.take_down(db_conn, geonameid="100001", name=None, reason="test")
    geonames.take_down(db_conn, geonameid=None, name="  BETA   gardens ", reason="test")
    geonames.take_down(db_conn, geonameid="100003", name="Beta East", reason="test")
    kept = geonames.without_taken_down(db_conn, rows())
    keys = {(r.geonameid, r.name) for r in kept}
    assert not any(g == "100001" for g, _ in keys)
    assert ("100002", "Beta Gardens") not in keys
    assert ("100003", "Beta East") not in keys and ("100003", "Béta East") in keys
    assert len(kept) == EXPECTED_NAMES - 4 - 1 - 1


def test_a_vanished_name_is_marked_gone_and_hidden_not_deleted(db_conn):
    set_switch(db_conn)
    all_rows = rows()
    geonames.load(db_conn, all_rows, version="v1", fetched_at=NOW)
    report = geonames.load(db_conn, all_rows[1:], version="v2", fetched_at=NOW)
    assert report.gone == 1
    gone = db_conn.execute(
        "SELECT gone_at IS NOT NULL FROM public.area_names WHERE external_id = %s AND name_key = %s",
        (all_rows[0].geonameid, all_rows[0].name_key)).fetchone()
    assert gone == (True,)
    assert all_rows[0].key not in visible_as(db_conn, "anon")


def test_the_load_writes_no_areas_or_places_row(db_conn):
    set_switch(db_conn)
    before = db_conn.execute(
        "SELECT (SELECT count(*) FROM public.areas), (SELECT max(updated_at) FROM public.areas),"
        " (SELECT count(*) FROM public.places)").fetchone()
    geonames.load(db_conn, rows(), version="v", fetched_at=NOW)
    after = db_conn.execute(
        "SELECT (SELECT count(*) FROM public.areas), (SELECT max(updated_at) FROM public.areas),"
        " (SELECT count(*) FROM public.places)").fetchone()
    assert before == after


@pytest.mark.parametrize("statement", [
    "INSERT INTO public.area_name_takedowns (geonameid, reason) VALUES ('1', 'x')",
    "UPDATE public.area_names SET name = 'changed'",
    "DELETE FROM public.area_name_takedowns",
])
def test_app_users_cannot_write(db_conn, statement):
    db_conn.execute("SAVEPOINT s")
    db_conn.execute("SET LOCAL ROLE authenticated")
    with pytest.raises(Exception, match="permission denied|row-level security"):
        db_conn.execute(statement)
    db_conn.execute("ROLLBACK TO SAVEPOINT s")
