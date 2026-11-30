from __future__ import annotations

import os

import pytest


def pytest_collection_modifyitems(config, items):
    for item in items:
        if "db" in item.fixturenames or "db_url" in item.fixturenames:
            item.add_marker(pytest.mark.db)


@pytest.fixture(scope="session")
def db_url() -> str:
    """The test database (tonightly_b27). Database tests skip themselves when it is not there."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("VENDOR_TEST_DB_URL") or os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("no test database (run bin/test-db.sh, then bin/run.sh --pytest)")
    if not url.rstrip("/").rsplit("/", 1)[-1].startswith("tonightly_b27"):
        pytest.skip("database tests run only against tonightly_b27*, never the shared database")
    try:
        psycopg.connect(url, connect_timeout=3).close()
    except psycopg.OperationalError as exc:
        pytest.skip(f"test database not reachable: {exc}")
    return url
