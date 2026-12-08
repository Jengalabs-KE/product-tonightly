"""Shared test helpers: made-up deliveries and an in-memory store with the importer's rules.

Everything here is invented. Web addresses end in `.example`; no real person or venue appears.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest

from tonightly_own.shared import match
from tonightly_own.store import Blocks, PlaceInfo, SourceInfo, Stopped


def pytest_collection_modifyitems(config, items):
    for item in items:
        if "db_url" in item.fixturenames:
            item.add_marker(pytest.mark.db)


@pytest.fixture(scope="session")
def db_url() -> str:
    """A test database copy. Database tests skip themselves when none is there."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("OWN_TEST_DB_URL")
    if not url:
        pytest.skip("no test database (set OWN_TEST_DB_URL to a tonightly_own* copy on the server)")
    if not url.rstrip("/").rsplit("/", 1)[-1].startswith("tonightly_own"):
        pytest.skip("database tests run only against tonightly_own*, never the shared database")
    try:
        psycopg.connect(url, connect_timeout=3).close()
    except psycopg.OperationalError as exc:
        pytest.skip(f"test database not reachable: {exc}")
    return url


# Deliveries -------------------------------------------------------------------------------------

FORMATS = {"places": "own-places-v1", "reviews": "own-reviews-v1", "events": "own-events-v1", "trends": "own-trends-v1"}
FETCHED = "2026-12-07T19:20:00+03:00"


def place_rec(n: int = 1, **kw: Any) -> dict:
    rec = {
        "external_id": f"plc-{n:04d}-example",
        "name": f"Made-up Place {n}",
        "lat": -1.26 - n / 10000,
        "lng": 36.80,
        "category_raw": "Cafe",
        "country": "KE",
        "website": f"https://place-{n}.example",
        "status": "open",
        "rating": 4.2,
        "rating_count": 100,
        "fetched_at": FETCHED,
    }
    rec.update(kw)
    return rec


def deliver(
    root: Path,
    records: list[dict] | list[str],
    *,
    kind: str = "places",
    key: str = "own.web.example",
    platform: str = "web",
    name: str = "delivery-1",
    records_count: int | None = None,
    sha: str | None = None,
) -> Path:
    """Writes one delivery folder (manifest.json and data.jsonl) and returns it."""
    folder = root / name
    folder.mkdir(parents=True)
    lines = [r if isinstance(r, str) else json.dumps(r) for r in records]
    data = ("\n".join(lines) + "\n").encode()
    (folder / "data.jsonl").write_bytes(data)
    manifest = {
        "source_key": key,
        "kind": kind,
        "format": FORMATS[kind],
        "platform": platform,
        "market": "KE",
        "collected_from": "2026-12-06",
        "collected_to": "2026-12-07",
        "records": len(lines) if records_count is None else records_count,
        "data_sha256": sha or hashlib.sha256(data).hexdigest(),
    }
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    return folder


# The in-memory store ----------------------------------------------------------------------------


def own_source(**kw: Any) -> SourceInfo:
    base = {
        "id": "00000000-0000-4000-8000-00000000a001",
        "key": "own.web.example",
        "type": "own",
        "licence_class": "own_collected",
        "paused": False,
        "opted_out": False,
        "market_switches": {"KE": True},
        "platform": "web",
        "kinds": ("places", "reviews", "events", "trends"),
        "onboarded": False,
        "reliability": 0.6,
        "purged": False,
        "credit_label": "Made-up web pages",
    }
    base.update(kw)
    return SourceInfo(**base)


class FakeRunLog:
    def __init__(self, store: FakeStore, src: SourceInfo, mode: str, **kw: Any) -> None:
        self.id = str(uuid.uuid4())
        self.row = {"id": self.id, "source": src.key, "mode": mode, **kw, "state": "running"}
        store.run_logs.append(self.row)

    def finish(self, state: str, counts: dict, errors: list[str]) -> None:
        self.row.update(state=state, counts=dict(counts), errors=list(errors))


