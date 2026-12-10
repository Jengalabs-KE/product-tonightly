"""venue_events fix round 1 (pdvev): no host without an `allowed` seed line is ever asked anything, by any
path (link check, re-checks, redirects), and this source's pages never leave the seed's host.

Offline: fictional venues on .example hosts in an in-memory web; every URL asked is recorded."""

from __future__ import annotations

import json
from datetime import timedelta
from urllib.parse import urlsplit

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.config import load_city
from discovery.fetch import PoliteFetcher, Response
from discovery.freshness import run_rechecks
from discovery.models import Place
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.pipeline import run
from discovery.store import Store
from discovery.toprecheck import run_top_recheck

from test_venue_events import ROOT, SID, line

UA = "PlansyDiscoveryBot/"


def event_page(title: str, ticket: str | None = None, links: tuple[str, ...] = ()) -> str:
    node = {"@context": "https://schema.org", "@type": "Event", "name": title,
            "startDate": "2026-12-12T19:00:00+03:00",
            "location": {"@type": "Place", "name": "Fictional Venue", "address": "Westlands, Nairobi"}}
    if ticket:
        node["offers"] = {"@type": "Offer", "url": ticket, "price": "1000", "priceCurrency": "KES"}
    anchors = "".join(f'<a href="{u}">more</a>' for u in links)
    return f'<html><head><script type="application/ld+json">{json.dumps(node)}</script></head><body>{anchors}</body></html>'


class Web:
    """An in-memory web. `pages`: url -> (status, body, redirect location). Every robots.txt allows all
    unless listed; anything else is a 404. Every URL asked is recorded, robots.txt included."""

    def __init__(self, pages: dict[str, tuple[int, str, str]]):
        self.pages = pages
        self.urls: list[str] = []

    def __call__(self, url, headers, timeout):
        assert headers.get("User-Agent", "").startswith(UA)
        self.urls.append(url)
        if url in self.pages:
            status, body, loc = self.pages[url]
            return Response(url=url, status=status, text=body, content_type="text/html", final_url=url, location=loc)
        if url.endswith("/robots.txt"):
            return Response(url=url, status=200, text="User-agent: *\nAllow: /\n", content_type="text/plain", final_url=url)
        return Response(url=url, status=404, text="", final_url=url)

    def hosts(self) -> set[str]:
        return {urlsplit(u).hostname or "" for u in self.urls}

    def asked(self, host: str) -> list[str]:
        return [u for u in self.urls if (urlsplit(u).hostname or "").removeprefix("www.") == host]


def setup(now, seeds: list[str], web: Web):
    city = load_city("nairobi", ROOT / "config")
    src = city.source(SID)
    src.options.pop("seeds_file", None)
    src.options["seeds"] = seeds
    optout = OptOutList()
    fetcher = PoliteFetcher(transport=web, optout=optout, min_interval=0, sleep=lambda s: None)
    return city, src, fetcher, optout


# ---------------------------------------------------------------- finding 1: hosts without an allowed line


OTHER_LINES = {
    "refused": line("https://refused-venue.example/events", "Refused Venue", verdict="refused"),
    "ask-founder": line("https://refused-venue.example/events", "Asked Venue", verdict="ask-founder"),
    "stale": line("https://refused-venue.example/events", "Stale Venue", checked="2024-01-02"),
    "undated": "https://refused-venue.example/events | Undated Venue | not checked | allowed",
}


@pytest.mark.parametrize("kind", sorted(OTHER_LINES))
def test_a_ticket_link_to_an_uncleared_venue_is_never_asked_by_the_link_check(now, kind):
    web = Web({"https://ok.example/events": (200, event_page("Fictional Jazz Night", "https://refused-venue.example/tickets/1"), "")})
    city, src, fetcher, optout = setup(now, [line("https://ok.example/events"), OTHER_LINES[kind]], web)
    store = Store(":memory:")
    rep = run(city, SID, store=store, fetcher=fetcher, optout=optout, now=now, data_dir=ROOT, dry_run=False, link_check=True)
    assert web.asked("ok.example"), "the allowed venue is read"
    assert web.asked("refused-venue.example") == []  # not the ticket page, not its robots.txt
    stored = [it for it in store.items(["live", "pending"]) if getattr(it, "ticket_url", None)]
    assert any("refused-venue.example" in it.ticket_url for it in stored), rep.errors  # the link was really there


