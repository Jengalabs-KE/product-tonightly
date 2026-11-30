"""Shared test set-up. Integration tests need tonightly_b32 built by bin/rebuild-fixtures.sh (bin/test.sh does it)."""

from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path

import psycopg
import pytest

from tonightly_warehouse.db import Config
from tonightly_warehouse.lake import Lake


def pytest_configure(config):
    config.addinivalue_line("markers", "integration: needs the local stack and tonightly_b32 with fixture data")


def _db_ready() -> str | None:
    url = os.environ.get("WAREHOUSE_DATABASE_URL")
    if not url or "tonightly_b32" not in url:
        return None
    try:
        with psycopg.connect(url, connect_timeout=3) as c:
            n = c.execute("select count(*) from public.places where name is not null").fetchone()[0]
            return url if n > 0 else None
    except psycopg.Error:
        return None


@pytest.fixture(scope="session")
def db_url() -> str:
    url = _db_ready()
    if not url:
        pytest.skip("tonightly_b32 with fixture data is not available (run bin/rebuild-fixtures.sh)")
    return url


@pytest.fixture(scope="session")
def lake_dir(tmp_path_factory) -> Path:
    return tmp_path_factory.mktemp("lake")


@pytest.fixture
def cfg(db_url) -> Config:
    return Config(db_url, "tonightly_warehouse", datetime.now(UTC))


@pytest.fixture(scope="session")
def lake(lake_dir) -> Lake:
    return Lake(lake_dir)


@pytest.fixture(scope="session")
def names() -> list[str]:
    f = Path(__file__).resolve().parents[1] / ".cache" / "names.txt"
    return [n for n in f.read_text().split() if n] if f.exists() else []


def owner(db_url: str) -> psycopg.Connection:
    """The migration owner, for setting up drills (never used by the warehouse itself)."""
    return psycopg.connect(db_url, autocommit=True)
