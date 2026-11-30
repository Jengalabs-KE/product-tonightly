"""Build: landing files → dimensions, facts and marts, written to `model/`. Needs no database.

Run it alone (`build`) and it rebuilds everything from the landing files, which is the rebuild
from zero: delete `model/` and the result is the same.
"""

from __future__ import annotations

import time
from datetime import date, datetime, timedelta

import duckdb

from . import calendar_ke
from .db import sql_str
from .funnel import funnel_model
from .lake import Lake
from .models import MODELS, Model
from .specs import TABLES
from .tombstones import Ledger


def ts_literal(t: datetime) -> str:
    return f"timestamptz {sql_str(t.isoformat())}"


def all_models() -> list[Model]:
    return [*MODELS, funnel_model()]


def stage(lake: Lake, con: duckdb.DuckDBPyConnection) -> dict[str, int]:
    """`raw_<t>` and `cur_<t>` views over the landing files."""
    missing = [t.name for t in TABLES if not lake.landing_files(t.name)]
    if missing:
        raise RuntimeError(f"no landing files yet for {', '.join(missing)}: run export first")
    counts = {}
    for t in TABLES:
        con.execute(f"create or replace view raw_{t.name} as select distinct * "
                    f"from read_parquet({sql_str(lake.landing_glob(t.name))}, union_by_name = true)")
        key = ", ".join(t.key)
        con.execute(f"create or replace view cur_{t.name} as select * from raw_{t.name} "
                    f"qualify row_number() over (partition by {key} order by _changed_at desc) = 1")
        counts[t.name] = con.execute(f"select count(*) from cur_{t.name}").fetchone()[0]
    return counts


def calendar_tables(con: duckdb.DuckDBPyConnection, now: datetime) -> None:
    first, last = 2026, now.year + 2
    hol = calendar_ke.holidays(first, last)
    con.execute("create or replace temp table ke_holidays (date date, name varchar)")
    con.executemany("insert into ke_holidays values (?, ?)", sorted(hol.items()))
    con.execute("create or replace temp table ke_school (date date, in_term boolean)")
    d, end, rows = date(first, 1, 1), date(last, 12, 31), []
    while d <= end:
        if calendar_ke.in_school_term(d):
            rows.append((d, True))
        d += timedelta(days=1)
    con.executemany("insert into ke_school values (?, ?)", rows)


def kept_aggregates(lake: Lake, con: duckdb.DuckDBPyConnection) -> None:
    f = lake.root / "state" / "agg_interaction_daily.parquet"
    if f.exists():
        con.execute("create or replace temp table agg_interaction_daily_kept as "
                    f"select * from read_parquet({sql_str(str(f))})")
    else:
        con.execute("create or replace temp table agg_interaction_daily_kept (date date, city_id uuid, "
                    "event_name varchar, platform varchar, events bigint, users bigint)")


def build(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime) -> dict:
    t0 = time.monotonic()
    Ledger(lake, con)  # loads `ledger` for dim_source.purged
    staged = stage(lake, con)
    calendar_tables(con, now)
    kept_aggregates(lake, con)
    lit = ts_literal(now)
    out: dict[str, int] = {}
    for m in all_models():
        try:
            con.execute(f"create or replace table {m.name} as {m.sql.replace('{now}', lit)}")
        except duckdb.Error as e:
            raise RuntimeError(f"model {m.name}: {e}") from e
        out[m.name] = con.execute(f"select count(*) from {m.name}").fetchone()[0]
        f = lake.model_file(m.name)
        tmp = f.with_suffix(".tmp")
        con.execute(f"copy {m.name} to {sql_str(str(tmp))} (format parquet, compression zstd)")
        tmp.replace(f)
    return {"landing_current_rows": staged, "model_rows": out, "seconds": round(time.monotonic() - t0, 2)}


def prune(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime) -> dict[str, int]:
    """The warehouse's own "kept for" rules (plan/02 section 13), applied to the landing files.

    Tracked events older than 24 months are added to the daily totals first, then removed.
    """
    removed: dict[str, int] = {}
    for t in TABLES:
        if t.keep_days is None:
            continue
        cutoff = now - timedelta(days=t.keep_days)
        for f in lake.landing_files(t.name):
            src = f"read_parquet({sql_str(str(f))})"
            old = con.execute(f"select count(*) from {src} where {t.time_col} < ?", [cutoff]).fetchone()[0]
            if not old:
                continue
            if t.name == "events_raw":
                add_to_daily_totals(lake, con, src, cutoff)
            tmp = f.with_suffix(".tmp")
            con.execute(f"copy (select * from {src} where {t.time_col} >= ?) to {sql_str(str(tmp))} "
                        f"(format parquet, compression zstd)", [cutoff])
            tmp.replace(f)
            removed[t.name] = removed.get(t.name, 0) + old
    return removed


def add_to_daily_totals(lake: Lake, con: duckdb.DuckDBPyConnection, src: str, cutoff: datetime) -> None:
    kept_aggregates(lake, con)
    con.execute(f"""
      insert into agg_interaction_daily_kept
      select cast(timezone('Africa/Nairobi', occurred_at) as date), city_id, name, platform, count(*),
             count(distinct user_pid)
      from (select distinct * from {src}) where occurred_at < ? group by all""", [cutoff])
    f = lake.path("state", "agg_interaction_daily.parquet")
    tmp = f.with_suffix(".tmp")
    con.execute(f"""copy (select date, city_id, event_name, platform, sum(events) as events, sum(users) as users
                         from agg_interaction_daily_kept group by all) to {sql_str(str(tmp))} (format parquet)""")
    tmp.replace(f)
