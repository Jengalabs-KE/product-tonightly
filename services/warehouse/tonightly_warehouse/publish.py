"""Publish: the marts go back to Postgres (`public.mart_*`, staff-only) for the admin dashboards, and once
a week each source's reliability is updated from `mart_source_reliability` (bounded moves, enough
decisions behind each one; the rule lives in `wh_export.apply_source_reliability`).

All marts are replaced in one transaction, so the dashboards never see half a build.
"""

from __future__ import annotations

import json
from datetime import datetime

import duckdb

from .build import all_models
from .db import Config, pg

CHUNK = 5000


def rows_of(con: duckdb.DuckDBPyConnection, name: str) -> list[dict]:
    cur = con.execute(f"select * from {name}")
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r, strict=True)) for r in cur.fetchall()]


def publish(cfg: Config, con: duckdb.DuckDBPyConnection, weekly: bool) -> dict:
    out: dict[str, int] = {}
    applied = 0
    with pg(cfg) as conn:
        if weekly:
            rows = rows_of(con, "mart_source_reliability")
            changed = conn.execute("select wh_export.apply_source_reliability(%s::jsonb, %s)",
                                   (json.dumps(rows, default=str), cfg.min_reliability_sample)).fetchone()[0]
            applied = len(changed)
            # `applied` says what the database actually changed this run.
            con.execute("update mart_source_reliability set applied = list_contains(?::varchar[], source_id::varchar)",
                        [changed])
        for m in all_models():
            if not m.publish:
                continue
            rows = rows_of(con, m.name)
            total = 0
            for i in range(0, max(len(rows), 1), CHUNK):
                part = rows[i:i + CHUNK]
                total += conn.execute("select wh_export.publish_mart(%s, %s::jsonb, %s)",
                                      (m.name, json.dumps(part, default=str), i > 0)).fetchone()[0]
            out[m.name] = total
        conn.commit()
    return {"marts": out, "sources_reliability_updated": applied, "weekly": weekly}


def record_run(cfg: Config, run_id: str, kind: str, started: datetime, finished: datetime, ok: bool,
               report: dict) -> None:
    with pg(cfg) as conn:
        conn.execute("select wh_export.record_run(%s, %s, %s, %s, %s, %s::jsonb)",
                     (run_id, kind, started, finished, ok, json.dumps(report, default=str)))
        conn.commit()
