"""The gate: as committed nothing is read; each condition alone stops the run; "forbidden" cannot be opened."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta

import pytest
from discovery import sites

from conftest import E1, E4, NOW, ROBOTS, ok
from scrape_meetup.__main__ import main
from scrape_meetup.config import Permission
from scrape_meetup.job import job_city, run_job


def go(cfg, store, optout, web, **kw):
    return run_job(cfg, store=store, optout=optout, now=NOW, dry_run=kw.pop("dry_run", True),
                   transport=web.transport, sleep=web.sleep, clock=web.clock, **kw)


# ------------------------------------------------------------------ as committed


def test_committed_config_is_switched_off(committed):
    assert committed.source_id == "scrape:meetup"
    assert committed.enabled is False
    assert committed.terms.verdict == "not checked"
    assert not committed.permission.filled
    assert committed.gap_seconds >= 10


def test_discovery_still_never_reads_meetup():
    """The guard in discovery's sites.py is untouched: Meetup stays on the "never read" list."""
    assert sites.no_parser_site("https://www.meetup.com/nairobi-example-makers/events/300000001/") is not None
    with pytest.raises(sites.SiteNotAllowed):
        sites.check_source("scrape:meetup", "meetup", {"urls": [E1]})


def test_committed_job_makes_no_request_at_all(committed, store, optout):
    def must_not_be_called(url, headers, timeout):
        pytest.fail(f"the committed job sent a request: {url}")

    for cfg in (committed, replace(committed, pages=(E1, E4))):
        rep = run_job(cfg, store=store, optout=optout, now=NOW, dry_run=False, transport=must_not_be_called)
        assert not rep.ran
        assert not rep.gate.robots_checked
        assert rep.outcome.requests == 0
        assert any("never read" in r for r in rep.gate.reasons)


def test_cli_dry_run_stops_and_says_why(capsys, tmp_path):
    assert main(["run", "--dry-run", "--db", str(tmp_path / "none.db")]) == 0
    out = capsys.readouterr().out
    assert "STOPPED before any event-page request" in out
    assert "meetup is never read" in out
    assert "switched off" in out
    assert "event-page requests: 0" in out
    assert not (tmp_path / "none.db").exists()


# ------------------------------------------------------------------ each condition alone


def test_all_conditions_hold_then_it_reads(said_yes, open_cfg, store, optout, web):
    """Positive control for the cases below: with Nilay's yes stood in and everything open, it reads."""
    rep = go(open_cfg, store, optout, web)
    assert rep.ran and rep.gate.open
    assert web.urls()[0] == ROBOTS
    assert sorted(web.event_page_calls()) == sorted([E1, E4])


def test_site_list_alone_stops_it(open_cfg, store, optout, web):
    rep = go(open_cfg, store, optout, web)  # no said_yes: sites.py still says never
    assert not rep.ran and web.calls == []
    assert len(rep.gate.reasons) == 1 and "never read" in rep.gate.reasons[0]


def test_switch_alone_stops_it(said_yes, open_cfg, store, optout, web):
    rep = go(replace(open_cfg, enabled=False), store, optout, web)
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons == ["the job is switched off (enabled = false in config/meetup.toml)"]


def test_unchecked_terms_without_permission_stop_it(said_yes, open_cfg, store, optout, web):
    cfg = replace(open_cfg, terms=replace(open_cfg.terms, verdict="not checked"))
    for perm in (Permission(), Permission(who="Nilay", date="", where="decisions log")):
        web.calls.clear()
        rep = go(replace(cfg, permission=perm), store, optout, web)
        assert not rep.ran and web.calls == []
        assert "permission record" in rep.gate.reasons[0]


def test_unchecked_terms_with_a_filled_permission_open_it(said_yes, open_cfg, store, optout, web):
    cfg = replace(open_cfg, terms=replace(open_cfg.terms, verdict="not checked"),
                  permission=Permission(who="Nilay", date="2027-01-05", where="DECISIONS.md #99"))
    rep = go(cfg, store, optout, web)
    assert rep.ran and web.event_page_calls()


def test_forbidden_cannot_be_opened(said_yes, open_cfg, store, optout, web):
    cfg = replace(open_cfg, enabled=True, terms=replace(open_cfg.terms, verdict="forbidden"),
                  permission=Permission(who="Nilay", date="2027-01-05", where="DECISIONS.md #99"))
    rep = go(cfg, store, optout, web)
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons == ["Meetup's robots.txt or terms forbid this reading (verdict 'forbidden'); "
                                "neither enabled nor a permission record opens it"]


def test_purged_source_alone_stops_it(said_yes, open_cfg, store, optout, web):
    store.ensure_sources(job_city(open_cfg, {}), NOW)
    store.purge_source("scrape:meetup", NOW, "test")
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons == ["scrape:meetup is purged by the kill switch (discovery purge-source)"]


