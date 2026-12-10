"""No clearance, no request, no browser, no write: one test per case."""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

import pytest
from conftest import TODAY, ExplodingReader, exploding_store

from tonightly_gmaps import clearance, job

SERVICE = Path(__file__).resolve().parent.parent


def _run(path):
    return job.run(["ChIJTestPlaceAAA1"], reader=ExplodingReader(), store_factory=exploding_store,
                   clearance_path=path, today=TODAY)


def _assert_stopped(res, why):
    assert res.state == "stopped"
    assert job.NOTHING_DONE in res.lines
    assert any(why in ln for ln in res.lines), res.lines


def test_missing_record_stops(tmp_path):
    _assert_stopped(_run(tmp_path / "nope.json"), "no clearance record")


def test_unreadable_record_stops(tmp_path):
    p = tmp_path / "clearance.json"
    p.write_text("{not json", encoding="utf-8")
    _assert_stopped(_run(p), "cannot be read")


def test_robots_not_checked_stops(write_clearance):
    _assert_stopped(_run(write_clearance(robots={"verdict": "not checked"})), "robots.txt: not checked")


def test_terms_not_checked_stops(write_clearance):
    _assert_stopped(_run(write_clearance(terms={})), "terms: not checked")


def test_terms_forbid_stops(write_clearance):
    _assert_stopped(_run(write_clearance(terms={"verdict": "forbids"})), "terms: forbids")


def test_robots_forbid_stops(write_clearance):
    _assert_stopped(_run(write_clearance(robots={"verdict": "forbids"})), "robots.txt: forbids")


def test_expired_record_stops(write_clearance):
    _assert_stopped(_run(write_clearance(checked_on="2026-11-08")), "older than 30 days")


def test_future_date_stops(write_clearance):
    _assert_stopped(_run(write_clearance(checked_on="2027-01-01")), "in the future")


def test_allowed_false_stops(write_clearance):
    _assert_stopped(_run(write_clearance(allowed=False)), "allowed: no")


def test_allowed_flag_alone_does_not_open_the_gate(write_clearance):
    """Someone edits `allowed` to true while the terms verdict still says forbids."""
    _assert_stopped(_run(write_clearance(terms={"verdict": "forbids"}, allowed=True)), "terms: forbids")


def test_wrong_source_stops(write_clearance):
    _assert_stopped(_run(write_clearance(source="google")), "not google_maps_web")


def test_full_clearance_without_a_live_reader_still_stops(write_clearance):
    """Even a record that says yes everywhere: this build has no live reader."""
    from tonightly_gmaps.reader import live_reader

    assert live_reader() is None
    res = job.run(["ChIJTestPlaceAAA1"], reader=live_reader(), store_factory=exploding_store,
                  clearance_path=write_clearance(), today=TODAY)
    _assert_stopped(res, "no live Google Maps reader")


def test_on_the_day_30_still_valid_day_31_not(write_clearance):
    p = write_clearance(checked_on="2026-11-09")
    assert clearance.check(p, date(2026, 12, 9)).allowed
    assert not clearance.check(p, date(2026, 12, 10)).allowed


# The shipped record ---------------------------------------------------------------------------------

def test_shipped_record_says_no_and_the_gate_agrees():
    data = json.loads((SERVICE / "clearance.json").read_text(encoding="utf-8"))
    v = clearance.check(SERVICE / "clearance.json", date(2026, 12, 8))
    assert data["allowed"] is False
    assert data["robots"]["verdict"] == "allows"
    assert data["terms"]["verdict"] == "forbids"
    assert not v.allowed
    assert v.robots == "allows" and v.terms == "forbids"


def test_readme_quotes_match_the_record():
    readme = (SERVICE / "README.md").read_text(encoding="utf-8")
    data = json.loads((SERVICE / "clearance.json").read_text(encoding="utf-8"))
    assert data["checked_on"] in readme
    assert "8 December 2026" in readme
    for url in [data["robots"]["url"], *data["terms"]["urls"]]:
        assert url in readme
    for line in data["robots"]["lines"]:
        assert line in readme
    # Each quoted terms line: the words inside its double quotes appear in the README (quote blocks
    # may wrap over several lines).
    flat = " ".join(readme.replace("\n> ", " ").split())
    for line in data["terms"]["lines"]:
        for quoted in re.findall(r'"([^"]+)"', line):
            assert " ".join(quoted.split()) in flat, quoted
    verdict = re.search(r"Job allowed: \*\*(yes|no)\*\*", readme)
    assert verdict and verdict.group(1) == ("yes" if data["allowed"] else "no")


@pytest.mark.parametrize("bad", ["[]", "null", '"text"'])
def test_record_that_is_not_an_object_stops(tmp_path, bad):
    p = tmp_path / "clearance.json"
    p.write_text(bad, encoding="utf-8")
    assert not clearance.check(p, TODAY).allowed
