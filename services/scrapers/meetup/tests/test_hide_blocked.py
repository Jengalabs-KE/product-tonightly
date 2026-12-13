"""_hide_blocked: matched in Python (payload is jsonb on Postgres), same URL rules as Store.takedown(url=...)."""

from __future__ import annotations

import json
import os

import pytest
from discovery.optout import OptOutList

from conftest import NOW
from test_records import run_fixtures
from scrape_meetup.job import _hide_blocked
from scrape_meetup.crawl import CrawlOutcome  # noqa: F401  (import check only)

BASE = "https://www.meetup.com/nairobi-example-makers/events/"


class Recording:
    """Wraps a store connection and records every SQL text sent."""

    def __init__(self, inner):
        self.inner = inner
        self.sql: list[str] = []

    def execute(self, sql, params=()):
        self.sql.append(sql)
        return self.inner.execute(sql, params)

    def __getattr__(self, name):
        return getattr(self.inner, name)


class Report:
    pass


def _set_link(store, url: str) -> str:
    """Point one stored item's only links at `url` (made-up data); return its id."""
    row = store.db.execute("select id, payload from discovery_items limit 1").fetchone()
    p = json.loads(row["payload"]) if isinstance(row["payload"], (str, bytes)) else row["payload"]
    p["ticket_url"] = url
    p["website"] = None
    p["sources"] = [{"url": url}]
    store.db.execute("update discovery_items set payload=? where id=?", (json.dumps(p), row["id"]))
    return row["id"]


def _state(store, item_id):
    return store.db.execute("select visibility from discovery_items where id=?", (item_id,)).fetchone()["visibility"]


def _hide(store, optout, pages, dry_run=False):
    _hide_blocked(Report(), {"blocked_pages": pages}, store, optout, NOW, dry_run)


@pytest.fixture
def filled(store, optout):
    run_fixtures(store, optout)
    return store


def test_hide_blocked_sends_no_like_on_payload(filled, optout):
    iid = _set_link(filled, BASE + "12")
    rec = Recording(filled.db)
    filled.db = rec
    _hide(filled, optout, [BASE + "12"])
    assert not any(" like " in s.lower() and "payload" in s.lower() for s in rec.sql)
    assert _state(filled, iid) == "taken_down"


@pytest.mark.parametrize("stored,read", [(BASE + "12", BASE + "12/"), (BASE + "12/", BASE + "12")])
def test_trailing_slash_difference_still_hides(filled, optout, stored, read):
    iid = _set_link(filled, stored)
    _hide(filled, optout, [read])
    assert _state(filled, iid) == "taken_down"


def test_case_difference_in_host_still_hides(filled, optout):
    iid = _set_link(filled, BASE + "12")
    _hide(filled, optout, ["https://WWW.Meetup.com/nairobi-example-makers/events/12"])
    assert _state(filled, iid) == "taken_down"


def test_event_12_does_not_hide_event_123(filled, optout):
    iid = _set_link(filled, BASE + "123")
    _hide(filled, optout, [BASE + "12"])
    assert _state(filled, iid) != "taken_down"


def test_blocked_page_with_nothing_stored_adds_no_takedown_or_optout(filled, optout):
    before = filled.db.execute("select count(*) as n from discovery_history").fetchone()["n"]
    _hide(filled, optout, [BASE + "999999"])
    after = filled.db.execute("select count(*) as n from discovery_history").fetchone()["n"]
    assert after == before
    assert not optout.url_blocked(BASE + "999999")


def test_dry_run_changes_nothing(filled, optout):
    iid = _set_link(filled, BASE + "12")
    _hide(filled, optout, [BASE + "12"], dry_run=True)
    assert _state(filled, iid) != "taken_down"
    assert not optout.url_blocked(BASE + "12")


@pytest.mark.skipif(not os.environ.get("DISCOVERY_TEST_DATABASE_URL"),
                    reason="set DISCOVERY_TEST_DATABASE_URL to run the organiser path on Postgres")
def test_organiser_path_on_postgres_hides_stored_event_without_error(optout):
    from discovery.db import connect_postgres
    from discovery.store import Store

    from test_records import READERS_NAME, visible

    conn = connect_postgres(os.environ["DISCOVERY_TEST_DATABASE_URL"])
    conn.no_commit = True
    store = Store(conn=conn)
    try:
        run_fixtures(store, optout)
        store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser", organiser=READERS_NAME)
        again = run_fixtures(store, optout)
        assert again.ran
        assert visible(store)["Saturday Book Swap"] == "taken_down"
    finally:
        conn.raw.rollback()
        conn.close()
