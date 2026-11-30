"""Nightly export: every `wh_export` view changed since the last run, to landing Parquet files.

Each table is read from its watermark minus an overlap (default one hour), so a row committed late by a
long transaction is still caught; the build keeps one copy of each version. Deletions the lake already
knows about are applied to each batch before it is written, so nothing deleted comes back.
"""

from __future__ import annotations

from datetime import datetime

import duckdb

from . import tombstones
from .db import Config, pg, sql_str
from .lake import Lake
from .specs import TABLES, Table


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


def export(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection, run_id: str) -> dict:
    with pg(cfg) as conn:
        made = conn.execute("select wh_export.ensure_pseudonyms()").fetchone()[0]
        conn.commit()
    ledger = tombstones.Ledger(lake, con)
    wm = lake.watermarks()
    rows: dict[str, int] = {}
    for t in TABLES:
        sql = _query(t, wm.get(t.name), cfg.overlap_seconds)
        con.execute(f"create or replace temp table batch as select * from postgres_query('pg', {sql_str(sql)})")
        n = con.execute("select count(*) from batch").fetchone()[0]
        if n == 0 and lake.landing_files(t.name):
            rows[t.name] = 0
            continue
        ledger.filter(t, "batch")
        newest: datetime | None = con.execute("select max(_changed_at) from batch").fetchone()[0]
        write_batch(con, lake, t, run_id)
        rows[t.name] = n
        if newest is not None:
            wm[t.name] = newest.isoformat()
            lake.save_watermarks(wm)
    con.execute("drop table if exists batch")
    return {"pseudonyms_made": made, "rows": rows, "total": sum(rows.values())}
