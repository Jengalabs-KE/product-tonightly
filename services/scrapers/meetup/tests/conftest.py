"""Shared test pieces: an open job config, a stand-in for Nilay's yes, and a fake web that records every call.

Everything runs offline: SQLite in memory, a fake transport, a fake clock. People and events are made up.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from discovery import fetch as discovery_fetch
from discovery import sites
from discovery.fetch import Response
from discovery.optout import OptOutList
from discovery.store import Store

from scrape_meetup.config import Permission, load_config

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2027, 6, 1, 9, 0, tzinfo=ZoneInfo("Africa/Nairobi"))
ROBOTS = "https://www.meetup.com/robots.txt"
E1 = "https://www.meetup.com/nairobi-example-makers/events/300000001/"
E4 = "https://www.meetup.com/nairobi-example-readers/events/300000004/"
GROUP = "https://www.meetup.com/nairobi-example-makers/events/"
ROBOTS_OK = "User-agent: *\nDisallow: /n/*\nDisallow: */events/rss/*\n"


def page(name: str) -> str:
    return (FIXTURES / "pages" / name).read_text()


@dataclass
class FakeWeb:
    """URL -> Response (or an exception to raise). Records each call with the fake clock's time."""

    routes: dict[str, object] = field(default_factory=dict)
    calls: list[tuple[str, float, dict]] = field(default_factory=list)
    t: float = 1000.0

    def clock(self) -> float:
        return self.t

    def sleep(self, s: float) -> None:
        self.t += s

    def transport(self, url: str, headers: dict[str, str], timeout: float) -> Response:
        self.calls.append((url, self.t, dict(headers)))
        r = self.routes.get(url)
        if isinstance(r, Exception):
            raise r
        if r is None:
            return Response(url=url, status=404, text="", final_url=url)
        return r

    def urls(self) -> list[str]:
        return [u for u, _, _ in self.calls]

    def event_page_calls(self) -> list[str]:
        return [u for u in self.urls() if not u.endswith("/robots.txt")]


def ok(url: str, text: str, ctype: str = "text/html") -> Response:
    return Response(url=url, status=200, text=text, content_type=ctype, final_url=url)


@pytest.fixture
def web() -> FakeWeb:
    w = FakeWeb()
    w.routes[ROBOTS] = ok(ROBOTS, ROBOTS_OK, "text/plain")
    w.routes[E1] = ok(E1, page("event-westlands.html"))
    w.routes[E4] = ok(E4, page("event-kilimani.html"))
    return w


@pytest.fixture
def said_yes(monkeypatch):
    """Stands in for the sites.py change Nilay's yes would need: Meetup leaves the "never read" list.
    Patched where discovery looks it up (the site list and the fetcher), nowhere else."""
    real = sites.no_parser_site

    def no_parser_site(url: str):
        s = real(url)
        return None if s is not None and s.name == "meetup" else s

    monkeypatch.setattr(sites, "no_parser_site", no_parser_site)
    monkeypatch.setattr(discovery_fetch, "no_parser_site", no_parser_site)


@pytest.fixture
def committed():
    return load_config()


@pytest.fixture
def open_cfg(committed):
    """The committed config with the job's own switch on and the terms allowed: only the site list is closed."""
    return replace(committed, enabled=True, pages=(E1, E4), gap_seconds=10.0,
                   terms=replace(committed.terms, verdict="allowed"), permission=Permission())


@pytest.fixture
def store():
    s = Store(":memory:")
    yield s
    s.close()


@pytest.fixture
def optout():
    o = OptOutList()
    o.path = None
    return o