def test_a_refused_line_wins_over_an_allowed_line_for_the_same_host(now):
    web = Web({"https://both.example/events": (200, event_page("Fictional Night"), "")})
    seeds = [line("https://both.example/events"), line("https://www.both.example/other", "Same Venue", verdict="refused")]
    city, src, fetcher, optout = setup(now, seeds, web)
    adapter = REGISTRY[src.adapter](src, AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=ROOT))
    assert adapter.seeds() == []
    assert any("stricter" in why for _, why in adapter.skipped)
    assert "both.example" in city.held_hosts(ROOT, now.date())


def test_a_broken_seed_line_does_not_crash_the_held_hosts(now):
    city = load_city("nairobi", ROOT / "config")
    city.source(SID).options.update(seeds=["http://[broken | Broken | checked 2026-12-01 | refused", "not a url | X | refused"])
    city.source(SID).options.pop("seeds_file", None)
    assert city.held_hosts(ROOT, now.date()) >= set()


def _stored_event_with_refused_ticket(now) -> Store:
    web = Web({"https://ok.example/events": (200, event_page("Fictional Jazz Night", "https://refused-venue.example/tickets/1"), "")})
    city, src, fetcher, optout = setup(now, [line("https://ok.example/events"), OTHER_LINES["refused"]], web)
    store = Store(":memory:")
    run(city, SID, store=store, fetcher=fetcher, optout=optout, now=now, data_dir=ROOT, dry_run=False, link_check=False)
    assert web.asked("refused-venue.example") == []
    return store


def test_rechecks_in_a_new_process_never_ask_an_uncleared_venue(now):
    """A later process where the adapter never ran: the CLI and the scheduler build the fetcher's held hosts
    from the city config and its seed list (cli._setup, Scheduler.__init__)."""
    store = _stored_event_with_refused_ticket(now)
    city, _, _, _ = setup(now, [line("https://ok.example/events"), OTHER_LINES["refused"]], Web({}))
    web = Web({"https://refused-venue.example/tickets/1": (200, "<html>cancelled</html>", "")})
    fetcher = PoliteFetcher(transport=web, optout=OptOutList(), min_interval=0, sleep=lambda s: None,
                            held_hosts=city.held_hosts(ROOT))
    results = run_rechecks(store, BudgetedFetcher(fetcher, SourceBudget(max_fetches=10)), OptOutList(), now + timedelta(days=30))
    assert results, "the stored event was due"
    assert web.asked("refused-venue.example") == []


def test_the_scheduler_holds_uncleared_venue_hosts(now, tmp_path):
    from discovery.schedule import Scheduler

    city, _, _, _ = setup(now, [line("https://ok.example/events"), OTHER_LINES["refused"]], Web({}))
    fetcher = PoliteFetcher(transport=Web({}), optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    # The scheduler runs on Postgres only: with the SQLite store its writer refuses, after the held hosts
    # are already set (the first thing __init__ does with the fetcher). The Postgres variant is the server's.
    with pytest.raises(RuntimeError, match="Postgres"):
        Scheduler(city, Store(":memory:"), fetcher, OptOutList(), ROOT, tmp_path)
    assert fetcher.is_held("refused-venue.example") and fetcher.is_held("www.refused-venue.example")


def test_the_top_recheck_never_asks_an_uncleared_venue(now):
    city, _, _, _ = setup(now, [OTHER_LINES["ask-founder"]], Web({}))
    web = Web({})
    fetcher = PoliteFetcher(transport=web, optout=OptOutList(), min_interval=0, sleep=lambda s: None,
                            held_hosts=city.held_hosts(ROOT))
    store = Store(":memory:")
    place = Place(id="plc_fict1", name="Asked Venue", category="bar", website="https://refused-venue.example/")
    run_top_recheck(store, fetcher, PageStates(store), OptOutList(), now, [place])
    assert web.asked("refused-venue.example") == []


# ---------------------------------------------------------------- finding 2: redirects stay on the seed's host


def _collect(now, seeds, web):
    city, src, fetcher, optout = setup(now, seeds, web)
    adapter = REGISTRY[src.adapter](src, AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=ROOT))
    return adapter, adapter.collect()


