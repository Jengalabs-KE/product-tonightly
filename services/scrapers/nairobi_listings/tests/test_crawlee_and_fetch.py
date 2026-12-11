"""Crawlee runs with no proxy, session pool, block retry or HTTP client of its own; every request goes through
discovery's PoliteFetcher at least the site's gap apart; Nairobi Now is read from its feed only."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from urllib.parse import urlsplit

import pytest
from conftest import run, site_result
from discovery.fetch import USER_AGENT, Blocked, PoliteFetcher
from discovery.optout import OptOutList

from scrape_listings.crawl import RefusingHttpClient, crawler_settings, make_crawler
from scrape_listings.fetching import SiteFetcher


def test_crawlee_settings_in_one_place():
    s = crawler_settings(7, 60)
    assert s["proxy_configuration"] is None
    assert s["use_session_pool"] is False
    assert s["retry_on_blocked"] is False
    assert s["max_request_retries"] == 0
    assert s["respect_robots_txt_file"] is False  # PoliteFetcher does robots.txt (RFC 9309, fails closed)
    c = s["concurrency_settings"]
    assert (c.min_concurrency, c.max_concurrency, c.desired_concurrency) == (1, 1, 1)
    assert s["max_requests_per_crawl"] == 7
    assert isinstance(s["http_client"], RefusingHttpClient)


def test_built_crawler_has_no_proxy_session_pool_retry_or_client():
    crawler = make_crawler(5, 60)
    assert crawler._proxy_configuration is None  # noqa: SLF001
    assert crawler._use_session_pool is False  # noqa: SLF001
    assert crawler._retry_on_blocked is False  # noqa: SLF001
    assert crawler._max_request_retries == 0  # noqa: SLF001
    assert isinstance(crawler._http_client, RefusingHttpClient)  # noqa: SLF001


def test_crawlee_http_client_refuses_to_send():
    client = RefusingHttpClient()
    with pytest.raises(RuntimeError):
        asyncio.run(client.send_request("https://www.kenyabuzz.com/events"))


def test_every_request_goes_through_polite_fetcher_with_the_gap(fixture_sites, web, store):
    report = run(fixture_sites, web, store)
    assert all(s.status == "ran" for s in report.sites)
    assert web.calls
    by_host: dict[str, list[float]] = defaultdict(list)
    for url, headers, t in web.calls:
        assert headers.get("User-Agent") == USER_AGENT  # only PoliteFetcher sets this
        assert not any(k.lower() in ("cookie", "authorization", "proxy-authorization") for k in headers)
        by_host[urlsplit(url).netloc].append(t)
    gaps = {s.name: s.gap_seconds for s in fixture_sites}
    assert min(gaps.values()) >= 10
    for host, times in by_host.items():
        for a, b in zip(times, times[1:], strict=False):
            assert b - a >= 10 - 1e-9, (host, times)


def test_request_cap_per_run(fixture_sites, web, store):
    from dataclasses import replace

    capped = [replace(s, max_requests=1) if s.name == "kenyabuzz" else s for s in fixture_sites]
    report = run(capped, web, store)
    assert web.pages_on_host("kenyabuzz.com") == ["https://www.kenyabuzz.com/events"]
    assert site_result(report, "kenyabuzz").found == 1


def test_only_event_links_on_the_same_site_are_followed(fixture_sites, web, store):
    run(fixture_sites, web, store)
    assert web.pages_on_host("kenyabuzz.com") == [
        "https://www.kenyabuzz.com/events", "https://www.kenyabuzz.com/events/sunday-food-market"]
    assert web.pages_on_host("myjijievents.com") == [
        "https://myjijievents.com/events", "https://myjijievents.com/events/courtyard-jazz-night"]
    assert not any("elsewhere.example.org" in u or "/about" in u or "/organizer/" in u or "/checkout/" in u
                   for u in web.urls())


def test_nairobinow_feed_only(fixture_sites, web, store):
    report = run(fixture_sites, web, store)
    assert web.on_host("nairobinow.wordpress.com") == [
        "https://nairobinow.wordpress.com/robots.txt", "https://nairobinow.wordpress.com/feed/"]
    assert site_result(report, "nairobinow").found == 2
    nn = next(s for s in fixture_sites if s.name == "nairobinow")
    f = SiteFetcher(nn, PoliteFetcher(transport=web, optout=OptOutList(), sleep=web.clock.sleep, clock=web.clock))
    with pytest.raises(Blocked):
        f.get("https://nairobinow.wordpress.com/2026/12/09/open-mic-poetry-evening/")
    assert "open-mic" not in " ".join(web.urls())


def test_site_fetcher_keeps_to_its_hosts(fixture_sites, web):
    kb = next(s for s in fixture_sites if s.name == "kenyabuzz")
    f = SiteFetcher(kb, PoliteFetcher(transport=web, optout=OptOutList(), sleep=web.clock.sleep, clock=web.clock))
    assert f.polite.min_interval >= kb.gap_seconds
    with pytest.raises(Blocked):
        f.get("https://myjijievents.com/events")
    assert web.calls == []
