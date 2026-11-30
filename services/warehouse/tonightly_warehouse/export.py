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

from datetime import UTC, datetime, timedelta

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


def _db_clock(conn) -> tuple[datetime, datetime | None]:
    """The database's own time and the start of its oldest open transaction, read just before a table."""
    now, oldest = conn.execute("select statement_timestamp(), wh_export.oldest_open_transaction()").fetchone()
    conn.commit()
    return now, oldest


def export(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection) -> dict:
    started = datetime.now(UTC)
    ledger = tombstones.Ledger(lake, con)
    state = lake.watermarks()
    wm: dict[str, str] = state.setdefault("watermarks", {})
    cutoff: dict[str, str] = state.setdefault("cutoffs", {})
    rows: dict[str, int] = {}
    batch = batch_name("export", started)
    held_back: str | None = None
    with pg(cfg) as conn:
        made = conn.execute("select wh_export.ensure_pseudonyms()").fetchone()[0]
        conn.commit()
        for t in TABLES:
            db_now, oldest = _db_clock(conn)
            if oldest and (held_back is None or oldest.isoformat() < held_back):
                held_back = oldest.isoformat()
            sql = _query(t, wm.get(t.name), cfg.overlap_seconds)
            con.execute(f"create or replace temp table batch as select * from postgres_query('pg', {sql_str(sql)})")
            n = con.execute("select count(*) from batch").fetchone()[0]
            newest: datetime | None = con.execute("select max(_changed_at) from batch").fetchone()[0]
            if newest is not None:
                # Nothing stamped later than this can be expected in the lake yet: not rows newer than the batch,
                # not rows of a transaction still open (stamped with its start), not rows from after the read.
                # A transaction still open stamps its rows with exactly its start, so the cut-off sits just before it.
                limit = min(x for x in (newest, oldest - timedelta(microseconds=1) if oldest else None, db_now)
                            if x is not None)
                cutoff[t.name] = limit.isoformat()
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
        gone = mark_gone(lake, con, conn)
    return {"pseudonyms_made": made, "rows": rows, "total": sum(rows.values()), "gone": gone,
            "oldest_open_transaction": held_back}


def mark_gone(lake: Lake, con: duckdb.DuckDBPyConnection, conn) -> dict[str, int]:
    """Rows the app deleted to undo something: a gone marker for each key the database no longer has.

    The keys the database had (`seen_<table>`, with each row's `_changed_at`) stay in the DuckDB session for the
    checks, so a delete that happens after this cannot fail them. A marker is stamped after the row's last
    version in the lake, so it always wins."""
    out: dict[str, int] = {}
    for t in TABLES:
        if not t.undo or not lake.landing_files(t.name):
            continue
        key = ", ".join(t.key)
        at, _ = _db_clock(conn)
        rule_cols = list(dict.fromkeys([*t.key, "_changed_at", *t.owners,
                                        *[c for c in (t.place, t.event, t.source) if c]]))
        con.execute(f"create or replace temp table seen_{t.name} as select * from postgres_query('pg', "
                    f"{sql_str(f'select {', '.join(rule_cols)} from wh_export.{t.name}')})")
        cols = [c[0] for c in con.execute(f"describe select * from read_parquet({sql_str(lake.landing_glob(t.name))}, "
                                          "union_by_name = true)").fetchall()]
        deleted = "coalesce(l._deleted, false)" if "_deleted" in cols else "false"
        parent = ""
        if t.undo_parent:
            col, ptable = t.undo_parent
            con.execute(f"create or replace temp table seen_parent_{t.name} as select * from postgres_query('pg', "
                        f"{sql_str(f'select id from wh_export.{ptable}')})")
            parent = f"and l.{col} in (select id from seen_parent_{t.name})"
        match = " and ".join(f"p.{k} = l.{k}" for k in t.key)
        # The marker holds only the key and what the deletion rules need (the person, place, event, source,
        # parent): never the rest of the row, so a withdrawn taste profile does not live on inside it.
        keep = [c for c in dict.fromkeys([*t.key, *t.owners, *t.mentions, *[c for c in (t.place, t.event, t.source,
                                          t.undo_parent[0] if t.undo_parent else None) if c]]) if c in cols]
        if t.time_col != "_changed_at" and t.time_col in cols:
            keep.append(t.time_col)
        con.execute(f"""
          create or replace temp table gone as
          select {', '.join(f'l.{c}' for c in keep)},
                 greatest(?::timestamptz, l._changed_at + interval 1 microsecond) as _changed_at, true as _deleted
          from (select * from read_parquet({sql_str(lake.landing_glob(t.name))}, union_by_name = true, filename = true)
                qualify row_number() over (partition by {key} order by _changed_at desc, filename desc) = 1) l
          where not {deleted} {parent}
            and not exists (select 1 from seen_{t.name} p where {match})""", [at])
        n = con.execute("select count(*) from gone").fetchone()[0]
        if n:
            write_batch(con, lake, BY_NAME[t.name], batch_name("gone"), "gone")
            out[t.name] = n
    con.execute("drop table if exists gone")
    return out
