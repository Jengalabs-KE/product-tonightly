"""Shared helpers: made-up fixture pages, a recording transport, a fake clock. Offline, SQLite only."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import pytest
from discovery import sites as discovery_sites
from discovery.fetch import Response, fixture_transport
from discovery.optout import OptOutList
from discovery.store import Store

from scrape_listings.config import DEFAULT_CONFIG, load_sites
from scrape_listings.job import run_job

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime.fromisoformat((FIXTURES / "now.txt").read_text().strip())
REAL_SITES = dict(discovery_sites.SITES)  # discovery's list as shipped, never-read entries included
GUARDED = ("kenyabuzz", "myjiji")


@pytest.fixture(autouse=True)
def guard_lifted(monkeypatch):
    """Discovery never reads KenyaBuzz or Myjiji. Most tests here are about what the readers do if that is ever
    changed by a decision, so they take the two entries out; the guard itself is tested with `real_guard`."""
    for name in GUARDED:
        monkeypatch.delitem(discovery_sites.SITES, name)


@pytest.fixture
def real_guard(guard_lifted, monkeypatch):
    for name in GUARDED:
        monkeypatch.setitem(discovery_sites.SITES, name, REAL_SITES[name])


def fail_transport(url, headers, timeout):  # noqa: ARG001
    raise AssertionError(f"no request may be made, but {url} was asked for")


@dataclass
class FakeClock:
    t: float = 1000.0

    def __call__(self) -> float:
        return self.t

    def sleep(self, s: float) -> None:
        self.t += max(0.0, s)


@dataclass
class Web:
    """Serves the fixture pages, with per-URL overrides, and records every call (URL, headers, clock time)."""

    clock: FakeClock = field(default_factory=FakeClock)
    overrides: dict[str, Response] = field(default_factory=dict)
    calls: list[tuple[str, dict, float]] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._base = fixture_transport(FIXTURES)

    def __call__(self, url, headers, timeout):
        self.calls.append((url, dict(headers), self.clock()))
        if url in self.overrides:
            r = self.overrides[url]
            return Response(url=url, status=r.status, text=r.text, content_type=r.content_type,
                            final_url=r.final_url or url, location=r.location, headers=dict(r.headers))
        return self._base(url, headers, timeout)

    def urls(self) -> list[str]:
        return [c[0] for c in self.calls]

    def on_host(self, host: str) -> list[str]:
        return [u for u in self.urls() if host in u]

    def pages_on_host(self, host: str) -> list[str]:
        return [u for u in self.on_host(host) if not u.endswith("/robots.txt")]


@pytest.fixture
def fixture_sites():
    return load_sites(FIXTURES / "sites.toml")


@pytest.fixture
def shipped_sites():
    return load_sites(DEFAULT_CONFIG)


@pytest.fixture
def web():
    return Web()


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path / "listings.db")
    yield s
    s.close()


def run(sites, web, store, *, dry_run=True, optout=None, **kw):
    return run_job(sites, store=store, transport=web, optout=optout or OptOutList(), now=NOW, dry_run=dry_run,
                   sleep=web.clock.sleep, clock=web.clock, data_dir=FIXTURES, **kw)


def site_result(report, name):
    return next(s for s in report.sites if s.name == name)
