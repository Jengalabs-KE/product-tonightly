"""Build: landing files → dimensions, facts and marts, written to `model/`. Needs no database.

Run it alone (`build`) and it rebuilds everything from the landing files, which is the rebuild from zero:
delete `model/` and the result is the same.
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
from .specs import TABLES, Table
from .tombstones import Ledger

EVENTS_KEEP_DAYS = 731
COMPACT_AFTER_FILES = 30


def ts_literal(t: datetime) -> str:
    return f"timestamptz {sql_str(t.isoformat())}"


def all_models() -> list[Model]:
    return [*MODELS, funnel_model()]


def events_cutoff_day(now: datetime) -> date:
    """Tracked events from this day (local) on stay as rows; older whole days live on as daily totals."""
    return (now - timedelta(days=EVENTS_KEEP_DAYS)).date()


def _columns(con: duckdb.DuckDBPyConnection, glob: str) -> list[str]:
    return [c[0] for c in con.execute(f"describe select * from read_parquet({sql_str(glob)}, union_by_name = true)"
                                      ).fetchall()]


def stage(lake: Lake, con: duckdb.DuckDBPyConnection) -> dict[str, int]:
    """`raw_<t>` (every version) and `cur_<t>` (the newest version of each row that is not gone)."""
    missing = [t.name for t in TABLES if not lake.landing_files(t.name)]
    if missing:
        raise RuntimeError(f"no landing files yet for {', '.join(missing)}: run export first")
    counts = {}
    for t in TABLES:
        glob = sql_str(lake.landing_glob(t.name))
        cols = _columns(con, lake.landing_glob(t.name))
        gone = "where not coalesce(_deleted, false)" if "_deleted" in cols else ""
        drop = "exclude (filename, _deleted)" if "_deleted" in cols else "exclude (filename)"
        raw_drop = "exclude (_deleted)" if "_deleted" in cols else ""
        con.execute(f"create or replace view raw_{t.name} as select distinct * {raw_drop} "
                    f"from read_parquet({glob}, union_by_name = true) {gone}")
        key = ", ".join(t.key)
        newest = (f"select * from read_parquet({glob}, union_by_name = true, filename = true) "
                  f"qualify row_number() over (partition by {key} order by _changed_at desc, filename desc) = 1")
        kind = "view" if t.name == "events_raw" else "temp table"  # events are append-only and large
        con.execute(f"create or replace {kind} cur_{t.name} as select * {drop} from ({newest}) {gone}")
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


AGG_FILE = ("state", "agg_interaction_daily.parquet")


def kept_aggregates(lake: Lake, con: duckdb.DuckDBPyConnection) -> None:
    f = lake.root.joinpath(*AGG_FILE)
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
    cut = cutoff_literal(now)
    out: dict[str, int] = {}
    for m in all_models():
        sql = m.sql.replace("{now}", lit).replace("{cutoff_day}", cut)
        try:
            con.execute(f"create or replace table {m.name} as {sql}")
        except duckdb.Error as e:
            raise RuntimeError(f"model {m.name}: {e}") from e
        out[m.name] = con.execute(f"select count(*) from {m.name}").fetchone()[0]
        f = lake.model_file(m.name)
        tmp = f.with_suffix(".tmp")
        con.execute(f"copy {m.name} to {sql_str(str(tmp))} (format parquet, compression zstd)")
        tmp.replace(f)
    return {"landing_current_rows": staged, "model_rows": out, "seconds": round(time.monotonic() - t0, 2)}


# Retention ----------------------------------------------------------------------------------------------

def prune(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime) -> dict[str, int]:
    """The warehouse's own "kept for" rules (plan/02 section 13), applied to the landing files.

    Tracked events: whole local days older than 24 months become daily totals (once per day, from every file,
    each event counted once), and only then leave as rows. Other tables with a limit lose only old versions
    that a newer version replaced, or (`prune_all`) every row past the limit.
    """
    removed: dict[str, int] = {}
    for t in TABLES:
        if t.forget_on_undo and lake.landing_files(t.name):
            n = forget_undone(lake, con, t)
            if n:
                removed[f"{t.name} (undone)"] = n
        if t.keep_days is None or not lake.landing_files(t.name):
            continue
        n = age_events(lake, con, now) if t.name == "events_raw" else _prune_table(lake, con, t,
                                                                                   now - timedelta(days=t.keep_days))
        if n:
            removed[t.name] = n
    return removed


def forget_undone(lake: Lake, con: duckdb.DuckDBPyConnection, t: Table) -> int:
    """Rows whose newest version is a gone marker lose every earlier version; the marker stays (key only)."""
    glob = sql_str(lake.landing_glob(t.name))
    if "_deleted" not in _columns(con, lake.landing_glob(t.name)):
        return 0
    key = ", ".join(t.key)
    con.execute(f"""create or replace temp table undone as
      select {key}, _changed_at as _gone_at from (
        select {key}, _changed_at, coalesce(_deleted, false) as d
        from read_parquet({glob}, union_by_name = true, filename = true)
        qualify row_number() over (partition by {key} order by _changed_at desc, filename desc) = 1) where d""")
    join = " and ".join(f"u.{k} = r.{k}" for k in t.key)
    drop = f"exists (select 1 from undone u where {join} and r._changed_at < u._gone_at)"
    total = 0
    for f in lake.landing_files(t.name):
        src = f"read_parquet({sql_str(str(f))})"
        n = con.execute(f"select count(*) from {src} r where {drop}").fetchone()[0]
        if n:
            tmp = f.with_suffix(".tmp")
            con.execute(f"copy (select * from {src} r where not ({drop})) to {sql_str(str(tmp))} "
                        "(format parquet, compression zstd)")
            tmp.replace(f)
            total += n
    return total


def _prune_table(lake: Lake, con: duckdb.DuckDBPyConnection, t: Table, cutoff: datetime) -> int:
    glob = sql_str(lake.landing_glob(t.name))
    key = ", ".join(t.key)
    keep = f"r.{t.time_col} >= ?"
    if not t.prune_all:
        # The newest version of each key always stays.
        con.execute(f"create or replace temp table newest as select {key}, max(_changed_at) as _newest "
                    f"from read_parquet({glob}, union_by_name = true) group by all")
        join = " and ".join(f"n.{k} = r.{k}" for k in t.key)
        keep += f" or exists (select 1 from newest n where {join} and n._newest = r._changed_at)"
    total = 0
    for f in lake.landing_files(t.name):
        src = f"read_parquet({sql_str(str(f))})"
        old = con.execute(f"select count(*) from {src} r where not ({keep})", [cutoff]).fetchone()[0]
        if old:
            tmp = f.with_suffix(".tmp")
            con.execute(f"copy (select * from {src} r where {keep}) to {sql_str(str(tmp))} "
                        "(format parquet, compression zstd)", [cutoff])
            tmp.replace(f)
            total += old
    return total


def age_events(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime) -> int:
    cut = events_cutoff_day(now)
    glob = sql_str(lake.landing_glob("events_raw"))
    con.execute(f"create or replace temp table city_tz as select distinct id, time_zone "
                f"from read_parquet({sql_str(lake.landing_glob('cities'))})")
    local = ("cast(timezone(coalesce((select any_value(c.time_zone) from city_tz c where c.id = e.city_id), "
             "'Africa/Nairobi'), e.occurred_at) as date)")
    kept_aggregates(lake, con)
    con.execute(f"""create or replace temp table to_age as
      select {local} as d, e.* from (select distinct id, occurred_at, user_pid, name, platform, city_id
                                     from read_parquet({glob})) e
      where {local} < ?""", [cut])
    n = con.execute("select count(*) from to_age").fetchone()[0]
    if not n:
        return 0
    # Days already totalled are never added again (a rerun, or a file that still held a few of them).
    con.execute("""insert into agg_interaction_daily_kept
      select d, city_id, name, platform, count(*), count(distinct user_pid) from to_age
      where d not in (select distinct date from agg_interaction_daily_kept) group by all""")
    f = lake.path(*AGG_FILE)
    tmp = f.with_suffix(".tmp")
    con.execute(f"copy agg_interaction_daily_kept to {sql_str(str(tmp))} (format parquet)")
    tmp.replace(f)
    # Only now do the rows go.
    for lf in lake.landing_files("events_raw"):
        src = f"read_parquet({sql_str(str(lf))})"
        if con.execute(f"select count(*) from {src} e where {local} < ?", [cut]).fetchone()[0]:
            tmp = lf.with_suffix(".tmp")
            con.execute(f"copy (select * from {src} e where {local} >= ?) to {sql_str(str(tmp))} "
                        "(format parquet, compression zstd)", [cut])
            tmp.replace(lf)
    return n


def compact(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime) -> dict[str, int]:
    """When a table has more than 30 new landing files, merges them into one file per month.

    Months follow `occurred_at` for tracked events and `_changed_at` otherwise, so a deletion or the 24-month rule
    rewrites only the months that hold its rows, never the whole table. Only new files are merged, each into its
    month's file (`YYYYMM01T000000000000-compact.parquet`, which sorts before that month's later files). Every
    distinct version is kept; a tie between two versions with the same `_changed_at` keeps the later file's.
    """
    out: dict[str, int] = {}
    for t in TABLES:
        files = lake.landing_files(t.name)
        new = [f for f in files if not f.stem.endswith("-compact")]
        if len(new) <= COMPACT_AFTER_FILES:
            continue
        col = t.time_col
        month = f"date_trunc('month', coalesce({col}, timestamptz '1970-01-01 00:00:00+00'))"
        listing = "[" + ", ".join(sql_str(str(f)) for f in new) + "]"
        q = f"select distinct {month} from read_parquet({listing}, union_by_name = true)"
        months = [r[0] for r in con.execute(q).fetchall()]
        key = ", ".join([*t.key, "_changed_at"])
        for m in months:
            dest = lake.landing_dir(t.name) / f"{m:%Y%m}01T000000000000-compact.parquet"
            inputs = ([dest] if dest.exists() else []) + new
            src = "[" + ", ".join(sql_str(str(f)) for f in inputs) + "]"
            tmp = dest.with_suffix(".tmp")
            con.execute(f"""copy (select * exclude (filename)
                                  from read_parquet({src}, union_by_name = true, filename = true)
                                  where {month} = ?
                                  qualify row_number() over (partition by {key} order by filename desc) = 1)
                            to {sql_str(str(tmp))} (format parquet, compression zstd)""", [m])
            tmp.replace(dest)
        for f in new:
            f.unlink()
        out[t.name] = len(new)
    return out


def cutoff_literal(now: datetime) -> str:
    return f"date {sql_str(events_cutoff_day(now).isoformat())}"
