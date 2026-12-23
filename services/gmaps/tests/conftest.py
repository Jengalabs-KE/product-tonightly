from __future__ import annotations

import json
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from tonightly_gmaps import job
from tonightly_gmaps.cli import read_targets
from tonightly_gmaps.load import LoadRow, Source
from tonightly_gmaps.match import Target
from tonightly_gmaps.reader import FixtureReader
from tonightly_gmaps.state import State
from tonightly_gmaps.takedown import Block

HERE = Path(__file__).resolve().parent
PAGES = HERE / "fixtures" / "pages"  # record dicts, for shape()
WEB = HERE / "fixtures" / "web"  # made-up pages, for the parser and the job
TARGETS = HERE / "fixtures" / "targets.jsonl"
TODAY = date(2026, 12, 23)

ROOFTOP, GRILL, TWIN, NOWHERE = read_targets(str(TARGETS))
ROOFTOP_GID = "ChIJTestPlaceAAA1"


def target(n: int, name: str, **over) -> Target:
    d = {"place_id": f"00000000-0000-4000-8000-{n:012d}", "name": name, "lat": -1.29, "lng": 36.82,
         "category": "drinks", "city": "Nairobi"}
    d.update(over)
    return Target(**d)


def clearance_data(**over) -> dict:
    d = {
        "source": "google_maps_web",
        "checked_on": "2026-12-08",
        "robots": {"verdict": "allows"},
        "terms": {"verdict": "forbids"},
        "owner_decision": {"who": "A Test Owner", "date": "2026-12-22", "words": "read it", "decision": "DECISIONS #46"},
        "allowed": True,
        "expires_after_days": 30,
    }
    d.update(over)
    return d


@pytest.fixture
def write_clearance(tmp_path):
    def make(**over) -> Path:
        p = tmp_path / "clearance.json"
        p.write_text(json.dumps(clearance_data(**over)), encoding="utf-8")
        return p

    return make


class ExplodingReader:
    name = "must-not-be-called"

    def robots(self):
        raise AssertionError("robots.txt was fetched: a request would have been made")

    def read(self, url):
        raise AssertionError("the reader was called: a request would have been made")

    def close(self):
        pass


def exploding_store():
    raise AssertionError("the database was opened")


class FakeStore:
    """In memory. `linked` maps Google IDs to our place ids already holding them."""

    def __init__(self, paused=False, opted_out=False, targets=(), linked=None, blocks=None, optouts=None,
                 present=True, neighbours=(), handles=None):
        self.src = Source("src-gmaps", paused, opted_out) if present else None
        self.handles = handles or {}  # our place id -> {"instagram", "external_ids"} on file
        self._targets = list(targets)
        self.linked = linked or {}
        self._blocks = blocks or []
        self._optouts = optouts or []
        self.neighbours = list(neighbours)
        self.written: list[tuple[str, list[LoadRow]]] = []
        self.closed = False

    def source(self):
        return self.src

    def blocks(self) -> list[Block]:
        return self._blocks

    def optouts(self):
        return self._optouts

    def targets(self):
        return self._targets

    def with_handles(self, targets):
        return [replace(t, **self.handles.get(t.place_id, {})) for t in targets]

    def nearby(self, t):
        return self.neighbours

    def find_place(self, gid):
        return self.linked.get(gid)

    def write(self, place_id, rows):
        self.written.append((place_id, rows))

    def close(self):
        self.closed = True


@pytest.fixture
def web():
    return FixtureReader(WEB)


@pytest.fixture
def run_job(write_clearance, tmp_path):
    """One run with fakes. State lives in a temporary folder, so a second run remembers the first."""

    def run(targets, reader=None, store=None, today=TODAY, **kw):
        store = store if store is not None else FakeStore()
        kw.setdefault("sleep", lambda s: None)
        kw.setdefault("clearance_path", write_clearance())
        return job.run(targets, reader=reader or FixtureReader(WEB), store_factory=lambda: store,
                       state_factory=lambda: State(tmp_path / "state", today), today=today, **kw)

    return run
