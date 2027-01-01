"""The hourly limit, the resting hosts and the opt-outs are those of every other reader of outside pages."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from conftest import NOW, Web, fail_transport, run, site_result
from discovery.fetch import Response
from discovery.page_reads import page_key

from scrape_listings import cli

EVENTS = "https://www.kenyabuzz.com/events"
FEED = "https://nairobinow.wordpress.com/feed/"


def pages(web):
    return [u for u in web.urls() if not u.endswith("/robots.txt")]


def test_a_second_run_within_the_hour_asks_no_page_again(fixture_sites, web, store):
    at = [NOW]
    run(fixture_sites, web, store, read_clock=lambda: at[0])  # a dry run asks the same sites, so it counts
    first = pages(web)
    assert EVENTS in first and FEED in first and len(first) == len(set(first))
    at[0] += timedelta(minutes=59)
    again = run(fixture_sites, web, store, dry_run=False, read_clock=lambda: at[0])
    assert pages(web) == first
    assert any("not looked up again" in e for e in site_result(again, "nairobinow").errors)
    at[0] += timedelta(minutes=1)
    run(fixture_sites, web, store, dry_run=False, read_clock=lambda: at[0])
    assert sorted(pages(web)) == sorted(first * 2)


def test_one_page_read_by_another_job_does_not_stop_the_site(fixture_sites, web, store):
    one = "https://www.kenyabuzz.com/events/sunday-food-market"
    store.claim_page(page_key(one), NOW, NOW + timedelta(hours=1), "page read")
    report = run(fixture_sites, web, store, read_clock=lambda: NOW)
    assert web.pages_on_host("kenyabuzz.com") == [EVENTS]
    errors = site_result(report, "kenyabuzz").errors
    assert any("not looked up again" in e for e in errors) and not any("site stopped" in e for e in errors)


def test_a_refusal_in_a_dry_run_rests_the_host_for_everyone(fixture_sites, web, store):
    web.overrides[EVENTS] = Response(url=EVENTS, status=429, text="")
    run(fixture_sites, web, store)
    assert store.host_rest("kenyabuzz.com") > datetime.now(timezone.utc) + timedelta(hours=20)


def test_a_rest_or_a_no_that_comes_while_it_runs_counts_at_the_next_page(fixture_sites, store):
    class Busy(Web):
        def __call__(self, url, headers, timeout):
            if url == EVENTS:  # meanwhile Tilly is refused by one site
                store.block_host("nairobinow.wordpress.com", "HTTP 403", datetime.now(timezone.utc) + timedelta(hours=5))
            return super().__call__(url, headers, timeout)

    web = Busy()
    run(fixture_sites, web, store)
    assert EVENTS in web.urls() and not web.on_host("nairobinow")


def test_a_live_run_without_a_database_does_not_start(tmp_path, monkeypatch):
    from conftest import FIXTURES

    monkeypatch.setattr(cli, "urllib_transport", fail_transport)
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    argv = ["run", "--config", str(FIXTURES / "sites.toml"), "--optout", str(tmp_path / "o.json")]  # switched on
    for extra in ([], ["--dry-run"], ["--dry-run", "--db", str(tmp_path / "none.db")]):
        with pytest.raises(SystemExit, match="one read an hour"):
            cli.main([*argv, *extra])
    assert not (tmp_path / "none.db").exists()
