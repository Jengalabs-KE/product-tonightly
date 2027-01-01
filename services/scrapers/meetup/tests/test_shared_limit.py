"""The hourly limit, the resting hosts and the opt-outs are those of every other reader of outside pages."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from conftest import E1, E4, NOW
from discovery.page_reads import page_key
from test_gate import go

from scrape_meetup import __main__ as cli


def test_a_second_run_within_the_hour_asks_no_page_again(said_yes, open_cfg, store, optout, web):
    at = [NOW]
    go(open_cfg, store, optout, web, read_clock=lambda: at[0])
    assert sorted(web.event_page_calls()) == sorted([E1, E4])
    at[0] += timedelta(minutes=59)
    rep = go(open_cfg, store, optout, web, read_clock=lambda: at[0])
    assert sorted(web.event_page_calls()) == sorted([E1, E4])
    assert rep.ran and not rep.outcome.stopped and any("not looked up again" in e for e in rep.outcome.errors)
    at[0] += timedelta(minutes=1)
    go(open_cfg, store, optout, web, read_clock=lambda: at[0])
    assert sorted(web.event_page_calls()) == sorted([E1, E4] * 2)


def test_a_page_another_job_read_is_left_out_and_the_next_one_is_read(said_yes, open_cfg, store, optout, web):
    store.claim_page(page_key(E1), NOW, NOW + timedelta(hours=1), "page read")
    go(open_cfg, store, optout, web, read_clock=lambda: NOW)
    assert web.event_page_calls() == [E4]


def test_a_rest_that_comes_while_it_runs_counts_at_the_next_page(said_yes, open_cfg, store, optout, web):
    plain = web.transport

    def busy(url, headers, timeout):
        if url == E1:  # meanwhile another job is refused by the site
            store.block_host("meetup.com", "HTTP 403", datetime.now(timezone.utc) + timedelta(hours=5))
        return plain(url, headers, timeout)

    web.transport = busy
    go(open_cfg, store, optout, web)
    assert web.event_page_calls() == [E1]


def test_a_live_run_without_a_database_does_not_start(said_yes, open_cfg, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "load_config", lambda path: open_cfg)
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    for extra in ([], ["--dry-run"], ["--dry-run", "--db", str(tmp_path / "none.db")]):
        with pytest.raises(SystemExit, match="one read an hour"):
            cli.main(["run", "--optout", str(tmp_path / "o.json"), *extra])
