"""Fake web cases: robots disallow, unreadable robots, 403, 429, bot check and login redirect each stop the
whole run, with no retry and no request after the block."""

from __future__ import annotations

from dataclasses import replace

import pytest
from discovery.fetch import USER_AGENT, FetchError, Response

from conftest import E1, E4, NOW, ROBOTS, ok
from scrape_meetup.job import run_job


def go(cfg, store, optout, web):
    return run_job(cfg, store=store, optout=optout, now=NOW, dry_run=True,
                   transport=web.transport, sleep=web.sleep, clock=web.clock)


def resp(url, status, text="", ctype="text/html", location="", final_url=""):
    return Response(url=url, status=status, text=text, content_type=ctype, final_url=final_url or url, location=location)


@pytest.mark.parametrize("name,robots", [
    ("server error", resp(ROBOTS, 500)),
    ("forbidden", resp(ROBOTS, 403)),
    ("unauthorised", resp(ROBOTS, 401)),
    ("network error", FetchError("connection reset")),
    ("bot check", resp(ROBOTS, 200, "<html><title>Just a moment...</title></html>")),
    ("redirect to login", resp(ROBOTS, 302, location="https://www.meetup.com/login/")),
])
def test_unreadable_robots_stops_before_any_page(said_yes, open_cfg, store, optout, web, name, robots):
    web.routes[ROBOTS] = robots
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran, name
    assert web.event_page_calls() == [], name
    assert web.urls().count(ROBOTS) == 1, name
    assert "robots.txt could not be read" in rep.gate.reasons[0], name


def test_robots_429_stops_and_rests_the_host(said_yes, open_cfg, store, optout, web):
    web.routes[ROBOTS] = resp(ROBOTS, 429)
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.urls() == [ROBOTS]
    assert "pushback" in rep.gate.reasons[0]


def test_robots_disallowing_a_page_stops_everything(said_yes, open_cfg, store, optout, web):
    web.routes[ROBOTS] = ok(ROBOTS, "User-agent: *\nDisallow: /*/events/300000001/\n", "text/plain")
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.urls() == [ROBOTS]


def test_robots_disallowing_our_agent_by_name_stops_it(said_yes, open_cfg, store, optout, web):
    web.routes[ROBOTS] = ok(ROBOTS, "User-agent: PlansyDiscoveryBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n",
                            "text/plain")
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.urls() == [ROBOTS]


@pytest.mark.parametrize("name,first", [
    ("403", resp(E1, 403)),
    ("401", resp(E1, 401)),
    ("429", resp(E1, 429)),
    ("bot check", resp(E1, 200, "<html><head><title>Just a moment...</title></head><body>cf-challenge</body></html>")),
    ("captcha 503", resp(E1, 503, "please solve the captcha")),
    ("login redirect", resp(E1, 302, location="https://www.meetup.com/login/?returnUri=x")),
    ("login page after redirect", resp(E1, 200, "<html>sign in</html>", final_url="https://www.meetup.com/login/")),
])
def test_pushback_on_a_page_stops_the_whole_run_without_retry(said_yes, open_cfg, store, optout, web, name, first):
    web.routes[E1] = first
    rep = go(open_cfg, store, optout, web)
    assert rep.ran, name
    assert web.event_page_calls() == [E1], name  # E1 once, never again; E4 never asked
    assert rep.outcome.stopped.startswith("stopped, not retried"), name
    assert rep.outcome.requests == 1, name
    assert rep.pipeline.raw_count == 0, name
    # The rest outlives this run: the store holds it, and the next run's gate stops before any request.
    assert store.db.execute("select count(*) from discovery_host_blocks where host='meetup.com'").fetchone()[0] == 1


def test_a_page_robots_bars_after_a_redirect_stops_the_run(said_yes, open_cfg, store, optout, web):
    web.routes[ROBOTS] = ok(ROBOTS, "User-agent: *\nDisallow: /n/\n", "text/plain")
    web.routes[E1] = resp(E1, 301, location="https://www.meetup.com/n/elsewhere/")
    rep = go(open_cfg, store, optout, web)
    assert web.event_page_calls() == [E1]
    assert "disallowed by robots.txt" in rep.outcome.stopped


def test_honest_user_agent_and_no_cookies(said_yes, open_cfg, store, optout, web):
    go(open_cfg, store, optout, web)
    assert web.calls
    for _, _, headers in web.calls:
        assert headers["User-Agent"] == USER_AGENT
        assert not any(k.lower() in ("cookie", "authorization") for k in headers)


def test_a_404_page_is_skipped_and_the_run_goes_on(said_yes, open_cfg, store, optout, web):
    web.routes[E1] = resp(E1, 404)
    rep = go(replace(open_cfg, pages=(E1, E4)), store, optout, web)
    assert web.event_page_calls() == [E1, E4]
    assert not rep.outcome.stopped
    assert rep.pipeline.raw_count == 1
