"""Checks after each build. A failed check fails the run, and nothing is published.

1. Every row the database holds today is in the lake (row counts by key, table by table).
2. Each fact has exactly the rows its source has (counts against the landing tables).
3. Each model's grain holds: no two rows share it.
4. Facts point at things that exist (plans, places, events).
"""

from __future__ import annotations

import duckdb

from .build import all_models
from .db import sql_str
from .specs import TABLES

# fact, expected row count (SQL over the staged landing views), plain-words name
FACT_COUNTS = [
    ("fact_plan", "select count(*) from cur_plans", "one row per Plan"),
    ("fact_pitch_vote", "select count(*) from cur_votes", "one row per vote"),
    ("fact_booking", "select count(*) from cur_bookings", "one row per booking attempt"),
    ("fact_take", "select count(*) from cur_takes where deleted_at is null and status <> 'removed'",
     "one row per live Take"),
    ("fact_discovery_item", "select count(*) from cur_candidates", "one row per candidate"),
    ("fact_verification", "select count(*) from cur_verification_queue where state = 'decided'",
     "one row per queue decision"),
    ("fact_ask", "select count(*) from cur_agent_runs where agent = 'finder'", "one row per Ask"),
    ("fact_agent_run", "select count(*) from cur_agent_runs", "one row per agent run"),
    ("fact_cost_daily", "select count(*) from cur_budget_days", "one row per day and service"),
    ("fact_venue_change", "select count(*) from cur_venue_changes", "one row per venue change"),
    ("fact_payment", "select count(*) from cur_payment_intents", "one row per payment intent"),
    ("fact_interaction", "select count(*) from (select distinct id, occurred_at from raw_events_raw "
                         "where occurred_at >= {now} - interval 731 day)", "one row per tracked event in 24 months"),
    ("dim_crew", "select count(*) from cur_crews", "one row per Crew"),
    ("dim_city", "select count(*) from cur_cities", "one row per city"),
    ("dim_area", "select count(*) from cur_areas", "one row per area"),
]

REFS = [
    ("fact_pitch_vote", "plan_id", "fact_plan", "plan_id"),
    ("fact_booking", "plan_id", "fact_plan", "plan_id"),
    ("fact_booking", "place_id", "dim_place", "place_id"),
    ("fact_take", "place_id", "dim_place", "place_id"),
    ("fact_take", "event_id", "dim_event", "event_id"),
    ("fact_verification", "candidate_id", "fact_discovery_item", "candidate_id"),
    ("mart_venue_reply_time", "place_id", "dim_place", "place_id"),
    ("mart_place_momentum", "place_id", "dim_place", "place_id"),
    ("mart_source_reliability", "source_id", "dim_source", "source_id"),
]


def run(con: duckdb.DuckDBPyConnection, now_literal: str, with_database: bool) -> list[dict]:
    out: list[dict] = []
    if with_database:
        for t in TABLES:
            key = ", ".join(t.key)
            sql = f"select {key} from wh_export.{t.name}"
            missing = con.execute(f"""select count(*) from postgres_query('pg', {sql_str(sql)}) p
                                      anti join cur_{t.name} c using ({key})""").fetchone()[0]
            pg_n = con.execute(f"select count(*) from postgres_query('pg', {sql_str(sql)})").fetchone()[0]
            out.append({"check": f"lake has every {t.name} row", "ok": missing == 0,
                        "detail": f"database {pg_n}, missing from lake {missing}"})
    for fact, sql, words in FACT_COUNTS:
        want = con.execute(sql.replace("{now}", now_literal)).fetchone()[0]
        got = con.execute(f"select count(*) from {fact}").fetchone()[0]
        out.append({"check": f"{fact}: {words}", "ok": want == got, "detail": f"expected {want}, got {got}"})
    for m in all_models():
        g = ", ".join(m.grain)
        dup = con.execute(f"select count(*) from (select {g} from {m.name} group by all having count(*) > 1)"
                          ).fetchone()[0]
        out.append({"check": f"{m.name} grain ({g}) is unique", "ok": dup == 0, "detail": f"{dup} repeated"})
    for fact, col, dim, dcol in REFS:
        bad = con.execute(f"select count(*) from {fact} f where f.{col} is not null "
                          f"and not exists (select 1 from {dim} d where d.{dcol} = f.{col})").fetchone()[0]
        out.append({"check": f"{fact}.{col} points at {dim}", "ok": bad == 0, "detail": f"{bad} dangling"})
    return out
