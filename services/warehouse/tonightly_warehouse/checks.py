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
from .tombstones import Ledger, _only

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
    ("fact_interaction", "select count(*) from (select distinct id, occurred_at, city_id from raw_events_raw) e "
                         "where cast(timezone(coalesce((select time_zone from cur_cities c where c.id = e.city_id), "
                         "'Africa/Nairobi'), e.occurred_at) as date) >= {cutoff_day}",
     "one row per tracked event kept as a row (older days are daily totals)"),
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
    ("fact_buzz_daily", "place_id", "dim_place", "place_id"),
    ("fact_buzz_daily", "event_id", "dim_event", "event_id"),
    ("mart_source_reliability", "source_id", "dim_source", "source_id"),
]


def run(con: duckdb.DuckDBPyConnection, now_literal: str, with_database: bool, cutoffs: dict[str, str] | None = None,
        cutoff_day: str = "date '1900-01-01'") -> list[dict]:
    """`cutoffs`: each table's newest exported `_changed_at` (the export saves it). Rows that changed after the
    export read a table are not expected yet, so the database is compared with the lake up to that point."""
    out: list[dict] = []
    if with_database:
        ledger = Ledger.__new__(Ledger)  # the `ledger` table is already loaded by the build
        for t in TABLES:
            if t.name not in (cutoffs or {}):
                continue
            cols = list(dict.fromkeys([*t.key, "_changed_at", t.time_col, *t.owners,
                                       *[c for c in (t.place, t.event, t.source, t.listing_history_of) if c]]))
            sql = (f"select {', '.join(cols)} from wh_export.{t.name} "
                   f"where _changed_at <= {sql_str(cutoffs[t.name])}::timestamptz")
            if t.prune_all and t.keep_days:
                # The lake keeps these for a set time; older ones the database still has are not expected.
                sql += f" and {t.time_col} >= now() - interval '{int(t.keep_days)} days'"
            con.execute(f"create or replace temp table pg_rows as select * from postgres_query('pg', {sql_str(sql)})")
            match = " and ".join(f"c.{k} = r.{k}" for k in [*t.key, "_changed_at"])
            missing = con.execute(f"""select count(*) from pg_rows r
                                      where not ({ledger.drop_predicate(t)})
                                        and not exists (select 1 from raw_{t.name} c where {match})""").fetchone()[0]
            n = con.execute("select count(*) from pg_rows").fetchone()[0]
            out.append({"check": f"lake has every {t.name} row (and version) the database had at export",
                        "ok": missing == 0, "detail": f"database {n}, missing from lake {missing}"})
            seen = f"seen_{t.name}"
            has_seen = con.execute("select count(*) from duckdb_tables() where table_name = ?", [seen]).fetchone()[0]
            if t.undo and not has_seen:
                out.append({"check": f"{t.name}: undo checks", "ok": True,
                            "detail": "not run (no keys from this export)"})
            if t.undo and has_seen:
                # Against the keys the export saw (a delete after that cannot fail the run).
                parent = ""
                if t.undo_parent:
                    parent = f"and c.{t.undo_parent[0]} in (select id from seen_parent_{t.name})"
                match = " and ".join(f"p.{k} = c.{k}" for k in t.key)
                extra = con.execute(f"""select count(*) from cur_{t.name} c
                    where c._changed_at <= {sql_str(cutoffs[t.name])}::timestamptz {parent}
                      and not exists (select 1 from {seen} p where {match})""").fetchone()[0]
                out.append({"check": f"{t.name}: rows deleted in the app are gone from the current table",
                            "ok": extra == 0, "detail": f"{extra} still current"})
                seen_cols = {c[0] for c in con.execute(f"describe {seen}").fetchall()}
                dropped = ledger.drop_predicate(_only(t, seen_cols))  # an account deleted meanwhile is not expected
                hidden = con.execute(f"""select count(*) from {seen} r
                    where r._changed_at <= {sql_str(cutoffs[t.name])}::timestamptz and not ({dropped})
                      and not exists (select 1 from cur_{t.name} c where {match.replace('p.', 'r.')})""").fetchone()[0]
                out.append({"check": f"{t.name}: every row the database has is current in the lake",
                            "ok": hidden == 0, "detail": f"{hidden} hidden by a gone marker or missing"})
        con.execute("drop table if exists pg_rows")
    for fact, sql, words in FACT_COUNTS:
        want = con.execute(sql.replace("{now}", now_literal).replace("{cutoff_day}", cutoff_day)).fetchone()[0]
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
