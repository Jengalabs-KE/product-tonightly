"""Retention, daily totals and compaction on landing files, without a database."""

from datetime import UTC, datetime, timedelta

import duckdb
import pytest

from tonightly_warehouse import build
from tonightly_warehouse.lake import Lake
from tonightly_warehouse.specs import BY_NAME

NOW = datetime(2029, 1, 10, 12, tzinfo=UTC)
OLD = NOW - timedelta(days=800)
U1 = "00000000-0000-4000-8000-0000000000a1"
U2 = "00000000-0000-4000-8000-0000000000a2"


@pytest.fixture
def lake(tmp_path):
    return Lake(tmp_path)


def put(lake, table, name, sql):
    f = lake.landing_dir(table) / f"{name}.parquet"
    duckdb.connect().execute(f"set timezone = 'UTC'; copy ({sql}) to '{f}' (format parquet)")


def test_old_events_become_daily_totals_once(lake):
    put(lake, "cities", "a", "select uuid() as id, 'Africa/Nairobi' as time_zone")
    e1 = f"('00000000-0000-4000-8000-000000000e01'::uuid, timestamptz '{OLD.isoformat()}', '{U1}'::uuid)"
    e2 = f"('00000000-0000-4000-8000-000000000e02'::uuid, timestamptz '{(OLD + timedelta(minutes=5)).isoformat()}', '{U1}'::uuid)"
    cols = "t(id, occurred_at, user_pid)"
    rest = "'map_opened' as name, 'ios' as platform, null::uuid as city_id"
    # Two nightly files that overlap: e2 is in both.
    put(lake, "events_raw", "20270101-export", f"select *, {rest} from (values {e1}, {e2}) {cols}")
    put(lake, "events_raw", "20270102-export", f"select *, {rest} from (values {e2}) {cols}")
    con = duckdb.connect()
    assert build.age_events(lake, con, NOW) == 2
    agg = con.execute(f"select events, users from read_parquet('{lake.root / 'state' / 'agg_interaction_daily.parquet'}')").fetchall()
    assert agg == [(2, 1)]
    # A rerun adds nothing, and the rows are gone from the files.
    assert build.age_events(lake, duckdb.connect(), NOW) == 0
    assert duckdb.connect().execute(f"select count(*) from read_parquet('{lake.landing_glob('events_raw')}')").fetchone()[0] == 0


def test_retention_keeps_the_newest_version(lake):
    old1, old2 = OLD, OLD + timedelta(days=1)
    put(lake, "taste_profiles", "a", f"""select * from (values ('{U1}'::uuid, timestamptz '{old1.isoformat()}'),
        ('{U1}'::uuid, timestamptz '{old2.isoformat()}'), ('{U2}'::uuid, timestamptz '{old1.isoformat()}')) t(user_pid, _changed_at)""")
    assert build._prune_table(lake, duckdb.connect(), BY_NAME["taste_profiles"], NOW - timedelta(days=366)) == 1
    left = duckdb.connect().execute(f"select user_pid, _changed_at from read_parquet('{lake.landing_glob('taste_profiles')}') "
                                    "order by 1, 2").fetchall()
    assert len(left) == 2  # U1's newest and U2's only version stay


def test_compaction_keeps_every_version_and_the_later_tie(lake, monkeypatch):
    monkeypatch.setattr(build, "COMPACT_AFTER_FILES", 2)
    t = "2027-01-01 00:00:00+00"
    for i, cat in enumerate(["food", "drinks", "food"]):
        put(lake, "places", f"2027010{i + 1}T000000000000-export",
            f"select '{U1}'::uuid as id, '{cat}' as category, timestamptz '{t}' + interval '{i // 2} day' as _changed_at")
    con = duckdb.connect()
    assert build.compact(lake, con, NOW) == {"places": 3}
    rows = duckdb.connect().execute(f"select category, _changed_at from read_parquet('{lake.landing_glob('places')}') "
                                    "order by 2").fetchall()
    # Day 0: two versions tied (food, drinks); the later file's (drinks) is kept. Day 1: food.
    assert [r[0] for r in rows] == ["drinks", "food"]
    assert len(lake.landing_files("places")) == 1
