"""The gate: the job stops before any request, whatever `enabled` says, and on a missing or broken config."""

import json
import tomllib
from datetime import date

import pytest

from scrape_allevents import job
from scrape_allevents.job import CONFIG_BROKEN, NO_READER, SOURCE_ID, TERMS_FORBID, load_config, main, run

from conftest import CONFIG


def failing_transport(url):
    raise AssertionError(f"the job made a request to {url}")


def test_shipped_config_is_off_and_forbidden():
    cfg = load_config(CONFIG)
    assert cfg.source_id == SOURCE_ID == "scrape:allevents"
    assert cfg.enabled is False
    assert cfg.licence
    assert cfg.terms.verdict == "forbidden"
    assert cfg.terms.checked == date(2026, 12, 8)
    assert "https://allevents.in/robots.txt" in cfg.terms.pages
    assert "https://allevents.in/conditions" in cfg.terms.pages
    assert "crawl" in cfg.terms.barred and "scrape" in cfg.terms.barred and "spider" in cfg.terms.barred


@pytest.mark.parametrize("enabled", ["false", "true"])
def test_no_request_whether_enabled_or_not(write_config, enabled):
    path = write_config(("enabled = false", f"enabled = {enabled}"))
    report = run(path, dry_run=False, transport=failing_transport)
    assert report.status == "stopped"
    assert report.reasons[0] == TERMS_FORBID
    assert report.requests == 0
    assert report.exit_code == 0
    assert report.enabled is (enabled == "true")


def test_allowed_verdict_still_makes_no_request(write_config):
    """Even if the terms record said "allowed", no reader exists, so the job still stops."""
    path = write_config(('verdict = "forbidden"', 'verdict = "allowed"'), ("enabled = false", "enabled = true"))
    report = run(path, transport=failing_transport)
    assert report.reasons == [NO_READER]
    assert report.requests == 0 and report.exit_code == 0


@pytest.mark.parametrize("verdict", ["Forbidden", "unknown", "", "licensed-api-only"])
def test_any_verdict_but_allowed_stops_for_terms(write_config, verdict):
    path = write_config(('verdict = "forbidden"', f'verdict = "{verdict}"'), ("enabled = false", "enabled = true"))
    assert run(path, transport=failing_transport).reasons[0] == TERMS_FORBID


def test_missing_config_stops(tmp_path):
    report = run(tmp_path / "nope.toml", transport=failing_transport)
    assert report.reasons == [CONFIG_BROKEN]
    assert report.requests == 0 and report.exit_code == 2
    assert "no config" in report.message and "before any request" in report.message


@pytest.mark.parametrize("text", [
    "this is = = not toml [",
    "[source]\nid = \"scrape:allevents\"\n",                    # no [terms]
    "[terms]\nverdict = \"allowed\"\n",                          # no [source]
    '[source]\nid = "scrape:allevents"\nsite = "allevents.in"\ncity = "nairobi"\nlicence = "x"\nenabled = true\n'
    '[terms]\nverdict = "allowed"\nchecked = "8 Dec"\npages = []\nbarred = ""\n',  # checked is not a date
    '[source]\nid = "scrape:allevents"\nsite = "allevents.in"\ncity = "nairobi"\nlicence = "x"\nenabled = "yes"\n'
    '[terms]\nverdict = "allowed"\nchecked = 2026-12-08\npages = []\nbarred = ""\n',  # enabled is not a bool
    '[source]\nid = "scrape:other"\nsite = "allevents.in"\ncity = "nairobi"\nlicence = "x"\nenabled = true\n'
    '[terms]\nverdict = "allowed"\nchecked = 2026-12-08\npages = []\nbarred = ""\n',  # another source's id
])
def test_broken_config_stops(write_config, text):
    report = run(write_config(text=text), transport=failing_transport)
    assert report.reasons == [CONFIG_BROKEN]
    assert report.requests == 0 and report.exit_code == 2


def test_unreadable_bytes_stop(tmp_path):
    p = tmp_path / "allevents.toml"
    p.write_bytes(b"\xff\xfe\x00 not text")
    assert run(p).reasons == [CONFIG_BROKEN]


def test_report_and_message_say_terms_forbid():
    report = run(CONFIG, transport=failing_transport)
    assert report.headline == "stopped: terms forbid crawling"
    assert "terms" in report.message and "forbid crawling" in report.message
    assert "08 Dec 2026" in report.message
    assert "Requests made: 0" in report.message
    assert "Nilay" in report.message  # the only route in is his paid decision
    data = json.loads(report.to_json())
    assert data["headline"] == "stopped: terms forbid crawling"
    assert data["requests"] == 0 and data["status"] == "stopped"
    assert data["terms"]["verdict"] == "forbidden"


def test_cli_dry_run_prints_stop_and_writes_nothing(capsys, tmp_path):
    code = main(["run", "--dry-run", "--report-dir", str(tmp_path / "reports")])
    out = capsys.readouterr().out
    assert code == 0
    assert out.splitlines()[0] == "stopped: terms forbid crawling"
    assert "Requests made: 0" in out
    assert not (tmp_path / "reports").exists()


def test_cli_scheduled_run_writes_report_and_exits_0(capsys, tmp_path):
    code = main(["run", "--json", "--report-dir", str(tmp_path / "reports")])
    assert code == 0
    printed = json.loads(capsys.readouterr().out)
    assert printed["headline"] == "stopped: terms forbid crawling"
    files = list((tmp_path / "reports").glob("run-*.json"))
    assert len(files) == 1 and json.loads(files[0].read_text())["requests"] == 0


def test_cli_missing_config_exits_2(capsys, tmp_path):
    code = main(["run", "--dry-run", "--config", str(tmp_path / "missing.toml")])
    assert code == 2
    assert capsys.readouterr().out.startswith("stopped: config missing or unreadable")


def test_job_has_no_fetch_code():
    """No HTTP client or crawler is imported anywhere in the job's own code."""
    src = (job.__file__ and open(job.__file__, encoding="utf-8").read())
    for word in ("urllib.request", "http.client", "requests", "httpx", "aiohttp", "crawlee", "playwright",
                 "PoliteFetcher", "discovery.fetch"):
        assert f"import {word}" not in src and f"from {word}" not in src


def test_shipped_config_parses_as_toml():
    assert tomllib.loads(CONFIG.read_text())["source"]["id"] == SOURCE_ID
