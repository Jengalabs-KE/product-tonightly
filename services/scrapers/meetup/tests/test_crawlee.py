"""Crawlee runs as queue and loop only: no proxy, no session pool, no block retry, no HTTP client of its own;
every request goes through PoliteFetcher at least the set gap apart."""

from __future__ import annotations

import asyncio
from dataclasses import replace

import pytest
from crawlee import Request
from crawlee.crawlers import BasicCrawler

from conftest import E1, E4, GROUP, NOW, page, ok
from scrape_meetup.config import ConfigError, load_config, parse_config
from scrape_meetup.crawl import CrawleeHttpRefused, RefusingHttpClient, crawlee_settings, event_links
from scrape_meetup.job import run_job


def test_settings_are_the_safe_ones(committed):
    s = crawlee_settings(committed)
    assert s["proxy_configuration"] is None
    assert s["use_session_pool"] is False
    assert s["retry_on_blocked"] is False
    assert s["max_request_retries"] == 0
    assert s["max_session_rotations"] == 0
    assert s["respect_robots_txt_file"] is False  # the fetcher's RFC 9309 check is the one that counts
    assert s["max_requests_per_crawl"] == committed.max_requests
    c = s["concurrency_settings"]
    assert (c.min_concurrency, c.max_concurrency, c.desired_concurrency) == (1, 1, 1)
    assert isinstance(s["http_client"], RefusingHttpClient)


def test_the_built_crawler_keeps_them(committed):
    crawler = BasicCrawler(**crawlee_settings(committed))
    assert crawler._proxy_configuration is None
    assert crawler._use_session_pool is False
    assert crawler._retry_on_blocked is False
    assert crawler._max_request_retries == 0
    assert crawler._respect_robots_txt_file is False
    assert isinstance(crawler._http_client, RefusingHttpClient)
    assert isinstance(crawler._robots_txt_http_client, RefusingHttpClient)


def test_crawlees_own_http_client_refuses_every_request():
    client = RefusingHttpClient()
    with pytest.raises(CrawleeHttpRefused):
        asyncio.run(client.crawl(Request.from_url(E1)))
    with pytest.raises(CrawleeHttpRefused):
        asyncio.run(client.send_request(E1))
    with pytest.raises(CrawleeHttpRefused):
        client.stream(E1)


def test_every_request_is_at_least_the_gap_apart(said_yes, open_cfg, store, optout, web):
    web.routes[GROUP] = ok(GROUP, page("group-events.html"))
    for u in ("300000001", "300000002", "300000003"):
        url = f"https://www.meetup.com/nairobi-example-makers/events/{u}/"
        web.routes.setdefault(url, ok(url, "<html></html>"))
    cfg = replace(open_cfg, pages=(GROUP, E4), gap_seconds=12.0)
    rep = run_job(cfg, store=store, optout=optout, now=NOW, transport=web.transport, sleep=web.sleep, clock=web.clock)
    assert rep.ran
    times = [t for _, t, _ in web.calls]
    assert len(times) == 6  # robots.txt, the group list, E4 and the group's three event pages
    assert all(b - a >= 12.0 for a, b in zip(times, times[1:]))
    assert len(set(web.urls())) == len(web.urls())  # nothing asked twice


def test_the_request_cap_holds(said_yes, open_cfg, store, optout, web):
    rep = run_job(replace(open_cfg, max_requests=1), store=store, optout=optout, now=NOW,
                  transport=web.transport, sleep=web.sleep, clock=web.clock)
    assert len(web.event_page_calls()) == 1
    assert rep.outcome.requests == 1


def test_only_event_links_on_meetup_are_followed():
    links = event_links(GROUP, page("group-events.html"))
    assert links == [
        "https://www.meetup.com/nairobi-example-makers/events/300000001/",
        "https://www.meetup.com/nairobi-example-makers/events/300000002/",
        "https://www.meetup.com/nairobi-example-makers/events/300000003/",  # its '#comments' part dropped
    ]  # feeds, /n/, profiles and other sites are not followed


@pytest.mark.parametrize("change,needle", [
    ({"crawl": {"gap_seconds": 5}}, "gap_seconds"),
    ({"crawl": {"max_requests": 0}}, "max_requests"),
    ({"crawl": {"max_requests": 1000}}, "max_requests"),
    ({"crawl": {"pages": ["https://example.org/events/1/"]}}, "only https pages on meetup.com"),
    ({"crawl": {"pages": ["http://www.meetup.com/g/events/1/"]}}, "only https pages on meetup.com"),
    ({"crawl": {"pages": ["https://www.meetup.com/find/?location=ke--nairobi"]}}, "no query strings"),
    ({"source": {"id": "jsonld:meetup"}}, "source id"),
    ({"terms": {"verdict": "probably fine"}}, "terms verdict"),
    ({"source": {"enabled": "yes"}}, "enabled"),
])
def test_config_refuses_unsafe_settings(change, needle):
    import tomllib

    from scrape_meetup.config import DEFAULT_CONFIG

    data = tomllib.loads(DEFAULT_CONFIG.read_text())
    for section, values in change.items():
        data[section] = {**data[section], **values}
    with pytest.raises(ConfigError, match=needle):
        parse_config(data)


def test_committed_config_loads():
    cfg = load_config()
    assert cfg.pages == () and cfg.max_requests <= 100 and cfg.gap_seconds >= 10
