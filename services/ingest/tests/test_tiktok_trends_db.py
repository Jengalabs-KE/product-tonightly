"""TikTok trend counts against the local database, inside a transaction that is rolled back.
Skips itself when DATABASE_URL is not set (the db_conn fixture). Made-up places, events and trend items.

Owed: these were written without a database and have not been run yet (server gate)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import pytest

from tonightly_ingest import tiktok_trends as tt
from tonightly_ingest import tiktok_trends_db as db
from tonightly_ingest.tiktok_trends_client import Response

NOW = datetime.now(UTC)
PAGE = "https://ads.tiktok.com/business/creativecenter/test-page"
PLACE_ID = "00000000-0000-4000-8000-0000000d7a01"
GONE_ID = "00000000-0000-4000-8000-0000000d7a02"
EVENT_ID = "00000000-0000-4000-8000-0000000d7e01"


class NoCommit:
    """The test connection, with commit switched off so the rollback at the end still works."""

    def __init__(self, conn):
        self._conn = conn

    def cursor(self):
        return self._conn.cursor()

    def commit(self):
        pass


def seed(cur):
    point = "extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography"
    cur.execute(
        f"insert into public.places (id, name, category, location, listing_status) values "
        f"(%s, 'Testplace Rooftop Lounge', 'drinks', {point}, 'live'), "
        f"(%s, 'Testplace Gone Garden Bar', 'drinks', {point}, 'removed')",
        (PLACE_ID, 36.79, -1.29, GONE_ID, 36.78, -1.28),
    )
    cur.execute(
        "insert into public.events (id, title, category, starts_at, listing_status, place_id, city_id) "
        "select %s, 'Testplace Jazz Night', 'events', %s, 'live', %s, c.id "
        "from public.cities c where c.slug = 'nairobi'",
        (EVENT_ID, NOW + timedelta(days=3), PLACE_ID),
    )


def made_up_items(_page):
    return [
        {"hashtag": "#TestplaceRooftopLounge", "posts": 420, "rank": 3, "country": "KE",
         "creator": "x", "handle": "@x"},
        {"hashtag": "#testplacejazznightnairobi", "posts": 90, "rank": 12, "country": "KE"},
        {"hashtag": "#testplacegonegardenbar", "posts": 77, "rank": 5, "country": "KE"},
        {"hashtag": "#someonesname", "posts": 9999, "rank": 1, "country": "KE"},
    ]


def transport(url, headers):  # noqa: ANN001
    if url.endswith("/robots.txt"):
        return Response(200, url, {}, "User-agent: *\nAllow: /\n")
    return Response(200, url, {}, "<html></html>")


def no_request(url, headers):  # noqa: ANN001
    raise AssertionError("no request may be made")


def unpause(cur):
    cur.execute("update public.sources set paused = false where key = %s", (db.SOURCE_KEY,))


def go(conn, src, **kw):
    args = dict(source=src, verdict=tt.Verdict("allowed", "yes"), transport=transport, parser=made_up_items,
                load_targets=lambda: db.load_targets(conn), load_blocked_tags=lambda: db.blocked_hashtags(conn),
                write=lambda rows: db.write_rows(conn, rows), pages=[PAGE], sleep=lambda s: None, log=lambda m: None)
    args.update(kw)
    return tt.run_job(**args)


def rows(cur):
    cur.execute("select kind, item_id::text, hashtag, country, page_url, source_id::text, fetched_at is not null "
                "from ranking.tiktok_trend_counts order by hashtag")
    return cur.fetchall()


def test_source_is_created_paused_and_never_unpaused(db_conn):
    conn = NoCommit(db_conn)
    src = db.ensure_source(conn)
    assert src.paused and not src.opted_out
    with db_conn.cursor() as cur:
        cur.execute("select type, licence_class, risk_tier from public.sources where key = %s", (db.SOURCE_KEY,))
        assert cur.fetchone() == ("site", "public_page", 4)
    assert db.ensure_source(conn).paused  # a second run leaves the switch alone


def test_paused_source_makes_no_request_and_refuses_writes(db_conn):
    psycopg = pytest.importorskip("psycopg")
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
    src = db.ensure_source(conn)
    res = go(conn, src, transport=no_request)
    assert res.requests == 0
    with db_conn.cursor() as cur:
        assert rows(cur) == []
        cur.execute("savepoint s")
        with pytest.raises(psycopg.errors.ObjectNotInPrerequisiteState):
            cur.execute(db.UPSERT, ("place", PLACE_ID, "testplacerooftoplounge", "KE", date.today(), 1, 1, PAGE,
                                    src.id, NOW))
        cur.execute("rollback to savepoint s")


def test_run_writes_matched_rows_with_provenance_and_rerun_adds_none(db_conn):
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
        db.ensure_source(conn)
        unpause(cur)
    src = db.get_source(conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        got = rows(cur)
        assert [(r[0], r[2]) for r in got] == [
            ("event", "testplacejazznightnairobi"), ("place", "testplacerooftoplounge")]
        assert all(r[3] == "KE" and r[4] == PAGE and r[5] == src.id and r[6] for r in got)
        go(conn, src)
        assert len(rows(cur)) == 2
        cur.execute("select count(*) from ranking.tiktok_trend_counts where hashtag in "
                    "('testplacegonegardenbar', 'someonesname')")
        assert cur.fetchone()[0] == 0


def test_takedown_removes_rows_and_they_never_come_back(db_conn):
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
        db.ensure_source(conn)
        unpause(cur)
    src = db.get_source(conn)
    go(conn, src)
    res = db.takedown(conn, "place", PLACE_ID, None)
    assert res["deleted"] == 1
    res = db.takedown(conn, "hashtag", "#TestplaceJazzNightNairobi", None)
    assert res["deleted"] == 1
    go(conn, src)
    with db_conn.cursor() as cur:
        assert rows(cur) == []
        # The table refuses them too, whoever writes.
        cur.execute(db.UPSERT, ("place", PLACE_ID, "testplacerooftoplounge", "KE", date.today(), 1, 1, PAGE,
                                src.id, NOW))
        assert rows(cur) == []


def test_buzz_optout_is_honoured(db_conn):
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
        db.ensure_source(conn)
        unpause(cur)
        cur.execute("insert into ranking.buzz_optouts (kind, id, reason) values ('place', %s, 'test')", (PLACE_ID,))
    go(conn, db.get_source(conn))
    with db_conn.cursor() as cur:
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]


def test_purge_deletes_the_source_rows(db_conn):
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
        db.ensure_source(conn)
        unpause(cur)
    src = db.get_source(conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        cur.execute("select private.purge_source(%s::uuid)", (src.id,))
        assert rows(cur) == []
        cur.execute("select paused from public.sources where id = %s", (src.id,))
        assert cur.fetchone()[0] is True


def test_app_roles_have_no_rights(db_conn):
    with db_conn.cursor() as cur:
        for role in ("anon", "authenticated"):
            for table in ("ranking.tiktok_trend_counts", "ranking.tiktok_trend_optouts"):
                cur.execute("select has_table_privilege(%s, %s, 'select')", (role, table))
                assert cur.fetchone()[0] is False


# --- Any kind of venue opt-out is honoured; stored rows go when the item is taken down ----------------

def started(db_conn):
    conn = NoCommit(db_conn)
    with db_conn.cursor() as cur:
        seed(cur)
        db.ensure_source(conn)
        unpause(cur)
    return conn, db.get_source(conn)


def place_blocked(conn, place_id):
    return next(t.blocked for t in db.load_targets(conn) if t.id == place_id)


@pytest.mark.parametrize("sql,args", [
    ("insert into public.source_optouts (pattern, scope) values (%s, 'venue')", ("Testplace  ROOFTOP lounge",)),
    ("insert into public.source_optouts (pattern, scope) values (%s, 'domain')", ("testplace-example.invalid",)),
    ("insert into public.source_optouts (pattern, scope) values (%s, 'handle')", ("testplace_ig",)),
    ("insert into public.discovery_optouts (kind, value) values ('venues', %s)", ("Testplace Rooftop Lounge",)),
    ("insert into public.discovery_optouts (kind, value) values ('domains', %s)", ("testplace-example.invalid",)),
    ("insert into public.discovery_optouts (kind, value) values ('place_ids', %s)", (PLACE_ID,)),
])
def test_every_kind_of_venue_optout_blocks_the_place(db_conn, sql, args):
    conn, src = started(db_conn)
    with db_conn.cursor() as cur:
        cur.execute("update public.places set website = 'https://www.testplace-example.invalid/menu', "
                    "instagram = 'https://instagram.com/testplace_ig' where id = %s", (PLACE_ID,))
        assert place_blocked(conn, PLACE_ID) is False
        cur.execute(sql, args)
    assert place_blocked(conn, PLACE_ID) is True
    go(conn, src)
    with db_conn.cursor() as cur:
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]
        # The row guard refuses it too, whoever writes.
        cur.execute(db.UPSERT, ("place", PLACE_ID, "testplacerooftoplounge", "KE", date.today(), 1, 1, PAGE,
                                src.id, NOW))
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]


def test_optout_by_outside_id_blocks_the_place(db_conn):
    conn, _src = started(db_conn)
    with db_conn.cursor() as cur:
        cur.execute("insert into public.place_external_ids (place_id, system, external_id) "
                    "values (%s, 'osm', 'node/9')", (PLACE_ID,))
        cur.execute("insert into public.source_optouts (pattern, scope) values ('NODE/9', 'venue')")
    assert place_blocked(conn, PLACE_ID) is True


def test_optout_after_rows_exist_deletes_them_and_keeps_others(db_conn):
    conn, src = started(db_conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        assert len(rows(cur)) == 2
        cur.execute("insert into public.source_optouts (pattern, scope) values ('Testplace Rooftop Lounge', 'venue')")
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]


def test_discovery_optout_after_rows_exist_deletes_them(db_conn):
    conn, src = started(db_conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        cur.execute("insert into public.discovery_optouts (kind, value) values ('place_ids', %s)", (PLACE_ID,))
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]


def test_buzz_optout_after_rows_exist_deletes_them(db_conn):
    conn, src = started(db_conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        cur.execute("insert into ranking.buzz_optouts (kind, id, reason) values ('place', %s, 'test')", (PLACE_ID,))
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]


def test_removing_a_place_or_event_deletes_its_rows_only(db_conn):
    conn, src = started(db_conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        cur.execute("update public.events set listing_status = 'removed' where id = %s", (EVENT_ID,))
        assert [r[2] for r in rows(cur)] == ["testplacerooftoplounge"]
        cur.execute("update public.places set listing_status = 'removed' where id = %s", (PLACE_ID,))
        assert rows(cur) == []


def test_takedown_request_deletes_the_covered_rows_only(db_conn):
    conn, src = started(db_conn)
    go(conn, src)
    with db_conn.cursor() as cur:
        cur.execute("insert into public.takedown_requests (channel, scope, targets) values "
                    "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)))",
                    (PLACE_ID,))
        assert [r[2] for r in rows(cur)] == ["testplacejazznightnairobi"]
        # A request opened without targets, then given them, deletes at the update.
        cur.execute("insert into public.takedown_requests (channel, scope) values ('email', 'item') returning id")
        req = cur.fetchone()[0]
        cur.execute("update public.takedown_requests set targets = jsonb_build_array("
                    "jsonb_build_object('table', 'events', 'id', %s::text)) where id = %s", (EVENT_ID, req))
        assert rows(cur) == []
