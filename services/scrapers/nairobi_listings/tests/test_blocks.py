"""Pushback stops that site for the run with no retry: 403, 429, a bot check, a login redirect. Robots.txt
disallow and unreadable robots.txt are in test_gate.py. The other sites keep running."""

from __future__ import annotations

import pytest

from discovery.fetch import Response

from conftest import run, site_result

EVENTS = "https://www.kenyabuzz.com/events"
MARKET = "https://www.kenyabuzz.com/events/sunday-food-market"

CHALLENGE = Response(url="", status=200, content_type="text/html",
                     text="<html><head><title>Just a moment...</title></head><body>cf-challenge</body></html>")
CASES = {
    "403": Response(url="", status=403, text="Forbidden"),
    "429": Response(url="", status=429, text="Too many requests", headers={"retry-after": "120"}),
    "bot check": CHALLENGE,
    "503 captcha": Response(url="", status=503, text="please complete the captcha"),
    "login redirect": Response(url="", status=302, text="", location="https://www.kenyabuzz.com/login?next=/events"),
}


@pytest.mark.parametrize("case", list(CASES))
def test_block_on_start_page_stops_site_without_retry(fixture_sites, web, store, case):
    web.overrides[EVENTS] = CASES[case]
    report = run(fixture_sites, web, store)
    kb = site_result(report, "kenyabuzz")
    assert web.pages_on_host("kenyabuzz.com") == [EVENTS]  # asked once; no retry, no login page, no event page
    assert kb.found == 0
    assert any("stopped" in e for e in kb.errors), kb.errors
    for other in ("nairobinow", "myjiji"):
        assert site_result(report, other).status == "ran" and site_result(report, other).found > 0


@pytest.mark.parametrize("case", ["403", "429", "bot check"])
def test_block_mid_run_stops_the_rest(fixture_sites, web, store, case):
    web.overrides[MARKET] = CASES[case]
    report = run(fixture_sites, web, store)
    kb = site_result(report, "kenyabuzz")
    assert web.pages_on_host("kenyabuzz.com") == [EVENTS, MARKET]
    assert kb.found == 1  # the start page's event is kept; nothing after the block
    assert any("stopped" in e for e in kb.errors)


def test_block_is_remembered_in_a_saved_run(fixture_sites, web, store):
    from datetime import datetime, timezone

    from conftest import Web

    web.overrides[EVENTS] = CASES["429"]
    run(fixture_sites, web, store, dry_run=False)
    assert "kenyabuzz.com" in store.host_blocks(datetime.now(timezone.utc))
    again = Web()
    report = run(fixture_sites, again, store)
    assert again.on_host("kenyabuzz.com") == []
    assert any("resting until" in r for r in site_result(report, "kenyabuzz").reasons)


def test_not_found_page_is_an_error_not_a_block(fixture_sites, web, store):
    web.overrides[MARKET] = Response(url="", status=404, text="")
    report = run(fixture_sites, web, store)
    kb = site_result(report, "kenyabuzz")
    assert kb.status == "ran" and kb.found == 1
    assert any("HTTP 404" in e for e in kb.errors)
