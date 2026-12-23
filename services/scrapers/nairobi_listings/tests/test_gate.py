"""Each gate condition alone stops a site before any listing request; `forbidden` cannot be opened; the other
sites keep running."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta

import pytest
from conftest import NOW, run, site_result
from discovery import sites as discovery_sites
from discovery.fetch import Response
from discovery.optout import OptOutList

from scrape_listings import job
from scrape_listings.config import ConfigError, Permission, Terms, parse_site

KB = "kenyabuzz"


def _with(sites, name, **changes):
    return [replace(s, **changes) if s.name == name else s for s in sites]


def _assert_only_kb_stopped(report, web, phrase):
    kb = site_result(report, KB)
    assert kb.status == "stopped", kb
    assert any(phrase in r for r in kb.reasons), kb.reasons
    assert web.pages_on_host("kenyabuzz.com") == []  # no listing request
    for other in ("nairobinow", "myjiji"):
        r = site_result(report, other)
        assert r.status == "ran" and r.found > 0, r


def test_all_pass_when_every_condition_holds(fixture_sites, web, store):
    report = run(fixture_sites, web, store)
    assert [s.status for s in report.sites] == ["ran", "ran", "ran"]


def test_no_parser_site_guard_stops_it(fixture_sites, web, store, monkeypatch):
    # ps206 lists KenyaBuzz in discovery's sites.py as never read; that guard is honoured, never worked around.
    guard = discovery_sites.Site("kenyabuzz", ("kenyabuzz.com",), False, robots="", terms="",
                                 why_not="never read for now (test)")
    monkeypatch.setitem(discovery_sites.SITES, "kenyabuzz", guard)
    report = run(fixture_sites, web, store)
    _assert_only_kb_stopped(report, web, "which discovery never reads")
    assert web.on_host("kenyabuzz.com") == []  # not even robots.txt


def test_switched_off(fixture_sites, web, store):
    report = run(_with(fixture_sites, KB, enabled=False), web, store)
    _assert_only_kb_stopped(report, web, "switched off")


def test_not_checked_without_permission(fixture_sites, web, store):
    report = run(_with(fixture_sites, KB, permission=Permission()), web, store)
    _assert_only_kb_stopped(report, web, "no written permission recorded")


def test_half_filled_permission_is_not_permission(fixture_sites, web, store):
    report = run(_with(fixture_sites, KB, permission=Permission(who="Someone", date="2026-12-09")), web, store)
    _assert_only_kb_stopped(report, web, "no written permission recorded")


def test_forbidden_is_never_opened(fixture_sites, web, store):
    kb = next(s for s in fixture_sites if s.name == KB)
    forbidden = replace(kb.terms, verdict="forbidden")
    assert kb.enabled and kb.permission.filled  # switched on, permission recorded: still never opened
    report = run(_with(fixture_sites, KB, terms=forbidden), web, store)
    _assert_only_kb_stopped(report, web, "never opened")
    assert web.on_host("kenyabuzz.com") == []


def test_purged_by_kill_switch(fixture_sites, store):
    from conftest import Web

    run(fixture_sites, Web(), store, dry_run=False)  # the source row exists once a run has saved
    store.purge_source("scrape:kenyabuzz", NOW, "test")
    web = Web()
    report = run(fixture_sites, web, store)
    _assert_only_kb_stopped(report, web, "purged by the kill switch")


def test_paused_by_staff(fixture_sites, web, store):
    report = run(fixture_sites, web, store, stopped={"scrape:kenyabuzz"})
    _assert_only_kb_stopped(report, web, "paused or opted out")


def test_opted_out_domain(fixture_sites, web, store):
    optout = OptOutList()
    optout.add("domains", "kenyabuzz.com")
    report = run(fixture_sites, web, store, optout=optout)
    _assert_only_kb_stopped(report, web, "opted out")


def test_robots_disallow(fixture_sites, web, store):
    web.overrides["https://www.kenyabuzz.com/robots.txt"] = Response(
        url="", status=200, text="User-agent: *\nDisallow: /\n", content_type="text/plain")
    report = run(fixture_sites, web, store)
    _assert_only_kb_stopped(report, web, "robots.txt")
    assert web.on_host("kenyabuzz.com") == ["https://www.kenyabuzz.com/robots.txt"]


@pytest.mark.parametrize("status", [500, 503, 401, 403])
def test_unreadable_robots_fetches_nothing(fixture_sites, web, store, status):
    web.overrides["https://www.kenyabuzz.com/robots.txt"] = Response(url="", status=status, text="")
    report = run(fixture_sites, web, store)
    _assert_only_kb_stopped(report, web, "robots.txt")


def test_resting_host_is_not_asked(fixture_sites, web, store, monkeypatch):
    class AtNow(datetime):
        @classmethod
        def now(cls, tz=None):
            return NOW.astimezone(tz)

    # The job ends a rest by the wall clock, so the clock stands at NOW: the rest set here never runs out.
    monkeypatch.setattr(job, "datetime", AtNow)
    store.block_host("kenyabuzz.com", "HTTP 429", NOW + timedelta(hours=24))
    report = run(fixture_sites, web, store)
    _assert_only_kb_stopped(report, web, "resting until")


def test_config_refuses_short_gap_and_unknown_sites():
    base = {"name": "kenyabuzz", "source_id": "scrape:kenyabuzz", "reader": "jsonld",
            "source_type": "structured_markup", "licence": "x", "enabled": False, "hosts": ["kenyabuzz.com"],
            "start_urls": ["https://www.kenyabuzz.com/events"], "max_requests": 5, "gap_seconds": 10,
            "terms": {"verdict": "not checked", "links": []}}
    parse_site(base)
    with pytest.raises(ConfigError):
        parse_site({**base, "gap_seconds": 5})
    with pytest.raises(ConfigError):
        parse_site({**base, "name": "eventbrite"})
    with pytest.raises(ConfigError):
        parse_site({**base, "source_id": "scrape:other"})
    with pytest.raises(ConfigError):
        parse_site({**base, "terms": {"verdict": "probably fine"}})
    with pytest.raises(ConfigError):
        parse_site({**base, "start_urls": ["https://elsewhere.example.org/events"]})
    assert isinstance(Terms("allowed", "", (), ""), Terms)
