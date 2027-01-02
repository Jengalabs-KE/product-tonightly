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
MIGRATION = Path(__file__).resolve().parents[3] / "supabase" / "migrations" / "20261212370000_pdven_venue_site_source.sql"
PUBLISH_MIGRATION = MIGRATION.with_name("20261212380000_pdven_hours_publish.sql")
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
            cur.execute(PUBLISH_MIGRATION.read_text())  # create or replace: safe to run again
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


# A venue_site_hours review item: publish writes the hours, reject keeps the old week and is not asked again.

def _held_item(conn, hours_page, two):
    """The stored week, then fewer days from the hours page; returns (place id, candidate id, queue id)."""
    with conn.cursor() as cur:
        pid = place(cur)
        switch(cur)
    week = Facts(hours={str(d): ["10:00-22:00"] for d in range(7)})
    assert load.write(conn, SITE, hours_page, week, "h1", NOW).hours
    assert load.write(conn, SITE, hours_page, two, "h2", NOW).outcome == "hours_held"
    with conn.cursor() as cur:
        cur.execute("SELECT c.id::text, q.id::text FROM candidates c JOIN verification_queue q ON q.candidate_id = c.id "
                    "WHERE c.fields ->> 'type' = 'venue_site_hours'")
        cand, queue = cur.fetchone()
    return pid, cand, queue


def _publish(cur, cand, edits=None):
    cur.execute("SELECT private.admin_publish_candidate(c, %s::jsonb, NULL) FROM candidates c WHERE c.id = %s::uuid",
                (edits, cand))
    return cur.fetchone()[0]


def test_db_publishing_a_hours_review_writes_the_hours_and_the_next_run_queues_nothing(conn):
    hours_page = next(p for p in SITE.pages if p.kind == "hours")
    two = Facts(hours={"0": ["11:00-22:00"], "1": ["11:00-22:00"]})
    pid, cand, queue = _held_item(conn, hours_page, two)
    with conn.cursor() as cur:
        cur.execute("SELECT fields ->> 'place_id' FROM candidates WHERE id = %s::uuid", (cand,))
        assert cur.fetchone()[0] == pid
        assert _publish(cur, cand) == {"table": "places", "id": pid}
        cur.execute("UPDATE verification_queue SET state = 'decided', decision = 'publish' WHERE id = %s::uuid", (queue,))
        cur.execute("SELECT hours FROM places WHERE id = %s::uuid", (pid,))
        assert set(cur.fetchone()[0]) == {"0", "1"}
        cur.execute("SELECT s.key, v.is_current FROM place_field_values v JOIN sources s ON s.id = v.source_id "
                    "WHERE v.place_id = %s::uuid AND v.field = 'hours' AND v.value = %s::jsonb",
                    (pid, '{"0": ["11:00-22:00"], "1": ["11:00-22:00"]}'))
        assert cur.fetchone() == ("venue_site", True)  # the page's own value, not a staff value
    assert load.write(conn, SITE, hours_page, two, "h3", NOW).hours  # same days as stored: written, not queued
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM candidates WHERE fields ->> 'type' = 'venue_site_hours'")
        assert cur.fetchone()[0] == 1


def test_db_publishing_a_hours_review_for_a_removed_or_taken_down_place_is_refused(conn):
    psycopg = pytest.importorskip("psycopg")
    hours_page = next(p for p in SITE.pages if p.kind == "hours")
    two = Facts(hours={"0": ["11:00-22:00"], "1": ["11:00-22:00"]})
    pid, cand, _ = _held_item(conn, hours_page, two)
    with conn.cursor() as cur:
        cur.execute("SELECT set_config('tonightly.source', 'staff', true)")
        cur.execute("UPDATE places SET listing_status = 'removed' WHERE id = %s::uuid", (pid,))
        with pytest.raises(psycopg.errors.ObjectNotInPrerequisiteState):
            _publish(cur, cand)


def test_db_a_rejected_hours_review_is_not_queued_again_until_the_hours_change(conn):
    hours_page = next(p for p in SITE.pages if p.kind == "hours")
    two = Facts(hours={"0": ["11:00-22:00"], "1": ["11:00-22:00"]})
    _, cand, queue = _held_item(conn, hours_page, two)
    with conn.cursor() as cur:
        cur.execute("UPDATE candidates SET decision = 'rejected' WHERE id = %s::uuid", (cand,))
        cur.execute("UPDATE verification_queue SET state = 'decided', decision = 'reject' WHERE id = %s::uuid", (queue,))
    assert load.write(conn, SITE, hours_page, two, "h3", NOW).outcome == "hours_held"
    changed = Facts(hours={"0": ["12:00-22:00"], "1": ["12:00-22:00"]})
    assert load.write(conn, SITE, hours_page, changed, "h4", NOW).outcome == "hours_held"
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM candidates WHERE fields ->> 'type' = 'venue_site_hours'")
        assert cur.fetchone()[0] == 2  # the first one, and one for the changed hours only


def test_db_other_venue_changes_still_publish_as_before(conn):
    with conn.cursor() as cur:
        pid = place(cur)
        switch(cur)
        src = load.source(conn)
        cur.execute("INSERT INTO candidates (kind, fields, evidence, source_id, decision) VALUES "
                    "('venue_change', jsonb_build_object('place_id', %s::text, 'type', 'closure_temporary'), '{}'::jsonb,"
                    " %s::uuid, 'queued') RETURNING id::text", (pid, src.id))
        cand = cur.fetchone()[0]
        out = _publish(cur, cand)
        assert out["table"] == "venue_changes"
        cur.execute("SELECT status FROM places WHERE id = %s::uuid", (pid,))
        assert cur.fetchone()[0] == "closed_temporarily"


def test_db_an_address_nobody_checked_matches_no_place(conn):
    """pxl6r: what this page says is the venue's word only when somebody found the address to be the venue's own."""
    with conn.cursor() as cur:
        pid = place(cur)
        cur.execute("UPDATE place_field_values v SET source_id = s.id FROM sources s "
                    "WHERE v.place_id = %s AND v.field = 'website' AND s.key = 'overture'", (pid,))
        switch(cur)
    assert load.write(conn, SITE, PAGE, FULL, "hash-1", NOW).outcome != "written"
    with conn.cursor() as cur:
        cur.execute("SELECT hours FROM places WHERE id = %s", (pid,))
        assert cur.fetchone()[0] is None
        cur.execute("INSERT INTO place_website_checks (place_id, url, checked_by_kind, how) VALUES (%s, 'https://jiko.example/', 'person', 'a test opened it')", (pid,))
    assert load.write(conn, SITE, PAGE, FULL, "hash-1", NOW).outcome == "written"
