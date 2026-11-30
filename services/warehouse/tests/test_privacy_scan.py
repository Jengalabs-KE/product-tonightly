"""The privacy scan must catch each kind of leak (a check that never fires proves nothing)."""

import duckdb
import pytest

from tonightly_warehouse.lake import Lake
from tonightly_warehouse.privacy import scan


def write(lake: Lake, table: str, sql: str) -> None:
    f = lake.landing_dir(table) / "b.parquet"
    duckdb.connect().execute(f"copy ({sql}) to '{f}' (format parquet)")


@pytest.fixture
def lake(tmp_path):
    return Lake(tmp_path)


def test_clean_files_pass(lake):
    write(lake, "plans", "select uuid() as id, 'dinner' as occasion, 0.87::double as confidence, "
                         "timestamptz '2026-11-30 10:00:00+00' as created_at, 'a3f9c1d2e4b5a6c7d8e9f0a1b2c3d4e5' as value_hash")
    write(lake, "areas", "select uuid() as id, 'Westlands' as name")
    write(lake, "events_raw", "select uuid() as id, 'vote_cast' as name, '{\"position\": 3}'::json as properties")
    assert scan(lake, ["Amani"]) == []


@pytest.mark.parametrize("sql, what", [
    ("select 'call +254712345678' as note_x", "phone number"),
    ("select '0712 345 678' as x", "phone number"),
    ("select 'amani@example.test' as x", "email address"),
    ("select '-1.29210, 36.82190' as x", "coordinate pair"),
    ("select -1.292134::double as x", "numbers that look like coordinates"),
    ("select 36.821946::double as x", "numbers that look like coordinates"),
    ("select ['ok', '+254700000001'] as x", "phone number"),
    ("select '{\"who\": \"amani@example.test\"}'::json as x", "email address"),
    ("select 'x'::blob as x", "blob column"),
    ("select 'Amani' as first_name", "column named like personal data"),
    ("select 'Westlands' as address", "column named like personal data"),
    ("select 1.0::double as latitude", "column named like personal data"),
])
def test_each_leak_is_found(lake, sql, what):
    write(lake, "plans", sql)
    found = scan(lake)
    assert any(what in f["what"] for f in found), found


def test_names_from_the_list_are_found(lake):
    write(lake, "plans", "select 'Dinner with Wanjiru' as occasion")
    assert any(f["what"] == "a person's name" for f in scan(lake, ["Wanjiru"]))
    assert scan(lake, []) == []
