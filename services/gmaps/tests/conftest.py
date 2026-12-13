from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from tonightly_gmaps.load import LoadRow, Source
from tonightly_gmaps.reader import FixtureReader
from tonightly_gmaps.takedown import Block

HERE = Path(__file__).resolve().parent
PAGES = HERE / "fixtures" / "pages"
TARGETS = HERE / "fixtures" / "targets.txt"
TODAY = date(2026, 12, 9)


def clearance_data(**over) -> dict:
    d = {
        "source": "google_maps_web",
        "checked_on": "2026-12-08",
        "robots": {"verdict": "allows"},
        "terms": {"verdict": "allows"},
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

    def read(self, google_place_id: str, url: str) -> dict:
        raise AssertionError("the reader was called: a request would have been made")


def exploding_store():
    raise AssertionError("the database was opened")


class FakeStore:
    """In memory. `places` maps Google place IDs to our place ids."""

    def __init__(self, paused=False, opted_out=False, places=None, blocks=None, present=True):
        self.src = Source("src-gmaps", paused, opted_out) if present else None
        self.places = places or {}
        self._blocks = blocks or []
        self.written: list[tuple[str, list[LoadRow]]] = []
        self.closed = False

    def source(self):
        return self.src

    def blocks(self) -> list[Block]:
        return self._blocks

    def find_place(self, gid):
        return self.places.get(gid)

    def write(self, place_id, rows):
        self.written.append((place_id, rows))

    def close(self):
        self.closed = True


@pytest.fixture
def pages_reader():
    return FixtureReader(PAGES)
