"""Partners are told we look at an event "up to hourly": no page is asked for twice within an hour.

A made-up clock runs the re-check job every 15 minutes, as cron does, with a new fetcher each tick.
No real site is contacted."""

from __future__ import annotations

from datetime import datetime, timedelta

from discovery.dedupe import dedupe
from discovery.fetch import FetchError, PoliteFetcher, Response
from discovery.freshness import run_rechecks, weekend_prewarm_due
from discovery.models import Decision, Event, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.scoring import Verdict

from conftest import NOW

HOUR = timedelta(hours=1)
TICK = timedelta(minutes=15)
PAGE = "<p>See you there.</p>"
DOWN = None  # a network error: no answer at all


class Web:
    def __init__(self, pages):
        self.pages = pages  # url -> html, or DOWN
        self.asked: list[tuple[datetime, str]] = []
        self.now = NOW

    def __call__(self, url, headers, timeout):
        if url.endswith("/robots.txt"):
            return Response(url=url, status=404, text="", final_url=url)
        self.asked.append((self.now, url))
        html = self.pages[url]
        if html is DOWN:
            raise FetchError(f"{url}: timed out")
        return Response(url=url, status=200, text=html, content_type="text/html", final_url=url)

    def times(self, url):
        return [t for t, u in self.asked if u == url]

    def too_soon(self):
        out = []
        for url in {u for _, u in self.asked}:
            ts = self.times(url)
            out += [(url, a, b) for a, b in zip(ts, ts[1:]) if b - a < HOUR]
        return out


def add_event(store, key, url, start, last_checked=None, due=None, category="events"):
    link = SourceLink("luma:nairobi", SourceType.TICKETING, "https://t.test/feed.ics", "t", NOW - timedelta(days=1))
    store.seed_source_checks({"luma:nairobi": 0}, NOW)  # Postgres checks the source exists
    ev = Event(id=f"evt_{key}", title=f"Show {key}", start=start, end=None, timezone="Africa/Nairobi",
               category=category, ticket_url=url, sources=[link], first_seen=NOW,
               last_checked=last_checked or NOW - timedelta(days=1))
    cl = dedupe([ev], NOW).clusters[0]
    store.save(cl, Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, due or NOW - timedelta(minutes=1))


def tick(store, web, at):
    web.now = at
    fetcher = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    return run_rechecks(store, fetcher, OptOutList(), at)


def run_ticks(store, web, begin, length):
    at = begin
    while at < begin + length:
        tick(store, web, at)
        at += TICK


def test_a_failing_site_is_asked_at_most_hourly_for_a_week(make_store):
    store = make_store()
    web = Web({"https://down.test/a": DOWN})
    add_event(store, "a", "https://down.test/a", NOW + timedelta(days=2, hours=10))  # a Saturday evening
    run_ticks(store, web, NOW, timedelta(days=7))
    assert web.too_soon() == []
    # and it is still asked: an hour after a failure, not dropped for a day
    ts = web.times("https://down.test/a")
    assert ts[1] - ts[0] == HOUR


def test_the_weekend_check_waits_until_an_hour_after_the_last_look(now):
    thursday = now.replace(hour=12)  # NOW is a Thursday
    ev = Event(id="e", title="x", start=thursday + timedelta(days=2), end=None, timezone="Africa/Nairobi",
               category="events", last_checked=thursday - TICK)
    assert not weekend_prewarm_due(ev, thursday)
    assert weekend_prewarm_due(ev, thursday - TICK + HOUR)  # put off, not dropped


def test_two_events_on_a_failing_page_do_not_add_up(make_store):
    store = make_store()
    url = "https://down.test/events"
    web = Web({url: DOWN})
    add_event(store, "a", url, NOW + timedelta(hours=4))
    add_event(store, "b", url, NOW + timedelta(hours=5), due=NOW + TICK)
    run_ticks(store, web, NOW, timedelta(hours=8))
    assert web.too_soon() == []