def test_a_seed_page_that_redirects_off_host_asks_nothing_of_the_other_host(now):
    web = Web({"https://hop.example/events": (302, "", "https://elsewhere.example/events"),
               "https://elsewhere.example/robots.txt": (403, "", ""),
               "https://elsewhere.example/events": (403, "", "")})
    adapter, _ = _collect(now, [line("https://hop.example/events")], web)
    assert web.asked("elsewhere.example") == []
    assert "hop.example" not in adapter.stopped_hosts


def test_an_event_page_that_redirects_off_host_asks_nothing_and_the_venue_keeps_going(now):
    seed = "https://hop2.example/events"
    web = Web({seed: (200, event_page("Listing", links=("/events/jazz-night", "/events/salsa-night")), ""),
               "https://hop2.example/events/jazz-night": (302, "", "https://elsewhere.example/tix/1"),
               "https://elsewhere.example/robots.txt": (403, "", ""),
               "https://elsewhere.example/tix/1": (403, "", ""),
               "https://hop2.example/events/salsa-night": (200, event_page("Fictional Salsa Night"), "")})
    adapter, res = _collect(now, [line(seed)], web)
    assert web.asked("elsewhere.example") == []
    assert "https://hop2.example/events/salsa-night" in web.urls  # a second page of the venue is still read
    assert "hop2.example" not in adapter.stopped_hosts


def test_a_redirect_that_stays_on_the_seed_host_is_followed(now):
    web = Web({"https://same.example/events": (301, "", "https://www.same.example/events"),
               "https://www.same.example/events": (200, event_page("Fictional Same Night"), "")})
    adapter, res = _collect(now, [line("https://same.example/events")], web)
    assert "https://www.same.example/events" in web.urls
    assert not [e for e in adapter.errors if "another host" in e]


def test_a_robots_txt_redirect_off_host_is_not_followed_for_this_source(now):
    web = Web({"https://rob.example/robots.txt": (302, "", "https://elsewhere.example/robots.txt"),
               "https://rob.example/events": (200, event_page("Fictional Night"), "")})
    _collect(now, [line("https://rob.example/events")], web)
    assert web.asked("elsewhere.example") == []
    assert "https://rob.example/events" not in web.urls  # robots.txt unreadable: nothing is fetched


def test_other_sources_still_follow_redirects_across_hosts(now):
    web = Web({"https://a.example/page": (302, "", "https://b.example/page"),
               "https://b.example/page": (200, "<html>ok</html>", "")})
    f = PoliteFetcher(transport=web, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    assert f.get("https://a.example/page").final_url == "https://b.example/page"


def test_a_cached_off_host_answer_is_not_handed_to_this_source(now):
    web = Web({"https://c.example/events": (302, "", "https://elsewhere.example/events"),
               "https://elsewhere.example/events": (200, "<html>x</html>", "")})
    f = PoliteFetcher(transport=web, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    f.get("https://c.example/events")  # another source, unrestricted, caches the answer
    asked = len(web.urls)
    with pytest.raises(Exception, match="another host"):
        with f.only_host("c.example"):
            f.get("https://c.example/events")
    assert len(web.urls) == asked
