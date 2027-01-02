from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

FIXTURES = Path(__file__).parent / "fixtures"
NAIROBI = ZoneInfo("Africa/Nairobi")
# Every offline test runs "as if" it is this moment, so fixtures never go stale.
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)


@pytest.fixture
def fixtures() -> Path:
    return FIXTURES


@pytest.fixture
def now() -> datetime:
    return NOW


@pytest.fixture
def fixture_links_checked(monkeypatch):
    """For writer tests, which need the fixture party to publish: its made-up Luma link counts as checked.
    The rule that Luma pages are never read is tested in test_ps206_event_sources.py."""
    from discovery.pipeline import PageLinkChecker

    real = PageLinkChecker.__call__

    def checked(self, url, item):
        return True if url.startswith("https://luma.com/fx") else real(self, url, item)

    monkeypatch.setattr(PageLinkChecker, "__call__", checked)


# ---------------------------------------------------------------- one store, two databases
#
# Store tests run on SQLite always, and on Postgres when DISCOVERY_TEST_DATABASE_URL names a test
# database built from supabase/migrations (scripts/test-db.sh). On Postgres the connection runs as
# the writer's narrow role, inside one transaction that is rolled back after the test, so the
# database is never changed.
import os  # noqa: E402

PG_URL = os.environ.get("DISCOVERY_TEST_DATABASE_URL")


def _pg_store():
    from discovery.db import connect_postgres
    from discovery.store import Store

    conn = connect_postgres(PG_URL)
    conn.no_commit = True  # one transaction for the whole test
    return Store(conn=conn)


@pytest.fixture(params=["sqlite", pytest.param("postgres", marks=pytest.mark.postgres)])
def make_store(request):
    if request.param == "postgres" and not PG_URL:
        pytest.skip("set DISCOVERY_TEST_DATABASE_URL to run the store tests on Postgres")
    made = []

    def factory():
        from discovery.store import Store

        for old in made:  # a new store starts empty, as a new SQLite store does
            if old.db.is_pg and not old.db.raw.closed:
                old.db.raw.rollback()
                old.db.close()
        s = _pg_store() if request.param == "postgres" else Store()
        made.append(s)
        return s

    yield factory
    for s in made:
        if s.db.is_pg and s.db.raw.closed:
            continue
        if s.db.is_pg:
            s.db.raw.rollback()
        s.db.close()


def checked_websites(store):
    """Every place's web address in this store counts as opened and found to be its own (pxl6r). For the tests about what a
    re-check does with a page: on Postgres a place's page is read only then. tests/test_pxl6r_own_website.py has the rule."""
    store.website_is_own = lambda item: True
    return store


# ---------------------------------------------------------------- no network in tests
#
# Every test runs with the network shut: a name lookup or a connection to anything but this machine
# fails at once with NetworkInTest. Saved fixture pages stand in for the web (fetch.fixture_transport).
# The Postgres tests reach a local database through libpq, which this guard does not touch.
import socket as _socket  # noqa: E402


class NetworkInTest(RuntimeError):
    """A test tried to reach the network."""


_LOCAL = ("localhost", "127.0.0.1", "::1", "", None)


def _is_local(host) -> bool:
    return host in _LOCAL or (isinstance(host, str) and host.startswith("127."))


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    real_getaddrinfo = _socket.getaddrinfo
    real_connect = _socket.socket.connect

    def getaddrinfo(host, *a, **k):
        if not _is_local(host):
            raise NetworkInTest(f"name lookup of {host!r} in a test")
        return real_getaddrinfo(host, *a, **k)

    def connect(self, address):
        if self.family in (_socket.AF_INET, _socket.AF_INET6) and not _is_local(address[0]):
            raise NetworkInTest(f"connection to {address!r} in a test")
        return real_connect(self, address)

    monkeypatch.setattr(_socket, "getaddrinfo", getaddrinfo)
    monkeypatch.setattr(_socket.socket, "connect", connect)
    yield
