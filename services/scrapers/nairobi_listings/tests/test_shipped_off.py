"""As committed, no site gets any request at all: every one stops at the gate and says why."""

from __future__ import annotations

from conftest import NOW, fail_transport
from discovery.optout import OptOutList
from discovery.store import Store

import scrape_listings.cli as cli
from scrape_listings.job import run_job


def test_every_shipped_site_is_off(shipped_sites):
    assert {s.name for s in shipped_sites} == {"kenyabuzz", "nairobinow", "myjiji"}
    assert {s.source_id for s in shipped_sites} == {"scrape:kenyabuzz", "scrape:nairobinow", "scrape:myjiji"}
    for s in shipped_sites:
        assert s.enabled is False
        assert not s.permission.filled
        assert s.gap_seconds >= 10
        assert s.terms.verdict in ("allowed", "not checked")
        assert s.terms.checked_on and s.terms.links and s.terms.clause


def test_nairobinow_is_feed_only(shipped_sites):
    nn = next(s for s in shipped_sites if s.name == "nairobinow")
    assert nn.feed_only and nn.start_urls == ("https://nairobinow.wordpress.com/feed/",) and not nn.follow


def test_shipped_config_makes_no_request(shipped_sites):
    for dry in (True, False):
        report = run_job(shipped_sites, store=Store(":memory:"), transport=fail_transport, optout=OptOutList(),
                         now=NOW, dry_run=dry)
        assert report.pipeline is None
        for s in report.sites:
            assert s.status == "stopped" and not s.requests
            assert "switched off (enabled = false)" in s.reasons


def test_cli_dry_run_says_why_each_site_stops(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(cli, "urllib_transport", fail_transport)
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    rc = cli.main(["run", "--dry-run", "--db", str(tmp_path / "none.db"), "--optout", str(tmp_path / "optout.json")])
    out = capsys.readouterr().out
    assert rc == 0
    assert out.count("STOPPED before any listing request") == 3
    assert "terms not checked and no written permission recorded" in out
    assert not (tmp_path / "none.db").exists()  # a dry run creates no database
