"""Eventbrite re-checks after review round 1 (pdebr fix1): the off switch, stops on refusals, the call cap,
and merged events still checked on their other source. Offline: a fake API and made-up pages only."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta
from urllib.parse import urlsplit

import pytest

from discovery import freshness
from discovery.adapters.eventbrite import TOKEN_ENV, RecheckRun, recheck_event
from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.clearance import VenueGate
from discovery.config import load_city
from discovery.dedupe import dedupe
from discovery.fetch import PoliteFetcher, Response
from discovery.freshness import run_rechecks
from discovery.models import Decision, Event, EventStatus, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.scoring import Verdict

from conftest import NAIROBI
from test_eventbrite import NOW, SID, TOKEN, Api, NoCalls, body

VENUE_PAGE = "https://fixture-venue.example/events/jazz-night"
CANCELLED_PAGE = "<html><body><h1>Fixture Jazz Night</h1><p>This event has been cancelled.</p></body></html>"
NORMAL_PAGE = "<html><body><h1>Fixture Jazz Night</h1><p>Doors at 7pm.</p></body></html>"


def _city(enabled: bool):
    city = load_city("nairobi")
    src = city.source(SID)
    assert src is not None
    city.sources = [replace(src, enabled=enabled)]
    return city


def _store_event(store, eid="900000000001", merged=False, day=12):
    eb = SourceLink(SID, SourceType.TICKETING, f"https://www.eventbrite.com/e/fixture-tickets-{eid}", "eventbrite-api-facts",
                    NOW - timedelta(days=1), external_id=eid)
    sources = [eb]
    if merged:
        sources.append(SourceLink("venue:fixture-lounge", SourceType.VENUE_WEBSITE, VENUE_PAGE, "jsonld", NOW - timedelta(days=1)))
    store.seed_source_checks({SID: 0}, NOW)
    ev = Event(id=f"evt_eb_{eid}", title=f"Fixture Jazz Night {eid[-2:]}", start=datetime(2026, 12, day, 19, tzinfo=NAIROBI),
               end=None, timezone="Africa/Nairobi", category="music", venue_name="Fixture Lounge",
               ticket_url=eb.url, sources=sources, first_seen=NOW, last_checked=NOW - timedelta(days=1))
    store.save(dedupe([ev], NOW).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, NOW - timedelta(minutes=1))
    return ev


def _hosts(api: Api) -> list[str]:
    return [urlsplit(u).hostname or "" for u, _ in api.calls if not u.endswith("/robots.txt")]


# ---------------------------------------------------------------- finding 1: the off switch


def test_a_disabled_source_makes_no_recheck_call_from_the_cli_fetcher(make_store, monkeypatch):
    """`discovery recheck` builds its fetcher with held_hosts=city.held_hosts() (cli.py _setup)."""
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    _store_event(store)
    city = _city(enabled=False)
    assert "eventbriteapi.com" in city.held_hosts()
    fetcher = PoliteFetcher(transport=NoCalls().get, min_interval=0, sleep=lambda s: None, held_hosts=city.held_hosts())
    results = run_rechecks(store, fetcher, OptOutList(), NOW)
    assert [r.action for r in results] == ["skipped: Eventbrite is switched off (enabled = false in the city config)"]


def test_a_disabled_source_makes_no_recheck_call_from_the_scheduled_tick(make_store, monkeypatch):
    """The tick adds city.held_hosts() to its fetcher and wraps it in a BudgetedFetcher (schedule.py)."""
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    _store_event(store)
    inner = PoliteFetcher(transport=NoCalls().get, min_interval=0, sleep=lambda s: None)
    inner.held_hosts |= _city(enabled=False).held_hosts()
    results = run_rechecks(store, BudgetedFetcher(inner, SourceBudget(max_fetches=10)), OptOutList(), NOW)
    assert results[0].action.startswith("skipped: Eventbrite is switched off")


def test_an_enabled_source_does_not_hold_the_api():
    assert "eventbriteapi.com" not in _city(enabled=True).held_hosts()


# ---------------------------------------------------------------- finding 2: stops and the cap


@pytest.mark.parametrize("status", [401, 403, 429])
def test_a_refusal_stops_later_eventbrite_rechecks_in_the_run(make_store, monkeypatch, status):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    _store_event(store, "900000000001", day=12)
    _store_event(store, "900000000002", day=13)
    api = Api().on("/v3/events/", status=status, headers={"Retry-After": "60"} if status == 429 else {})
    results = run_rechecks(store, api.fetcher(), OptOutList(), NOW)
    assert _hosts(api) == ["www.eventbriteapi.com"]  # exactly one call
    assert results[0].action.startswith("error:")
    assert results[1].action.startswith("skipped: Eventbrite stopped for this run")


class Plain:
    """A fetcher with no pushback rules of its own: the stop must come from the re-check run itself."""

    def __init__(self, status: int, headers: dict | None = None, text: str = "{}"):
        self.status, self.headers, self.text, self.calls = status, headers or {}, text, 0

    def get(self, url, headers=None):
        self.calls += 1
        return Response(url=url, status=self.status, text=self.text, final_url=url, headers=self.headers)


@pytest.mark.parametrize("status", [401, 403, 429])
def test_the_run_flag_stops_on_a_refusal_even_when_the_fetcher_does_not(monkeypatch, status):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    run, f = RecheckRun(), Plain(status)
    items = [_event(f"90000000000{i}") for i in (1, 2, 3)]
    out = [recheck_event(it, f, None, run) for it in items]
    assert f.calls == 1 and out[0].error == f"HTTP {status}"
    assert all(o.skip.startswith("skipped: Eventbrite stopped") for o in out[1:])


@pytest.mark.parametrize("headers", [{"Retry-After": "30"}, {"X-Rate-Limit-Remaining": "0"}])
def test_a_good_reply_with_a_rate_stop_is_read_and_stops_later_calls(monkeypatch, headers):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    from discovery.adapters import eventbrite

    if "X-Rate-Limit-Remaining" in headers and "x-rate-limit-remaining" not in eventbrite.RATE_HEADERS:
        headers = {eventbrite.RATE_HEADERS[0]: "0"}
    run, f = RecheckRun(), Plain(200, {k.lower(): v for k, v in headers.items()}, body("event_cancelled.json"))
    first = recheck_event(_event("900000000001"), f, None, run)
    second = recheck_event(_event("900000000002"), f, None, run)
    assert first.detected == EventStatus.CANCELLED  # this reply still counts
    assert f.calls == 1 and second.skip.startswith("skipped: Eventbrite stopped")


def test_eventbrite_recheck_calls_never_pass_the_cap(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    monkeypatch.setattr(freshness, "RecheckRun", lambda: RecheckRun(max_calls=2))
    store = make_store()
    for i in range(1, 5):
        _store_event(store, f"90000000000{i}", day=10 + i)
    api = Api().on("/v3/events/", text=body("event_cancelled.json"))
    results = run_rechecks(store, api.fetcher(), OptOutList(), NOW)
    assert len(_hosts(api)) == 2
    assert sum(r.action.startswith("skipped: Eventbrite stopped for this run (2 re-check calls") for r in results) == 2


def test_the_default_cap_is_a_small_number():
    assert 1 <= RecheckRun().max_calls <= 100


def _event(eid: str) -> Event:
    return Event(id=f"e{eid}", title="t", start=datetime(2026, 12, 12, 19, tzinfo=NAIROBI), end=None, timezone="Africa/Nairobi",
                 category="music", venue_name="Fixture Lounge",
                 sources=[SourceLink(SID, SourceType.TICKETING, "https://www.eventbrite.com/e/x", "l", NOW, eid)])


# ---------------------------------------------------------------- finding 3: merged events


@pytest.mark.parametrize("why", ["no token", "disabled"])
def test_a_merged_event_is_checked_on_its_other_source_when_eventbrite_is_skipped(make_store, monkeypatch, why):
    if why != "no token":
        monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    ev = _store_event(store, merged=True)
    api = Api().on("fixture-venue.example/events/", text=CANCELLED_PAGE)
    fetcher = PoliteFetcher(transport=api.transport, min_interval=0, sleep=lambda s: None,
                            held_hosts=_city(enabled=why != "disabled").held_hosts())
    results = run_rechecks(store, fetcher, OptOutList(), NOW)
    assert [(r.url, r.action) for r in results] == [(VENUE_PAGE, "cancelled")]
    assert _hosts(api) == ["fixture-venue.example"]  # no eventbrite site, no API call
    assert store.item(ev.id).status == EventStatus.CANCELLED


def test_a_merged_event_is_checked_on_its_other_source_when_eventbrite_errors(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    ev = _store_event(store, merged=True)
    api = Api().on("/v3/events/", status=500).on("fixture-venue.example/events/", text=CANCELLED_PAGE)
    results = run_rechecks(store, api.fetcher(), OptOutList(), NOW)
    assert [(r.url, r.action) for r in results] == [(VENUE_PAGE, "cancelled")]
    assert "www.eventbrite.com" not in _hosts(api) and "fixture-venue.example" in _hosts(api)
    assert store.item(ev.id).status == EventStatus.CANCELLED


def test_a_merged_event_with_a_normal_other_page_stays_scheduled(make_store, monkeypatch):
    store = make_store()
    ev = _store_event(store, merged=True)
    api = Api().on("fixture-venue.example/events/", text=NORMAL_PAGE)
    results = run_rechecks(store, api.fetcher(), OptOutList(), NOW)
    assert [r.action for r in results] == ["unchanged"]
    assert store.item(ev.id).status == ev.status


def test_an_eventbrite_only_event_is_skipped_not_crawled(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    _store_event(store)
    fetcher = PoliteFetcher(transport=NoCalls().get, min_interval=0, sleep=lambda s: None,
                            held_hosts=_city(enabled=False).held_hosts())
    results = run_rechecks(store, fetcher, OptOutList(), NOW)
    assert len(results) == 1 and results[0].action.startswith("skipped") and results[0].url is None


def test_an_eventbrite_source_does_not_clear_a_merged_venue_page(make_store, monkeypatch):
    """The clearance gate looks at the other sources only: an uncleared venue page is not read."""
    store = make_store()
    ev = _store_event(store, merged=True)
    stored = store.item(ev.id)
    stored.sources = [replace(s, source="jsonld:venues") if s.url == VENUE_PAGE else s for s in stored.sources]
    monkeypatch.setattr(store, "due_for_recheck", lambda now: [stored])
    monkeypatch.setattr(store, "items", lambda *a, **kw: [])
    fetcher = PoliteFetcher(transport=NoCalls().get, min_interval=0, sleep=lambda s: None)
    results = run_rechecks(store, fetcher, OptOutList(), NOW, gate=VenueGate())
    assert [r.url for r in results] == [VENUE_PAGE]
    assert results[0].action.startswith("skipped: not cleared")
