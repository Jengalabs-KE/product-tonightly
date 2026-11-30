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


def test_compaction_merges_new_files_by_month(lake, monkeypatch):
    monkeypatch.setattr(build, "COMPACT_AFTER_FILES", 2)
    # Jan: two versions tied on _changed_at (food, then drinks in a later file); Feb: one version.
    stamps = ["2027-01-05 00:00:00+00", "2027-01-05 00:00:00+00", "2027-02-03 00:00:00+00"]
    for i, (cat, t) in enumerate(zip(["food", "drinks", "food"], stamps, strict=True)):
        put(lake, "places", f"2027010{i + 1}T000000000000-export",
            f"select '{U1}'::uuid as id, '{cat}' as category, timestamptz '{t}' as _changed_at")
    assert build.compact(lake, duckdb.connect(), NOW) == {"places": 3}
    names = sorted(f.name for f in lake.landing_files("places"))
    assert names == ["20270101T000000000000-compact.parquet", "20270201T000000000000-compact.parquet"]
    rows = duckdb.connect().execute(f"select category from read_parquet('{lake.landing_glob('places')}') order by _changed_at"
                                    ).fetchall()
    assert [r[0] for r in rows] == ["drinks", "food"]
    # New files later merge into their month without touching other months' files.
    jan = lake.landing_dir("places") / "20270101T000000000000-compact.parquet"
    jan_mtime = jan.stat().st_mtime_ns
    for i in range(3):
        put(lake, "places", f"2027021{i}T000000000000-export",
            f"select uuid() as id, 'food' as category, timestamptz '2027-02-1{i} 00:00:00+00' as _changed_at")
    build.compact(lake, duckdb.connect(), NOW)
    assert jan.stat().st_mtime_ns == jan_mtime
    assert duckdb.connect().execute(f"select count(*) from read_parquet('{lake.landing_glob('places')}')").fetchone()[0] == 5
