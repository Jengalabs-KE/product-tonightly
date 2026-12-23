"""No clearance, no request, no browser, no write: one test for each way the gate stays shut."""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

import pytest
from conftest import ROOFTOP, TODAY, ExplodingReader, clearance_data, exploding_store

from tonightly_gmaps import clearance, cli, job

SERVICE = Path(__file__).resolve().parent.parent


def _exploding_state():
    raise AssertionError("the state folder was opened")


def _run(path):
    return job.run([ROOFTOP], reader=ExplodingReader(), store_factory=exploding_store,
                   state_factory=_exploding_state, clearance_path=path, today=TODAY)


def _assert_stopped(res, why):
    assert res.state == "stopped"
    assert job.NOTHING_DONE in res.lines
    assert any(why in ln for ln in res.lines), res.lines


OWNER = clearance_data()["owner_decision"]


def test_missing_record_stops(tmp_path):
    _assert_stopped(_run(tmp_path / "nope.json"), "no clearance record")


def test_unreadable_record_stops(tmp_path):
    p = tmp_path / "clearance.json"
    p.write_text("{not json", encoding="utf-8")
    _assert_stopped(_run(p), "cannot be read")


@pytest.mark.parametrize("bad", ["[]", "null", '"text"'])
def test_record_that_is_not_an_object_stops(tmp_path, bad):
    p = tmp_path / "clearance.json"
    p.write_text(bad, encoding="utf-8")
    assert not clearance.check(p, TODAY).allowed


@pytest.mark.parametrize("over, why", [
    ({"robots": {"verdict": "not checked"}}, "robots.txt: not checked"),
    ({"robots": {"verdict": "forbids"}}, "robots.txt: forbids"),
    ({"terms": {}}, "terms: not checked"),  # even with the owner's decision: nobody read them
    ({"terms": {"verdict": "not checked"}}, "terms: not checked"),
    ({"checked_on": "2026-11-22"}, "older than 30 days"),
    ({"checked_on": "2027-01-01"}, "in the future"),
    ({"checked_on": "yesterday"}, "no valid check date"),
    ({"allowed": False}, "allowed: no"),
    ({"allowed": "true"}, "allowed: no"),
    ({"source": "google"}, "not google_maps_web"),
    ({"owner_decision": None}, "no owner_decision record"),
    ({"owner_decision": "Nilay said yes"}, "no owner_decision record"),
    ({"owner_decision": {k: v for k, v in OWNER.items() if k != "who"}}, "missing who"),
    ({"owner_decision": {k: v for k, v in OWNER.items() if k != "date"}}, "missing date"),
    ({"owner_decision": {k: v for k, v in OWNER.items() if k != "words"}}, "missing words"),
    ({"owner_decision": {k: v for k, v in OWNER.items() if k != "decision"}}, "missing decision"),
    ({"owner_decision": {**OWNER, "words": "   "}}, "missing words"),
    ({"owner_decision": {**OWNER, "who": True}}, "missing who"),
    ({"owner_decision": {**OWNER, "date": "soon"}}, "no valid date"),
    ({"owner_decision": {**OWNER, "date": "2027-01-01"}}, "no valid date"),
    ({"owner_decision": {**OWNER, "decision": "he said so"}}, "names no DECISIONS row"),
])
def test_each_way_the_gate_stays_shut(write_clearance, over, why):
    _assert_stopped(_run(write_clearance(**over)), why)


def test_terms_forbid_and_a_complete_owner_decision_opens_it(write_clearance):
    v = clearance.check(write_clearance(), TODAY)
    assert v.allowed and v.terms == "forbids"
    assert v.owner == "A Test Owner, 2026-12-22, DECISIONS #46"
    assert "owner's decision" in v.summary() and "terms: forbids" in v.summary()


def test_terms_that_allow_need_no_owner_decision(write_clearance):
    v = clearance.check(write_clearance(terms={"verdict": "allows"}, owner_decision=None), TODAY)
    assert v.allowed and v.owner is None