def test_paused_source_alone_stops_it(said_yes, open_cfg, store, optout, web):
    rep = go(open_cfg, store, optout, web, stopped={"scrape:meetup"})
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons == ["scrape:meetup is paused or opted out by staff"]


@pytest.mark.parametrize("kind,value", [("domains", "meetup.com"), ("urls", E4)])
def test_opt_out_alone_stops_it(said_yes, open_cfg, store, optout, web, kind, value):
    optout.add(kind, value)
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons[0].startswith("opted out or taken down")


def test_opt_out_in_the_store_alone_stops_it(said_yes, open_cfg, store, optout, web):
    """A takedown recorded in the store (discovery takedown --domain meetup.com) reaches the gate too."""
    store.takedown(optout.__class__(), NOW, reason="test", requested_by="ops", domain="meetup.com")
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.calls == []


def test_resting_host_alone_stops_it(said_yes, open_cfg, store, optout, web):
    store.block_host("meetup.com", "HTTP 429", NOW + timedelta(hours=5))
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.calls == []
    assert "resting until" in rep.gate.reasons[0]


def test_robots_alone_stops_it(said_yes, open_cfg, store, optout, web):
    web.routes[ROBOTS] = ok(ROBOTS, "User-agent: *\nDisallow: /nairobi-example-readers/\n", "text/plain")
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and rep.gate.robots_checked
    assert web.urls() == [ROBOTS]
    assert rep.gate.reasons == [f"{E4}: disallowed by robots.txt"]


def test_purge_source_before_the_first_run_stops_it(said_yes, open_cfg, tmp_path, optout, web):
    """Major 2: discovery's own `purge-source` on an empty store stops the job's first run."""
    from discovery.cli import main as discovery_main
    from discovery.store import Store

    db = tmp_path / "d.db"
    assert discovery_main(["purge-source", "--source", "scrape:meetup", "--reason", "test", "--db", str(db)]) == 0
    store = Store(str(db))
    try:
        assert store.purged_sources() == {"scrape:meetup"}  # the purge makes the row and marks it
        rep = go(open_cfg, store, optout, web, dry_run=False)
        assert not rep.ran and web.calls == []
        assert rep.gate.reasons == ["scrape:meetup is purged by the kill switch (discovery purge-source)"]
        assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == 0
        assert store.db.execute("select count(*) from discovery_item_sources").fetchone()[0] == 0
    finally:
        store.close()


def test_takedown_row_alone_stops_it(said_yes, open_cfg, store, optout, web):
    """The gate also reads the takedown row, so a purge still holds where the source has no row."""
    store.purge_source("scrape:meetup", NOW, "test")
    store.db.execute("delete from discovery_sources where id = 'scrape:meetup'")
    assert store.purged_sources() == set()
    rep = go(open_cfg, store, optout, web)
    assert not rep.ran and web.calls == []
    assert rep.gate.reasons == ["scrape:meetup is purged by the kill switch (discovery purge-source)"]


# ------------------------------------------------------------------ Meetup is opened for this job alone (major 1)


def test_opened_for_the_job_only(said_yes, open_cfg, store, optout, web):
    from discovery.fetch import Blocked, PoliteFetcher

    # The job's own fetcher may read meetup.com ...
    assert sites.no_parser_site(E1, "scrape:meetup") is None
    assert go(open_cfg, store, optout, web).ran
    # ... and nothing else may, with the entry opened for the job:
    assert sites.no_parser_site(E1) is not None                      # no job name
    assert sites.no_parser_site(E1, "") is not None
    assert sites.no_parser_site(E1, "scrape:other") is not None      # another job name
    for fetcher in (PoliteFetcher(transport=web.transport, optout=optout, sleep=web.sleep, clock=web.clock),
                    PoliteFetcher(transport=web.transport, optout=optout, sleep=web.sleep, clock=web.clock,
                                  job="scrape:other")):
        web.calls.clear()
        with pytest.raises(Blocked):
            fetcher.get(E1)
        assert web.calls == []


def test_a_discovery_source_cannot_use_the_job_opening(said_yes):
    # check_source for any discovery source, whatever its id (even the job's own id, when passed as the source id)
    for sid in ("feed:example", "scrape:other", "scrape:meetup"):
        with pytest.raises(sites.SiteNotAllowed):
            sites.check_source(sid, "jsonld", {"urls": [E1]})
        with pytest.raises(sites.SiteNotAllowed):
            sites.check_source(sid, "html_list", {"listing_urls": [GROUP_LIST]})
    # a ticketing source naming meetup stays refused
    with pytest.raises(sites.SiteNotAllowed):
        sites.check_source("ticketing:meetup", "ticketing", {"site": "meetup", "urls": [E1]})
    assert "meetup" not in sites.PARSER_SITES
    # only the job's own call, naming the job, passes
    sites.check_source("scrape:meetup", "meetup", {"urls": [E1]}, job="scrape:meetup")


GROUP_LIST = "https://www.meetup.com/nairobi-example-makers/events/"
