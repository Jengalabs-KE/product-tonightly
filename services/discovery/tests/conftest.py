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
    conn.commit = lambda: None  # one transaction for the whole test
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
