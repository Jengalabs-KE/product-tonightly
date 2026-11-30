"""Deletion rules on landing files, without a database."""

from datetime import UTC, datetime, timedelta

import duckdb
import pytest

from tonightly_warehouse.lake import Lake
from tonightly_warehouse.specs import BY_NAME
from tonightly_warehouse.tombstones import Ledger

T0 = datetime(2026, 11, 1, tzinfo=UTC)
ALICE = "00000000-0000-4000-8000-0000000000a1"
BOB = "00000000-0000-4000-8000-0000000000b0"
PLACE = "00000000-0000-4000-8000-0000000000c1"
OTHER = "00000000-0000-4000-8000-0000000000c2"
VENDOR = "00000000-0000-4000-8000-0000000000d1"
OPEN = "00000000-0000-4000-8000-0000000000d2"


@pytest.fixture
def setup(tmp_path):
    lake = Lake(tmp_path)
    con = duckdb.connect()
    con.execute("set timezone = 'UTC'")

    def put(table, rows_sql):
        f = lake.landing_dir(table) / "b1.parquet"
        con.execute(f"copy ({rows_sql}) to '{f}' (format parquet)")
    return lake, con, put


def count(con, lake, table, where="true"):
    return con.execute(f"select count(*) from read_parquet('{lake.landing_glob(table)}') where {where}").fetchone()[0]


def test_account_deletion_removes_owned_rows_and_blanks_mentions(setup):
    lake, con, put = setup
    put("votes", f"select * from (values ('{ALICE}'::uuid, 'love'), ('{BOB}'::uuid, 'in')) t(user_pid, value)")
    put("plans", f"select uuid() as id, '{ALICE}'::uuid as organiser_pid, now() as _changed_at")
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('user', ?, null, ?, ?)", [ALICE, T0, T0])
    assert led.rewrite_landing(BY_NAME["votes"]) == {"dropped": 1, "blanked": 0}
    assert led.rewrite_landing(BY_NAME["plans"]) == {"dropped": 0, "blanked": 1}
    assert count(con, lake, "votes") == 1
    assert count(con, lake, "votes", f"user_pid = '{ALICE}'") == 0
    assert count(con, lake, "plans") == 1
    assert count(con, lake, "plans", "organiser_pid is null") == 1


def test_source_purge_only_removes_that_source_and_only_older_rows(setup):
    lake, con, put = setup
    put("place_ratings_external", f"""select * from (values
        (uuid(), '{PLACE}'::uuid, '{VENDOR}'::uuid, timestamptz '{T0 - timedelta(days=3)}'),
        (uuid(), '{PLACE}'::uuid, '{OPEN}'::uuid, timestamptz '{T0 - timedelta(days=3)}'),
        (uuid(), '{OTHER}'::uuid, '{VENDOR}'::uuid, timestamptz '{T0 + timedelta(days=3)}'))
        t(id, place_id, source_id, _changed_at)""")
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('purge', ?, null, ?, ?)", [VENDOR, T0, T0])
    led.rewrite_landing(BY_NAME["place_ratings_external"])
    # The vendor's row from before the purge goes; the open source's row and the vendor's later row stay.
    assert count(con, lake, "place_ratings_external") == 2
    assert count(con, lake, "place_ratings_external", f"source_id = '{VENDOR}' and _changed_at < '{T0}'") == 0


def test_listing_versions_before_a_purge_go_and_the_refreshed_one_stays(setup):
    lake, con, put = setup
    put("places", f"""select * from (values
        ('{PLACE}'::uuid, 'food', timestamptz '{T0 - timedelta(days=9)}'),
        ('{PLACE}'::uuid, 'drinks', timestamptz '{T0 - timedelta(days=2)}'),
        ('{OTHER}'::uuid, 'food', timestamptz '{T0 - timedelta(days=2)}')) t(id, category, _changed_at)""")
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('source_rows', ?, ?, ?, ?)", [PLACE, VENDOR, T0, T0])
    led.rewrite_landing(BY_NAME["places"])
    assert count(con, lake, "places", f"id = '{PLACE}'") == 0
    assert count(con, lake, "places", f"id = '{OTHER}'") == 1
    # The current row read again after the purge is stamped at the purge, so later rewrites keep it.
    f = lake.landing_dir("places") / "refresh.parquet"
    con.execute(f"copy (select '{PLACE}'::uuid as id, 'food' as category, timestamptz '{T0}' as _changed_at) to '{f}'")
    led.rewrite_landing(BY_NAME["places"])
    assert count(con, lake, "places", f"id = '{PLACE}'") == 1


def test_export_batches_are_filtered_by_the_ledger(setup):
    lake, con, _ = setup
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('user', ?, null, ?, ?)", [ALICE, T0, T0])
    con.execute(f"create temp table batch as select *, null::uuid as place_id, null::uuid as event_id "
                f"from (values ('{ALICE}'::uuid, 'x'), ('{BOB}'::uuid, 'y')) t(user_pid, name)")
    assert led.filter(BY_NAME["events_raw"], "batch") == 1
    assert con.execute("select count(*) from batch").fetchone()[0] == 1


def test_ledger_survives_a_restart(setup):
    lake, con, _ = setup
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('user', ?, null, ?, ?)", [ALICE, T0, T0])
    led.save()
    con2 = duckdb.connect()
    Ledger(lake, con2)
    assert con2.execute("select count(*) from ledger").fetchone()[0] == 1
