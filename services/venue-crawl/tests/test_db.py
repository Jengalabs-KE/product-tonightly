"""Database tests (server gate). Need VENUE_CRAWL_TEST_DATABASE_URL: a database built from
supabase/migrations, with this part's migration applied. Every test rolls back."""

from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path

import pytest
from conftest import SITES

from venue_crawl import load, sites
from venue_crawl.facts import Facts, MenuItem

pytestmark = pytest.mark.postgres
MIGRATION = Path(__file__).resolve().parents[3] / "supabase" / "migrations" / "20261209122000_pdven_venue_site_source.sql"
NOW = datetime(2026, 12, 9, 6, 0, tzinfo=UTC)
SITE = sites.load(SITES).sites[0]
PAGE = SITE.pages[0]
FULL = Facts(hours={"0": ["11:00-22:00"]}, items=[MenuItem("Kachumbari", "Grill", 25050, "KES")])


@pytest.fixture()
def conn():
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("VENUE_CRAWL_TEST_DATABASE_URL")
    if not url:
        pytest.skip("VENUE_CRAWL_TEST_DATABASE_URL not set")
    c = psycopg.connect(url)
    try:
        with c.cursor() as cur:  # this part's migration, inside the rolled-back transaction, if not applied yet
            cur.execute("SELECT 1 FROM sources WHERE key = 'venue_site'")
            if cur.fetchone() is None:
                cur.execute(MIGRATION.read_text())
        yield c
    finally:
        c.rollback()
        c.close()


def place(cur, name="Jiko Fixture Kitchen", website="https://jiko.example/"):
    cur.execute("SELECT set_config('tonightly.source', 'staff', true)")
    cur.execute("INSERT INTO places (name, category, location, status, source_ids, website) VALUES "
                "(%s, 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography,"
                " 'open', '{}', %s) RETURNING id::text", (name, website))
    return cur.fetchone()[0]


def switch(cur, paused=False, opted_out=False):
    cur.execute("UPDATE sources SET paused = %s, opted_out = %s WHERE key = 'venue_site'", (paused, opted_out))


def test_db_the_source_row_starts_paused(conn):
    src = load.source(conn)
    assert src is not None and src.paused


def test_db_write_then_takedown(conn):
    with conn.cursor() as cur:
        pid = place(cur)
        switch(cur)
    w = load.write(conn, SITE, PAGE, FULL, "hash-1", NOW)
    assert w.outcome == "written" and w.menu_items == 1
    with conn.cursor() as cur:
        cur.execute("SELECT hours FROM places WHERE id = %s", (pid,))
        assert cur.fetchone()[0] == {"0": ["11:00-22:00"]}
        cur.execute("SELECT v.licence_class FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s AND s.key = 'venue_site'", (pid,))
        assert {r[0] for r in cur.fetchall()} == {"public_page"}
        cur.execute("SELECT source_id, attribution FROM place_sources WHERE place_id = %s AND source = 'venue_site'", (pid,))
        assert cur.fetchone() == ("https://jiko.example/menu", "Jiko Fixture Kitchen (https://jiko.example)")
    counts = load.takedown_host(conn, "jiko.example")
    assert counts["menus"] == 1 and counts["source_rows"] == 1
    with conn.cursor() as cur:
        cur.execute("SELECT hours FROM places WHERE id = %s", (pid,))
        assert cur.fetchone()[0] is None


def test_db_a_venue_claim_is_never_replaced(conn):
    with conn.cursor() as cur:
        pid = place(cur)
        switch(cur)
        cur.execute("SELECT id FROM sources WHERE licence_class = 'venue' LIMIT 1")
        venue_src = cur.fetchone()
        if venue_src is None:
            pytest.skip("no venue-class source row in this database")
        cur.execute("INSERT INTO place_field_values (place_id, field, value, source_id, licence_class) "
                    "VALUES (%s, 'hours', %s::jsonb, %s, 'venue')", (pid, '{"0": ["08:00-09:00"]}', venue_src[0]))
        cur.execute("SELECT private.recompute_place_fields(%s::uuid)", (pid,))
    load.write(conn, SITE, PAGE, FULL, "hash-1", NOW)
    with conn.cursor() as cur:
        cur.execute("SELECT hours FROM places WHERE id = %s", (pid,))
        assert cur.fetchone()[0] == {"0": ["08:00-09:00"]}


def test_db_paused_source_writes_nothing(conn):
    with conn.cursor() as cur:
        place(cur)
        switch(cur, paused=True)
    with pytest.raises(load.SourceOff):
        load.write(conn, SITE, PAGE, FULL, "hash-1", NOW)


def test_db_a_place_under_takedown_is_not_updated(conn):
    with conn.cursor() as cur:
        pid = place(cur)
        switch(cur)
        cur.execute("INSERT INTO takedown_requests (channel, scope, targets, due_at, state) VALUES "
                    "('email', 'item', %s::jsonb, now() + interval '1 day', 'received')",
                    (f'[{{"table": "places", "id": "{pid}"}}]',))
    assert load.write(conn, SITE, PAGE, FULL, "hash-1", NOW).outcome == "taken_down"


def test_db_two_places_on_one_site_go_to_review(conn):
    with conn.cursor() as cur:
        place(cur)
        place(cur, website="https://www.jiko.example/branch")
        switch(cur)
    assert load.write(conn, SITE, PAGE, FULL, "hash-1", NOW).outcome == "review"
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM candidates WHERE fields ->> 'type' = 'venue_site_match'")
        assert cur.fetchone()[0] == 1


def test_db_a_recorded_host_opt_out_is_read_back(conn):
    load.record_optout(conn, "https://www.OptedOut.example/")
    got = load.read_optouts(conn)
    assert ("domains", "optedout.example") in got


def test_db_the_admin_consoles_url_and_venue_opt_outs_are_read(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT private.admin_add_optout('jiko.example/menu', 'url', NULL)")
        cur.execute("SELECT private.admin_add_optout('some venue', 'venue', NULL)")
        cur.execute("SELECT private.admin_add_optout('somehandle', 'handle', NULL)")
    got = load.read_optouts(conn)
    assert ("urls", "jiko.example/menu") in got and ("venues", "some venue") in got
    assert not any("somehandle" in v for _, v in got)


def test_db_fewer_days_never_replace_the_stored_week(conn):
    with conn.cursor() as cur:
        place(cur)
        switch(cur)
    hours_page = next(p for p in SITE.pages if p.kind == "hours")
    week = Facts(hours={str(d): ["10:00-22:00"] for d in range(7)})
    assert load.write(conn, SITE, hours_page, week, "h1", NOW).hours
    two = Facts(hours={"0": ["11:00-22:00"], "1": ["11:00-22:00"]})
    assert load.write(conn, SITE, PAGE, two, "h2", NOW).outcome == "hours_held"
    assert load.write(conn, SITE, hours_page, two, "h3", NOW).outcome == "hours_held"
    with conn.cursor() as cur:
        cur.execute("SELECT hours FROM places WHERE website = 'https://jiko.example/'")
        assert len(cur.fetchone()[0]) == 7
        cur.execute("SELECT count(*) FROM candidates WHERE fields ->> 'type' = 'venue_site_hours'")
        assert cur.fetchone()[0] == 1