class FakeTx:
    def __init__(self, s: dict, fail_after: int | None, switched_off: bool = False) -> None:
        self.s = s
        self.fail_after = fail_after
        self.switched_off = switched_off

    def _tick(self) -> None:
        if self.switched_off:  # B08's triggers: no write to a paused source (55000)
            raise Stopped("source is switched off: writes are refused")
        self.s["writes"] += 1
        if self.fail_after is not None and self.s["writes"] > self.fail_after:
            raise RuntimeError("made-up failure midway")

    def city_of(self, lat: float, lng: float) -> tuple[str, str] | None:
        return ("nairobi", "KE") if -1.5 < lat < -1.0 and 36.5 < lng < 37.1 else None

    def optouts(self) -> list[tuple[str, str]]:
        return list(self.s["optouts"])

    def blocks(self, platform: str) -> Blocks:
        return self.s["blocks"]

    def candidates(self, src, places) -> dict[str, list[match.Candidate]]:
        return {p.external_id: list(self.s["cands"].get(p.external_id, [])) for p in places}

    def places_info(self, ids: list[str]) -> dict[str, PlaceInfo]:
        return {i: self.s["places"][i] for i in ids if i in self.s["places"]}

    def known(self, src, kind: str, external_ids: list[str]) -> dict[str, str]:
        return {x: self.s["known"][(kind, x)] for x in external_ids if (kind, x) in self.s["known"]}

    def exists(self, kind: str, ids: list[str]) -> set[str]:
        return {i for i in ids if i in self.s["places"]}

    def item_market(self, kind: str, item_id: str) -> tuple[str | None, str | None]:
        p = self.s["places"].get(item_id)
        return (p.city, p.country) if p else (None, None)

    def write_values(self, src, place_id, p, confidence, hold_status) -> int:
        cols = p.columns()
        if hold_status:
            cols.pop("status", None)
        for field, value in cols.items():
            self._tick()
            self.s["values"].append(
                {
                    "place_id": place_id,
                    "field": field,
                    "value": value,
                    "source_id": src.id,
                    "licence_class": src.licence_class,
                    "fetched_at": p.fetched_at,
                    "confidence": confidence,
                }
            )
        return len(cols)

    def link(self, src, place_id, p, release) -> None:
        self._tick()
        self.s["links"].append({"place_id": place_id, "external_id": p.external_id, "facts": p.facts()})
        self.s["known"][("place", p.external_id)] = place_id

    def new_place(self, src, p) -> str:
        self._tick()
        pid = str(uuid.uuid4())
        self.s["places"][pid] = PlaceInfo(pid, "live", p.status, p.name, city="nairobi", country="KE")
        return pid

    def queue(self, src, p, signal, reason, decision) -> bool:
        self._tick()
        self.s["queue"].append({"external_id": p.external_id, "signal": signal, "reason": reason})
        return True

    def old_ratings(self, src, place_ids):
        return {i: self.s["ratings"][i] for i in place_ids if i in self.s["ratings"]}

    def write_rating(self, src, place_id, p) -> None:
        self._tick()
        self.s["ratings"][place_id] = (p.rating, p.rating_count)

    def hold_rating(self, src, place_id, old, p, reasons, run_id) -> None:
        self._tick()
        self.s["holds"].append(
            {"place_id": place_id, "old": old, "new": (p.rating, p.rating_count), "reasons": reasons}
        )

    def jump_config(self) -> dict:
        return {}

    def review_text_on(self, src, place_id, market) -> bool:
        return self.s["review_text_on"]

    def replace_excerpts(self, src, place_id, excerpts, market) -> int:
        self._tick()
        self.s["excerpts"][place_id] = list(excerpts)
        return len(excerpts)

    def forget(self, src, place_ids) -> int:
        self._tick()
        self.s["values"] = [v for v in self.s["values"] if v["place_id"] not in place_ids]
        return len(place_ids)

    def write_event(self, src, e, venue_place_id, publish) -> str:
        self._tick()
        self.s["events"].append({"event": e, "venue": venue_place_id})
        return "queued"

    def write_trends(self, src, rows) -> dict[str, int]:
        self._tick()
        self.s["trends"].extend(rows)
        return {"written": len(rows), "skipped": 0}


class FakeStore:
    """The importer's view of the database, in memory. A transaction is a copy that is kept only
    when the block ends without an error and the run is not a dry run."""

    def __init__(self, *sources: SourceInfo) -> None:
        self.sources = {s.key: s for s in (sources or (own_source(),))}
        self.run_logs: list[dict] = []
        self.fail_after: int | None = None
        self.state: dict[str, Any] = {
            "writes": 0,
            "optouts": [],
            "blocks": Blocks(),
            "cands": {},
            "places": {},
            "known": {},
            "values": [],
            "links": [],
            "queue": [],
            "ratings": {},
            "holds": [],
            "excerpts": {},
            "events": [],
            "trends": [],
            "review_text_on": False,
        }

    def add_place(self, name: str = "Made-up Place 1", **kw: Any) -> str:
        pid = kw.pop("id", None) or str(uuid.uuid4())
        self.state["places"][pid] = PlaceInfo(
            pid, kw.pop("listing", "live"), kw.pop("status", "open"), name, city="nairobi", country="KE", **kw
        )
        return pid

    def source(self, key: str) -> SourceInfo | None:
        return self.sources.get(key)

    def run_log(self, src: SourceInfo, mode: str, **kw: Any) -> FakeRunLog:
        return FakeRunLog(self, src, mode, **kw)

    @contextmanager
    def transaction(self, src: SourceInfo, *, dry_run: bool) -> Iterator[FakeTx]:
        work = copy.deepcopy(self.state)
        yield FakeTx(work, self.fail_after, src.paused or src.opted_out)
        if not dry_run:
            self.state = work

    def stored_text(self) -> str:
        """Everything the store holds, as one string, to search for data that must not be there."""
        return json.dumps({k: v for k, v in self.state.items() if k != "places"}, default=str)


def now() -> datetime:
    return datetime.now(UTC)
