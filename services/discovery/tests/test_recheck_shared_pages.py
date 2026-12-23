"""One read of a page serves every item on it, so each item may only take what the page says about itself.

Made-up pages and a made-up clock; no real site is contacted."""

from __future__ import annotations

import json
from datetime import timedelta

from discovery.models import EventStatus

from conftest import NOW
from test_recheck_hourly import Web, add_event, tick, run_ticks

URL = "https://mall.test/events"
A, B, C = NOW + timedelta(hours=10), NOW + timedelta(days=6), NOW + timedelta(days=20)
LATER = NOW + timedelta(days=30)  # not due while the test runs


def node(name, start, status="EventScheduled"):
    out = {"@type": "Event", "name": name, "startDate": start if isinstance(start, str) else start.isoformat()}
    if status:
        out["eventStatus"] = f"https://schema.org/{status}"
    return out


def markup(*nodes, text="<p>See you there.</p>"):
    return f'<script type="application/ld+json">{json.dumps(list(nodes))}</script>{text}'


def status(store, key):
    return store.item(f"evt_{key}").status


def test_one_cancelled_show_does_not_cancel_the_others_on_its_page(make_store):
    store = make_store()
    web = Web({URL: markup(node("Show a", A, "EventCancelled"), node("Show b", B), node("Show c", C))})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B, due=NOW + timedelta(days=1))
    add_event(store, "c", URL, C, due=LATER)
    tick(store, web, NOW)
    assert [status(store, k) for k in "abc"] == [EventStatus.CANCELLED, EventStatus.SCHEDULED, EventStatus.SCHEDULED]
    web.pages[URL] = markup(node("Show b", B), node("Show c", C))  # a has left the page
    run_ticks(store, web, NOW + timedelta(hours=1), timedelta(days=2))
    assert [status(store, k) for k in "abc"] == [EventStatus.CANCELLED, EventStatus.SCHEDULED, EventStatus.SCHEDULED]
    assert [store.get(f"evt_{k}")["visibility"] for k in "bc"] == ["live", "live"]


def test_a_page_with_no_matching_node_leaves_the_status_alone(make_store):
    store = make_store()
    web = Web({URL: markup(node("Another night", A, "EventCancelled"),  # right time, wrong name
                           node("Show a", A + timedelta(days=7), "EventCancelled"))})  # right name, wrong time
    add_event(store, "a", URL, A)
    tick(store, web, NOW)
    assert status(store, "a") == EventStatus.SCHEDULED
    assert store.get("evt_a")["visibility"] == "live"


def test_page_words_are_not_applied_to_a_page_with_several_events(make_store):
    store = make_store()
    web = Web({URL: markup(node("Show a", A), node("Show b", B, status=None),
                           text="<p>This event has been cancelled.</p>")})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B)
    tick(store, web, NOW)
    assert [status(store, k) for k in "ab"] == [EventStatus.SCHEDULED, EventStatus.SCHEDULED]


def test_page_words_do_not_fill_in_for_a_node_that_says_nothing(make_store):
    store = make_store()
    web = Web({URL: markup(node("Show a", A, status=None), node("Show b", B, status=None),
                           text="<p>This event has been cancelled.</p>")})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B)
    tick(store, web, NOW)
    assert [status(store, k) for k in "ab"] == [EventStatus.SCHEDULED, EventStatus.SCHEDULED]


def test_a_borrowed_read_ignores_the_one_node_of_another_show(make_store):
    store = make_store()
    web = Web({URL: markup(node("Show a", A, "EventCancelled"))})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B, due=LATER)
    tick(store, web, NOW)
    assert [status(store, k) for k in "ab"] == [EventStatus.CANCELLED, EventStatus.SCHEDULED]


def test_a_matching_cancelled_node_cancels_at_the_first_read_due_or_not(make_store):
    store = make_store()
    # b's markup gives a local time with no zone, and its name in another spelling
    web = Web({URL: markup(node("Show a", A),  # first on the page, and going ahead
                           node("SHOW  B!", B.replace(tzinfo=None).isoformat(), "EventCancelled"),
                           node("Show c", C, "EventCancelled"))})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B, due=LATER)
    add_event(store, "c", URL, C)
    tick(store, web, NOW)
    assert [status(store, k) for k in "abc"] == [EventStatus.SCHEDULED, EventStatus.CANCELLED, EventStatus.CANCELLED]


def test_a_borrowed_read_takes_the_one_node_that_is_its_own(make_store):
    store = make_store()
    web = Web({URL: markup(node("Show b", B, "EventCancelled"))})
    add_event(store, "a", URL, A)
    add_event(store, "b", URL, B, due=LATER)
    tick(store, web, NOW)
    assert status(store, "b") == EventStatus.CANCELLED
