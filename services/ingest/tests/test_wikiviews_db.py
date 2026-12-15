"""Wikipedia pageviews job against the local database, inside a transaction that is rolled back.
Skipped without DATABASE_URL. No network: the client's transport is fake. All data is made up."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime

import pytest

from tonightly_ingest import wikiviews as wv
from tonightly_ingest.wikiviews_client import Client, Response
from tonightly_ingest.wikiviews_link import Link

ENV = {"INGEST_CONTACT": "https://example.org/plansy-bot"}
NOW = datetime(2026, 12, 8, 2, 0, tzinfo=UTC)
OPEN_ROBOTS = b"User-agent: *\nDisallow:\n"


class Store(wv.PgStore):
    """Commits and rollbacks are no-ops so the fixture rolls everything back at the end."""

    def _commit(self) -> None:
        pass

    def _rollback(self) -> None:
        pass


def fake_client(answers):
    def transport(url, headers):
        if url.endswith("/robots.txt"):
            return Response(200, {}, OPEN_ROBOTS)
        return answers(url)

    return lambda contact: Client(transport=transport, contact=contact, sleep=lambda s: None)


def no_network(contact):
    def transport(url, headers):
        raise AssertionError(f"no request may be made, got {url}")

    return Client(transport=transport, contact=contact, sleep=lambda s: None)


def _place(cur, name: str, lat: float = -1.27, lng: float = 36.81) -> str:
    cur.execute(
        """insert into public.places (name, category, location, listing_status)
           values (%s, 'food',
                   extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography, 'live')
           returning id::text""", (name, lng, lat))
    return cur.fetchone()[0]


def _switch(cur, paused: bool) -> None:
    cur.execute("update public.sources set paused = %s where key = %s", (paused, wv.SOURCE_KEY))


def _item(day: str, views: int, agent: str = "user", article: str = "Pdwpv_Test_Grill"):
    return {"project": "en.wikipedia", "article": article, "granularity": "daily", "timestamp": f"{day}00",
            "access": "all-access", "agent": agent, "views": views}


def test_source_is_created_paused_and_nothing_is_written(db_conn):
    store = Store(db_conn)
    out = wv.cmd_run(store, "nairobi", ENV, make_client=no_network, now=NOW)
    assert out.code == 0 and "paused" in out.message
    with db_conn.cursor() as cur:
        cur.execute("select type, licence_class, paused from public.sources where key = %s", (wv.SOURCE_KEY,))
        assert cur.fetchone() == ("dataset", "open", True)
        cur.execute("select count(*) from ranking.wikipedia_runs")
        assert cur.fetchone()[0] == 0


def test_link_run_rerun_and_takedown(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Grill")
    src = store.get_source()
    store.apply_links([Link("place", pid, "en", "Pdwpv Test Grill", 9_000_001, "geo+name", 20.0, 1.0)], [], src, NOW)

    data = {"items": [_item("20261205", 10), _item("20261206", 11), _item("20261206", 500, agent="spider")]}
    make = fake_client(lambda url: Response(200, {"content-type": "application/json"}, json.dumps(data).encode()))
    out = wv.cmd_run(store, "nairobi", ENV, make_client=make, now=NOW)
    assert out.code == 0
    with db_conn.cursor() as cur:
        cur.execute("""select v.day, v.views, v.api_url, v.source_id::text, v.fetched_at is not null
                         from ranking.wikipedia_views v order by v.day""")
        rows = cur.fetchall()
    assert [(r[0], r[1]) for r in rows] == [(date(2026, 12, 5), 10), (date(2026, 12, 6), 11)]
    assert all("/all-access/user/Pdwpv_Test_Grill/daily/" in r[2] and r[3] == src.id and r[4] for r in rows)

    # checked_through is the newest day the API returned (6 Dec), not the window end (7 Dec).
    with db_conn.cursor() as cur:
        cur.execute("select checked_through from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone()[0] == date(2026, 12, 6)

    # A rerun re-asks the trailing overlap and adds no row: the same days are replaced.
    out = wv.cmd_run(store, "nairobi", ENV, make_client=make, now=NOW)
    assert out.code == 0
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from ranking.wikipedia_views")
        assert cur.fetchone()[0] == 2

    # A 404 moves nothing; a day that loads late is then picked up.
    with db_conn.cursor() as cur:
        cur.execute("update ranking.wikipedia_article_links set checked_through = %s where place_id = %s",
                    (date(2026, 12, 4), pid))
    gone = fake_client(lambda url: Response(404, {"content-type": "application/json"}, b"{}"))
    wv.cmd_run(store, "nairobi", ENV, make_client=gone, now=NOW)
    with db_conn.cursor() as cur:
        cur.execute("select checked_through from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone()[0] == date(2026, 12, 4)
    late = {"items": [_item("20261207", 21)]}
    wv.cmd_run(store, "nairobi", ENV, now=NOW, make_client=fake_client(
        lambda url: Response(200, {"content-type": "application/json"}, json.dumps(late).encode())))
    with db_conn.cursor() as cur:
        cur.execute("select views from ranking.wikipedia_views where day = %s", (date(2026, 12, 7),))
        assert cur.fetchone() == (21,)

    # Takedown: links and views go; the place is never linked again.
    wv.cmd_takedown(store, place=pid)
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from ranking.wikipedia_views")
        assert cur.fetchone()[0] == 0
    res = store.apply_links([Link("place", pid, "en", "Pdwpv Test Grill", 9_000_001, "geo+name", 20.0, 1.0)], [],
                            src, NOW)
    assert res["links_added"] == 0 and res["links_refused_opted_out"] == 1


def test_article_takedown_records_url_opt_out(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Lounge")
    src = store.get_source()
    store.apply_links([Link("place", pid, "sw", "Pdwpv Test Lounge", 9_000_002, "geo+name", 20.0, 1.0)], [], src, NOW)
    wv.cmd_takedown(store, article="https://sw.wikipedia.org/wiki/Pdwpv_Test_Lounge")
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from ranking.wikipedia_article_links where title = 'Pdwpv Test Lounge'")
        assert cur.fetchone()[0] == 0
        cur.execute("select scope from public.source_optouts where pattern = %s",
                    ("https://sw.wikipedia.org/wiki/pdwpv_test_lounge",))
        assert cur.fetchone() == ("url",)


def test_paused_source_refuses_writes(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        pid = _place(cur, "Pdwpv Test Bar")
    src = store.get_source()
    with pytest.raises(wv.Stopped):
        store.apply_links([Link("place", pid, "en", "Pdwpv Test Bar", 9_000_003, "geo+name", 20.0, 1.0)], [], src, NOW)


def test_purge_deletes_links_and_views(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Club")
    src = store.get_source()
    store.apply_links([Link("place", pid, "en", "Pdwpv Test Club", 9_000_004, "geo+name", 20.0, 1.0)], [], src, NOW)
    with db_conn.cursor() as cur:
        cur.execute("select private.purge_source(%s)", (src.id,))
        cur.execute("select count(*) from ranking.wikipedia_article_links where source_id = %s", (src.id,))
        assert cur.fetchone()[0] == 0


def test_held_place_link_is_blocked_and_not_fetched(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Cafe")
    src = store.get_source()
    store.apply_links([Link("place", pid, "en", "Pdwpv Test Cafe", 9_000_005, "geo+name", 20.0, 1.0)], [], src, NOW)
    with db_conn.cursor() as cur:
        cur.execute("""insert into public.takedown_requests (channel, scope, targets, due_at)
                       values ('email', 'item',
                               jsonb_build_array(jsonb_build_object('table', 'places', 'id', %s::text)),
                               now() + interval '1 day')""", (pid,))
    out = wv.cmd_run(store, "nairobi", ENV, make_client=no_network, now=NOW)
    assert out.code == 0
    # pr1d: a takedown hold deletes the place's link (its views go with it), and the link may not be written again.
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone() == (0,)
    got = store.apply_links([Link("place", pid, "en", "Pdwpv Test Cafe", 9_000_005, "geo+name", 20.0, 1.0)], [], src, NOW)
    assert got["links_added"] == 0 and got["links_refused_opted_out"] == 1


def test_ineligible_items_and_status_count_active_links_only(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Lodge")
    src = store.get_source()
    store.apply_links([Link("place", pid, "en", "Pdwpv Test Lodge", 9_000_008, "geo+name", 20.0, 1.0)], [], src, NOW)
    assert ("place", pid) not in store.ineligible_items()
    before = store.status()["links"]
    with db_conn.cursor() as cur:
        cur.execute("update public.places set status = 'closed_permanently' where id = %s", (pid,))
    assert ("place", pid) in store.ineligible_items()
    store.apply_links([], [("place", pid, 9_000_008)], src, NOW)
    after = store.status()["links"]
    assert (after["total"], after["en"], after["items"]) == (before["total"] - 1, before["en"] - 1, before["items"] - 1)
    assert after["inactive"] == before["inactive"] + 1


def test_items_query_runs_and_marks_opted_out(db_conn):
    store = Store(db_conn)
    with db_conn.cursor() as cur:
        pid = _place(cur, "Pdwpv Test Garden")
        cur.execute("insert into ranking.buzz_optouts (kind, id) values ('place', %s)", (pid,))
    from tonightly_ingest.areas import AREAS

    items = {it.id: it for it in store.items(AREAS["nairobi"])}
    assert items[pid].blocked


def test_dropped_link_is_inactive_keeps_its_views_and_is_not_fetched(db_conn):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, "Pdwpv Test Pub")
    src = store.get_source()
    lk = Link("place", pid, "en", "Pdwpv Test Pub", 9_000_006, "geo+name", 20.0, 1.0)
    store.apply_links([lk], [], src, NOW)
    data = {"items": [_item("20261206", 8, article="Pdwpv_Test_Pub")]}
    make = fake_client(lambda url: Response(200, {"content-type": "application/json"}, json.dumps(data).encode()))
    wv.cmd_run(store, "nairobi", ENV, make_client=make, now=NOW)
    res = store.apply_links([], [("place", pid, 9_000_006)], src, NOW)
    assert res["links_dropped"] == 1
    with db_conn.cursor() as cur:
        cur.execute("select active from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone() == (False,)
        cur.execute("select count(*) from ranking.wikipedia_views")
        assert cur.fetchone()[0] == 1  # views kept
    out = wv.cmd_run(store, "nairobi", ENV, make_client=no_network, now=NOW)  # nothing fetched: not active
    assert out.code == 0
    # a later good search finds it again: active again, same row, views still there
    res = store.apply_links([lk], [], src, NOW)
    assert res["links_reactivated"] == 1
    with db_conn.cursor() as cur:
        cur.execute("select active from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone() == (True,)


@pytest.mark.parametrize("title,pattern", [
    ("Pdwpv Opt Grill", "https://en.wikipedia.org/wiki/pdwpv_opt_grill"),
    ("Pdwpv Café Opt", "https://en.wikipedia.org/wiki/pdwpv_caf%c3%a9_opt"),  # percent-encoded
    ("Pdwpv Café Opt", "https://en.wikipedia.org/wiki/pdwpv_café_opt"),  # canonical
])
def test_url_opt_out_added_after_linking_stops_the_fetch(db_conn, title, pattern):
    store = Store(db_conn)
    store.ensure_source()
    with db_conn.cursor() as cur:
        _switch(cur, False)
        pid = _place(cur, title)
    src = store.get_source()
    store.apply_links([Link("place", pid, "en", title, 9_000_007, "geo+name", 20.0, 1.0)], [], src, NOW)
    with db_conn.cursor() as cur:  # what staff do in the admin console, after the link exists
        cur.execute("select private.admin_add_optout(%s, 'url', %s)", (pattern, None))
    out = wv.cmd_run(store, "nairobi", ENV, make_client=no_network, now=NOW)  # no request may be made
    assert out.code == 0
    with db_conn.cursor() as cur:
        cur.execute("select blocked from ranking.wikipedia_article_links where place_id = %s", (pid,))
        assert cur.fetchone() == (True,)
