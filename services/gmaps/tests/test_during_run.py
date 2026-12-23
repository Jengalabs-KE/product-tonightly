"""The kill switch, a takedown and an opt-out take hold during a run, not only at its start."""

from __future__ import annotations

import pytest
from conftest import GRILL, NOWHERE, ROOFTOP, TWIN, WEB, FakeStore

from tonightly_gmaps.load import Source
from tonightly_gmaps.reader import FixtureReader
from tonightly_gmaps.takedown import Block

ALL = [ROOFTOP, GRILL, TWIN, NOWHERE]


class _During(FixtureReader):
    """Something changes in the database while page `at` is being read."""

    def __init__(self, at, change):
        super().__init__(WEB)
        self.at, self.change = at, change

    def read(self, url):
        page = super().read(url)
        if len(self.calls) == self.at:
            self.change()
        return page


def _pause(store):
    store.src = Source("src-gmaps", True, False)


def _opt_source_out(store):
    store.src = Source("src-gmaps", False, True)


def _remove_source(store):
    store.src = None


@pytest.mark.parametrize("change", [_pause, _opt_source_out, _remove_source])
@pytest.mark.parametrize("at, dry_run", [(1, False), (2, False), (2, True)])
def test_a_pause_during_a_run_stops_the_next_page_and_the_next_write(run_job, change, at, dry_run):
    """Page 1 is the rooftop's search, page 2 its place page: paused at 1, page 2 is not asked for;
    paused at 2, what page 2 gave is not written."""
    store = FakeStore()
    reader = _During(at, lambda: change(store))
    res = run_job(ALL, reader=reader, store=store, dry_run=dry_run)
    assert len(reader.calls) == at and res.counts["pages_asked"] == at
    assert store.written == [] and res.counts["would_write"] == 0
    assert res.state == "skipped" and any(ln.startswith("STOP") for ln in res.lines)


def test_a_pause_during_the_wait_stops_the_page(run_job, web):
    store = FakeStore()
    res = run_job(ALL, reader=web, store=store, sleep=lambda s: _pause(store))
    assert web.calls == [] and res.counts["pages_asked"] == 0


@pytest.mark.parametrize("at", [1, 2])
@pytest.mark.parametrize("change", [
    lambda s: s._blocks.append(Block(place_id=ROOFTOP.place_id)),
    lambda s: s._optouts.append(("test rooftop lounge", "venue")),
])
def test_a_takedown_or_opt_out_during_a_run_stops_that_place_only(run_job, change, at):
    store = FakeStore()
    reader = _During(at, lambda: change(store))
    res = run_job([ROOFTOP, GRILL], reader=reader, store=store)
    assert sum("Test+Rooftop" in url for url in reader.calls) == at
    assert [pid for pid, _ in store.written] == [GRILL.place_id]
    assert res.counts["taken_down"] == 1 and res.state == "done"