def test_on_the_day_30_still_valid_day_31_not(write_clearance):
    p = write_clearance(checked_on="2026-11-23")
    assert clearance.check(p, date(2026, 12, 23)).allowed
    assert not clearance.check(p, date(2026, 12, 24)).allowed


# The takedown command -------------------------------------------------------------------------------


class _FakePsycopg:
    """Stands in for the driver: every query gives one report."""

    def __init__(self, report):
        self.report, self.committed = report, False

    def connect(self, url, **kw):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        return self

    def fetchone(self):
        return (self.report,)

    def commit(self):
        self.committed = True


def _takedown(monkeypatch, report, *args):
    db = _FakePsycopg(report)
    monkeypatch.setitem(sys.modules, "psycopg", db)
    monkeypatch.setenv("DATABASE_URL", "postgresql://made-up.invalid/x")
    return cli.main(["takedown", *args]), db


def test_a_takedown_that_finds_no_place_fails_loudly(capsys, monkeypatch):
    code, db = _takedown(monkeypatch, {"place": None, "google_place_id": "ChIJUnknown0001"},
                         "--google-id", "ChIJUnknown0001")
    err = capsys.readouterr().err
    assert code == 1 and "no place of ours found, use --place" in err
    assert db.committed  # the ID itself stays on the takedown list


def test_a_takedown_that_finds_the_place_is_done(capsys, monkeypatch):
    code, db = _takedown(monkeypatch, {"place": ROOFTOP.place_id, "place_sources": 1}, "--place", ROOFTOP.place_id)
    out = capsys.readouterr()
    assert code == 0 and db.committed and ROOFTOP.place_id in out.out and out.err == ""


def test_readme_says_place_is_the_sure_way():
    readme = " ".join((SERVICE / "README.md").read_text(encoding="utf-8").split())
    assert "`--place` is the sure way" in readme


# The shipped record ---------------------------------------------------------------------------------


def _shipped() -> dict:
    return json.loads((SERVICE / "clearance.json").read_text(encoding="utf-8"))


def test_shipped_record_keeps_the_terms_verdict_and_holds_the_owners_words():
    data = _shipped()
    assert data["terms"]["verdict"] == "forbids"
    assert data["robots"]["verdict"] == "allows"
    owner = data["owner_decision"]
    assert (owner["who"], owner["date"], owner["decision"]) == ("Nilay", "2026-12-22", "DECISIONS #46")
    assert owner["words"].startswith("we need to get that data form our scraper")
    v = clearance.check(SERVICE / "clearance.json", TODAY)
    assert v.allowed, v.reasons
    assert v.owner == "Nilay, 2026-12-22, DECISIONS #46"


def test_shipped_record_expires_on_its_own():
    assert not clearance.check(SERVICE / "clearance.json", date(2027, 1, 8)).allowed


def test_readme_quotes_match_the_record():
    readme = (SERVICE / "README.md").read_text(encoding="utf-8")
    data = _shipped()
    assert data["checked_on"] in readme
    assert "8 December 2026" in readme
    for url in [data["robots"]["url"], *data["terms"]["urls"]]:
        assert url in readme
    for line in data["robots"]["lines"]:
        assert line in readme
    # Each quoted terms line: the words inside its double quotes appear in the README (quote blocks
    # may wrap over several lines). The owner's words too.
    flat = " ".join(readme.replace("\n> ", " ").split())
    for line in data["terms"]["lines"]:
        for quoted in re.findall(r'"([^"]+)"', line):
            assert " ".join(quoted.split()) in flat, quoted
    assert data["owner_decision"]["words"] in flat
    verdict = re.search(r"Job allowed: \*\*(yes|no)\*\*", readme)
    assert verdict and verdict.group(1) == ("yes" if data["allowed"] else "no")
    assert "Terms: **forbids**" in readme
