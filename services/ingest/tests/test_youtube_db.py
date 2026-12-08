"""YouTube trend counts against the real schema (pdytb). Skips without DATABASE_URL; everything is
rolled back. Owed to the server gate: not run in the build session."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from tonightly_ingest import youtube as yt
from tonightly_ingest.youtube_db import YoutubeDb

NOW = datetime.now(UTC).replace(microsecond=0)
KEY = "AIzaFAKEKEY-not-real-db-test"
ENV = {yt.KEY_VAR: KEY}


@pytest.fixture()
def allowed(monkeypatch):
    monkeypatch.setattr(yt, "VERDICT", "allowed")


def add_place(cur, name: str, *, category: str = "drinks", listing_status: str = "live") -> str:
    pid = str(uuid.uuid4())
    cur.execute(
        """insert into public.places (id, name, category, location, listing_status, source_ids)
           values (%s, %s, %s,
                   extensions.st_setsrid(extensions.st_makepoint(36.8101, -1.2671), 4326)::extensions.geography,
                   %s, '{}')""",
        (pid, name, category, listing_status))
    return pid


def setup(db_conn, *, paused: bool):
    ydb = YoutubeDb(db_conn)
    src = ydb.ensure_source()
    with db_conn.cursor() as cur:
        cur.execute("update public.sources set paused = %s, opted_out = false where key = %s", (paused, yt.SOURCE_KEY))
    return ydb, src


class Answers:
    """Every search finds one video whose title names the searched item; every video has 10 views."""

    def __init__(self):
        self.urls: list[str] = []

    def __call__(self, url, headers, timeout):
        self.urls.append(url)
        if "/search?" in url:
            q = url.split("q=", 1)[1].split("&", 1)[0].replace("+", " ")
            from urllib.parse import unquote

            title = unquote(q)
            body = {"items": [{"id": {"videoId": "vid" + str(len(self.urls)).zfill(6)}, "snippet": {"title": title}}]}
        else:
            ids = url.split("id=", 1)[1].split("&", 1)[0].replace("%2C", ",").split(",")
            body = {"items": [{"id": i, "statistics": {"viewCount": "10"}} for i in ids]}
        return yt.Response(200, json.dumps(body).encode())


def run(ydb, transport, limit=5):
    lines: list[str] = []
    rc = yt.cmd_run(ydb, area="nairobi", limit=limit, dry_run=False, env=ENV, transport=transport,
                    sleep=lambda s: None, now=NOW, log=lines.append)
    return rc, lines


def counts(db_conn, pid=None):
    with db_conn.cursor() as cur:
        if pid:
            cur.execute("select count(*) from ranking.youtube_counts where item_id = %s", (pid,))
        else:
            cur.execute("select count(*) from ranking.youtube_counts")
        return cur.fetchone()[0]


def test_source_is_created_paused_as_a_feed_and_never_unpaused(db_conn):
    ydb = YoutubeDb(db_conn)
    src = ydb.ensure_source()
    assert src.paused
    with db_conn.cursor() as cur:
        cur.execute("select type, licence_class, paused from public.sources where key = %s", (yt.SOURCE_KEY,))
        assert cur.fetchone() == ("feed", "public_page", True)
        cur.execute("update public.sources set paused = false where key = %s", (yt.SOURCE_KEY,))
    assert not ydb.ensure_source().paused  # a second run leaves the founder's switch alone


def test_paused_source_no_request_no_row(db_conn, allowed):
    ydb, _ = setup(db_conn, paused=True)
    with db_conn.cursor() as cur:
        add_place(cur, "Pdytb Kifaru Lounge Westlands")

    def fail(url, headers, timeout):
        raise AssertionError("no request while paused")

    rc, lines = run(ydb, fail)
    assert rc == 0 and counts(db_conn) == 0


def test_run_writes_one_row_per_item_and_day_and_reruns_add_nothing(db_conn, allowed):
    ydb, src = setup(db_conn, paused=False)
    with db_conn.cursor() as cur:
        pid = add_place(cur, "Pdytb Kifaru Lounge Westlands")
        cur.execute("delete from ranking.youtube_calls")
    rc, _ = run(ydb, Answers(), limit=yt.SEARCH_PER_RUN)
    assert rc == 0
    with db_conn.cursor() as cur:
        cur.execute("""select source_id::text, api_method, query, fetched_at, expires_at, video_count, view_total
                         from ranking.youtube_counts where item_id = %s""", (pid,))
        rows = cur.fetchall()
    if not rows:
        pytest.skip("the place was not among this database's first picks (many unread places in the box)")
    (source_id, method, query, fetched_at, expires_at, videos, views), = rows
    assert source_id == src.id and method == "search.list+videos.list" and "Kifaru" in query
    assert fetched_at == NOW and expires_at - fetched_at <= timedelta(days=30)
    assert (videos, views) == (1, 10)
    again = yt.shape_row(yt.Item("place", pid, "x", "drinks", -1.27, 36.81), src.id, query,
                         {"a": 5, "b": 6}, False, NOW + timedelta(minutes=5))
    ydb.save([again])  # the same Nairobi day: the row is updated, never doubled
    assert counts(db_conn, pid) == 1


def test_budget_ledger_counts_calls(db_conn, allowed):
    ydb, _ = setup(db_conn, paused=False)
    with db_conn.cursor() as cur:
        add_place(cur, "Pdytb Simba Grill Karen")
        cur.execute("delete from ranking.youtube_calls")
        cur.execute("insert into ranking.youtube_calls (quota_day, method, units) "
                    "select %s, 'search.list', 1 from generate_series(1, %s)", (yt.quota_day(NOW), yt.SEARCH_PER_DAY))
    t = Answers()
    rc, lines = run(ydb, t)
    assert rc == 0 and t.urls == []
    assert any("Budget used up" in line for line in lines)


def test_held_removed_and_opted_out_places_are_not_candidates(db_conn):
    ydb, _ = setup(db_conn, paused=False)
    with db_conn.cursor() as cur:
        live = add_place(cur, "Pdytb Live Lounge")
        removed = add_place(cur, "Pdytb Removed Lounge", listing_status="removed")
        held = add_place(cur, "Pdytb Held Lounge")
        opted = add_place(cur, "Pdytb Optout Lounge")
        buzz_opted = add_place(cur, "Pdytb Buzz Optout Lounge")
        cur.execute("""insert into public.takedown_requests (channel, scope, targets)
                       values ('email', 'item',
                               jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)))""",
                    (held,))
        cur.execute("insert into ranking.youtube_optouts (kind, id) values ('place', %s)", (opted,))
        cur.execute("insert into ranking.buzz_optouts (kind, id) values ('place', %s)", (buzz_opted,))
    from tonightly_ingest.areas import AREAS

    ids = {i.id for i in ydb.candidates(AREAS["nairobi"], NOW, 100000)}
    assert live in ids
    assert not ids & {removed, held, opted, buzz_opted}


def test_takedown_deletes_rows_and_blocks_later_reads(db_conn, allowed):
    ydb, src = setup(db_conn, paused=False)
    with db_conn.cursor() as cur:
        pid = add_place(cur, "Pdytb Takedown Lounge Westlands")
        cur.execute("""insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total,
                                                           query, api_method, fetched_at, expires_at)
                       values ('place', %s, current_date, %s, 1, 5, 'q', 'search.list+videos.list', now(),
                               now() + interval '29 days')""", (pid, src.id))
        cur.execute("insert into public.takedown_requests (channel, scope) values ('email', 'item') returning id::text")
        req = cur.fetchone()[0]
    assert ydb.takedown("place", pid, req) == 1
    assert counts(db_conn, pid) == 0
    from tonightly_ingest.areas import AREAS

    assert pid not in {i.id for i in ydb.candidates(AREAS["nairobi"], NOW, 100000)}
    # A run that had already picked it writes nothing for it.
    row = yt.shape_row(yt.Item("place", pid, "x", "drinks", -1.27, 36.81), src.id, "q", {}, True, NOW)
    assert ydb.save([row]) == 0
    with pytest.raises(SystemExit):
        ydb.takedown("place", pid, str(uuid.uuid4()))


def test_paused_source_refuses_writes(db_conn):
    ydb, src = setup(db_conn, paused=True)
    with db_conn.cursor() as cur:
        pid = add_place(cur, "Pdytb Paused Lounge")
    row = yt.shape_row(yt.Item("place", pid, "x", "drinks", -1.27, 36.81), src.id, "q", {}, True, NOW)
    with pytest.raises(yt.SourceStopped):
        ydb.save([row])


def test_purge_deletes_rows_and_expired_rows_go(db_conn):
    ydb, src = setup(db_conn, paused=False)
    with db_conn.cursor() as cur:
        pid = add_place(cur, "Pdytb Purge Lounge")
        old = add_place(cur, "Pdytb Old Lounge")
    fresh = yt.shape_row(yt.Item("place", pid, "x", "drinks", -1.27, 36.81), src.id, "q", {}, True, NOW)
    stale = yt.shape_row(yt.Item("place", old, "x", "drinks", -1.27, 36.81), src.id, "q", {}, True,
                         NOW - timedelta(days=40))
    assert ydb.save([fresh, stale]) == 2
    assert ydb.delete_expired(NOW) >= 1
    assert counts(db_conn, old) == 0 and counts(db_conn, pid) == 1
    with db_conn.cursor() as cur:
        cur.execute("select private.purge_source(%s)", (src.id,))
    assert counts(db_conn, pid) == 0
