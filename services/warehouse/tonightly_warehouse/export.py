"""Nightly export: every `wh_export` view changed since the last run, to landing Parquet files.

Each table is read from its watermark minus an overlap (default one hour), so a row committed late is still
caught; the build keeps one copy of each version. The saved watermark never passes the start of the oldest
transaction that was open when the export began: a long load (the Overture import, a vendor fill, a big
purge) stamps its rows with its start time and commits later, and the next export still reads them.

Deletions the lake already knows about are applied to each batch before it is written. Rows the app deletes
to undo something (unsave, unfollow, leave a Plan) get a "gone" marker (`_deleted = true`), so the current
tables stop counting them while the history stays.

Landing files are named `<UTC time>-<kind>.parquet`, so their names sort in the order they were written;
the build uses that order to break a tie between two versions with the same `_changed_at`.
"""

from __future__ import annotations

from datetime import UTC, datetime

import duckdb

from . import tombstones
from .db import Config, pg, sql_str
from .lake import Lake
from .specs import BY_NAME, TABLES, Table


def batch_name(kind: str, at: datetime | None = None) -> str:
    return f"{(at or datetime.now(UTC)).astimezone(UTC).strftime('%Y%m%dT%H%M%S%f')}-{kind}"


def _query(t: Table, since: str | None, overlap: int) -> str:
    sql = f"select * from wh_export.{t.name}"
    if since:
        sql += f" where _changed_at > {sql_str(since)}::timestamptz - interval '{int(overlap)} seconds'"
    return sql


def write_batch(con: duckdb.DuckDBPyConnection, lake: Lake, t: Table, batch: str, rel: str = "batch") -> None:
    path = lake.landing_dir(t.name) / f"{batch}.parquet"
    tmp = path.with_suffix(".tmp")
    con.execute(f"copy {rel} to {sql_str(str(tmp))} (format parquet, compression zstd)")
    tmp.replace(path)


def export(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection) -> dict:
    started = datetime.now(UTC)
    with pg(cfg) as conn:
        made = conn.execute("select wh_export.ensure_pseudonyms()").fetchone()[0]
        oldest = conn.execute("select wh_export.oldest_open_transaction()").fetchone()[0]
        conn.commit()
    ledger = tombstones.Ledger(lake, con)
    state = lake.watermarks()
    wm: dict[str, str] = state.setdefault("watermarks", {})
    cutoff: dict[str, str] = state.setdefault("cutoffs", {})
    rows: dict[str, int] = {}
    batch = batch_name("export", started)
    for t in TABLES:
        sql = _query(t, wm.get(t.name), cfg.overlap_seconds)
        con.execute(f"create or replace temp table batch as select * from postgres_query('pg', {sql_str(sql)})")
        n = con.execute("select count(*) from batch").fetchone()[0]
        newest: datetime | None = con.execute("select max(_changed_at) from batch").fetchone()[0]
        if newest is not None:
            # The check compares the database with the lake up to here.
            cutoff[t.name] = newest.isoformat()
            # Never past a transaction still open: its rows are stamped with its start and are not visible yet.
            wm[t.name] = min(newest, oldest).isoformat() if oldest else newest.isoformat()
        if n == 0 and lake.landing_files(t.name):
            rows[t.name] = 0
            continue
        ledger.filter(t, "batch")
        write_batch(con, lake, t, batch)
        rows[t.name] = n
        lake.save_watermarks(state)
    con.execute("drop table if exists batch")
    lake.save_watermarks(state)
    gone = mark_gone(lake, con, started)
    return {"pseudonyms_made": made, "rows": rows, "total": sum(rows.values()), "gone": gone,
            "oldest_open_transaction": oldest.isoformat() if oldest else None}


def mark_gone(lake: Lake, con: duckdb.DuckDBPyConnection, at: datetime) -> dict[str, int]:
    """Rows the app deleted to undo something: a gone marker for each key the database no longer has."""
    out: dict[str, int] = {}
    for t in TABLES:
        if not t.undo or not lake.landing_files(t.name):
            continue
        key = ", ".join(t.key)
        pg_keys = f"postgres_query('pg', {sql_str(f'select {key} from wh_export.{t.name}')})"
        cols = [c[0] for c in con.execute(f"describe select * from read_parquet({sql_str(lake.landing_glob(t.name))}, "
                                          "union_by_name = true)").fetchall()]
        deleted = "coalesce(_deleted, false)" if "_deleted" in cols else "false"
        parent = ""
        if t.undo_parent:
            col, ptable = t.undo_parent
            parent_keys = f"postgres_query('pg', {sql_str(f'select id from wh_export.{ptable}')})"
            parent = f"and l.{col} in (select id from {parent_keys})"
        # The marker is the row's last version, flagged gone, so every deletion rule can still find it.
        drop = "exclude (filename, _deleted)" if "_deleted" in cols else "exclude (filename)"
        con.execute(f"""
          create or replace temp table gone as
          select l.* {drop} replace (?::timestamptz as _changed_at), true as _deleted
          from (select * from read_parquet({sql_str(lake.landing_glob(t.name))}, union_by_name = true, filename = true)
                qualify row_number() over (partition by {key} order by _changed_at desc, filename desc) = 1) l
          where not {deleted.replace('_deleted', 'l._deleted')} {parent}
            and not exists (select 1 from {pg_keys} p where {' and '.join(f'p.{k} = l.{k}' for k in t.key)})""", [at])
        n = con.execute("select count(*) from gone").fetchone()[0]
        if n:
            write_batch(con, lake, BY_NAME[t.name], batch_name("gone", at), "gone")
            out[t.name] = n
    con.execute("drop table if exists gone")
    return out
