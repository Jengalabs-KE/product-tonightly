from __future__ import annotations

import os
from pathlib import Path

import duckdb
import pytest

FIXTURE = Path(__file__).parent / "fixtures" / "overture_places_sample.ndjson"


@pytest.fixture()
def src_con() -> duckdb.DuckDBPyConnection:
    """DuckDB with relation `src` holding the fixture in Overture's nested shape."""
    con = duckdb.connect()
    con.execute(f"CREATE TABLE src AS SELECT * FROM read_json('{FIXTURE}', format = 'newline_delimited')")
    return con


@pytest.fixture()
def db_conn():
    """Postgres connection for load tests. Everything is rolled back afterwards."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("DATABASE_URL not set (start the local database with pnpm db:start)")
    try:
        conn = psycopg.connect(url, connect_timeout=3)
    except psycopg.OperationalError as exc:
        pytest.skip(f"database not reachable: {exc}")
    try:
        yield conn
    finally:
        conn.rollback()
        conn.close()
