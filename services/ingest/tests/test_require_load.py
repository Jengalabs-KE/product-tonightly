"""A scheduled refresh that loads nothing must not exit 0 (it would look fresh to the health check)."""
from __future__ import annotations

import pytest

from tonightly_ingest import refresh
from tonightly_ingest.refresh import Outcome


def _o(state: str, source: str = "osm") -> Outcome:
    return Outcome(source=source, state=state)


@pytest.mark.parametrize("states", [["skipped"], ["not_due"], ["skipped", "not_due", "no_importer"], []])
def test_nothing_loaded_is_exit_4_when_a_load_is_required(states):
    assert refresh.exit_code([_o(s) for s in states], require_load=True) == 4


@pytest.mark.parametrize("states", [["skipped"], ["not_due"], ["skipped", "not_due"], []])
def test_without_the_flag_the_same_runs_stay_exit_0(states):
    assert refresh.exit_code([_o(s) for s in states]) == 0


@pytest.mark.parametrize("state", ["ok", "accepted", "unchanged"])
def test_one_loaded_or_current_source_is_exit_0(state):
    assert refresh.exit_code([_o("skipped", "fsq"), _o(state)], require_load=True) == 0


def test_error_and_drift_still_win_over_the_new_code():
    assert refresh.exit_code([_o("error")], require_load=True) == 3
    assert refresh.exit_code([_o("drift"), _o("error", "overture")], require_load=True) == 1
    assert refresh.exit_code([_o("skipped"), _o("error", "overture")], require_load=True) == 3
