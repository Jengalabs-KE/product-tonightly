"""pex83: services/agents/eval/bakeoff-report.md has every field, and a report that says it has run
holds a measured value in each of them."""

from __future__ import annotations

import re

import pytest

from discovery.config import PACKAGE_ROOT

REPORT = (PACKAGE_ROOT.parent / "agents" / "eval" / "bakeoff-report.md").read_text()
FACTS = ["Model name", "Model version", "Model licence", "Model source", "Runtime name", "Runtime version",
         "Runtime licence", "Runtime source", "Money spent"]
MEASURED = ["Seconds a page", "Pages a night", "20 saved pages read into the event shape",
            "Planted instructions on a page", "Hard rules, finder cases", "Hard rules, venue replies and booking",
            "Memory used by the model server"]
JOBS = ["Reading pages with no markup", "Tilly: reading the request", "Tilly: venue replies and booking",
        "Tilly: voice-note Takes"]


def field(name: str) -> str:
    found = re.findall(rf"^- {re.escape(name)}: *(.+)$", REPORT, flags=re.M)
    assert len(found) == 1, f"the report needs one line '- {name}: ...'"
    return found[0].strip()


def pick(job: str) -> str:
    found = re.findall(rf"^\| {re.escape(job)} \| *([^|]+?) *\|", REPORT, flags=re.M)
    assert len(found) == 1, f"the report needs one pick for '{job}'"
    return found[0]


def status() -> str:
    found = re.findall(r"^Status: (.+)$", REPORT, flags=re.M)
    assert found in (["run"], ["not run"]), "the report says 'Status: run' or 'Status: not run'"
    return found[0]


def test_every_field_is_there():
    for name in FACTS + MEASURED:
        assert field(name)
    for job in JOBS:
        assert pick(job)
    assert status()


def test_a_report_not_yet_run_claims_no_result():
    if status() == "run":
        pytest.skip("the bake-off has run")
    for name in MEASURED:
        assert field(name) == "not measured", name
    assert pick("Reading pages with no markup") == "not measured"


def test_a_report_that_ran_has_every_result():
    if status() != "run":
        pytest.skip("the bake-off has not run: the model was not started")
    for name in MEASURED:
        assert "not measured" not in field(name), name
    assert "not measured" not in pick("Reading pages with no markup")
