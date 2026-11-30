"""Deletions: account deletion and purge by source reach every Parquet file in the lake.

The database writes `warehouse_tombstones` (B08): `user` (a pseudonymous ID), `place`, `event`, and
`source_rows` (a listing one purged source had touched). A finished `purge_runs` row means every row
from that source goes. The warehouse:

1. adds the new tombstones to its ledger (`state/tombstones.parquet`),
2. rewrites every landing file that holds a matching row (the row goes, or a passing mention of the
   person is blanked),
3. reads the current version of each touched listing again, so the lake keeps what is left,
4. clears `model/` (its files are rebuilt from the cleaned landing files; until then they could still hold a
   deleted person), and only then marks the tombstones done in the database.

The ledger also filters each new export batch, so a deleted row cannot come back. A deleted
person's entry is dropped from the ledger after 90 days, when the database can no longer hold rows
for them (B08 deletes the account at once and its raw events with the tombstone).
"""

from __future__ import annotations

import dataclasses
import shutil
from datetime import datetime, timedelta

import duckdb

from .db import Config, pg, sql_str
from .lake import Lake
from .specs import TABLES, Table

LEDGER_COLUMNS = "kind varchar, target_id uuid, source_id uuid, created_at timestamptz, applied_at timestamptz"
KEEP_USER_ENTRIES_DAYS = 90


class Ledger:
    def __init__(self, lake: Lake, con: duckdb.DuckDBPyConnection) -> None:
        self.lake = lake
        self.con = con
        self.file = lake.root / "state" / "tombstones.parquet"
        con.execute(f"create or replace temp table ledger ({LEDGER_COLUMNS})")
        if self.file.exists():
            con.execute(f"insert into ledger select kind, target_id, source_id, created_at, applied_at "
                        f"from read_parquet({sql_str(str(self.file))})")

    def save(self) -> None:
        p = self.lake.path("state", "tombstones.parquet")
        tmp = p.with_suffix(".tmp")
        self.con.execute(f"copy (select * from ledger order by created_at) to {sql_str(str(tmp))} (format parquet)")
        tmp.replace(p)

    # The rule, for one table, as SQL over a relation aliased `r` -----------------------------------
    def drop_predicate(self, t: Table) -> str:
        parts = []
        for col in t.owners:
            parts.append(f"r.{col} in (select target_id from ledger where kind = 'user')")
        if t.place:
            parts.append(f"r.{t.place} in (select target_id from ledger where kind = 'place')")
        if t.event:
            parts.append(f"r.{t.event} in (select target_id from ledger where kind = 'event')")
        if t.purged_with_source and t.source:
            targets = [c for c in (t.place, t.event) if c]
            if targets:
                hit = " or ".join(f"l.target_id = r.{c}" for c in targets)
                parts.append(f"exists (select 1 from ledger l where l.kind = 'source_rows'"
                             f" and l.source_id = r.{t.source} and ({hit}) and r.{t.time_col} < l.created_at)")
            parts.append(f"exists (select 1 from ledger l where l.kind = 'purge' and l.target_id = r.{t.source}"
                         f" and r.{t.time_col} <= l.created_at)")
        if t.listing_history_of:
            parts.append(f"exists (select 1 from ledger l where l.kind = 'source_rows'"
                         f" and l.target_id = r.{t.listing_history_of} and r._changed_at < l.created_at)")
        return " or ".join(f"({p})" for p in parts) if parts else "false"

    def blank_columns(self, t: Table) -> dict[str, str]:
        return {c: f"case when {c} in (select target_id from ledger where kind = 'user') then null else {c} end"
                for c in t.mentions}

    def filter(self, t: Table, rel: str) -> int:
        """Applies the ledger to a temp table about to be written."""
        pred = self.drop_predicate(t)
        n = self.con.execute(f"select count(*) from {rel} r where {pred}").fetchone()[0]
        if n:
            self.con.execute(f"delete from {rel} where rowid in (select r.rowid from {rel} r where {pred})")
        for col, expr in self.blank_columns(t).items():
            self.con.execute(f"update {rel} set {col} = {expr}")
        return n

    def rewrite_landing(self, t: Table) -> dict[str, int]:
        """Rewrites each landing file of one table that holds a row the ledger removes or blanks."""
        dropped = blanked = 0
        for f in self.lake.landing_files(t.name):
            src = f"read_parquet({sql_str(str(f))})"
            # Files written at different times may lack a column (a gone marker, an older export): the rules use
            # only the columns this file has.
            have = {c[0] for c in self.con.execute(f"describe select * from {src}").fetchall()}
            ft = _only(t, have)
            pred = self.drop_predicate(ft)
            blanks = self.blank_columns(ft)
            users = "(select target_id from ledger where kind = 'user')"
            mention_hit = " or ".join(f"r.{c} in {users}" for c in blanks) or "false"
            d, b = self.con.execute(f"select count(*) filter (where {pred}), count(*) filter (where {mention_hit}) "
                                    f"from {src} r").fetchone()
            if not d and not b:
                continue
            replace = ", ".join(f"{expr} as {col}" for col, expr in blanks.items())
            select = f"select * replace ({replace})" if replace else "select *"
            tmp = f.with_suffix(".tmp")
            self.con.execute(f"copy ({select} from {src} r where not ({pred})) to {sql_str(str(tmp))} "
                             f"(format parquet, compression zstd)")
            tmp.replace(f)
            dropped += d
            blanked += b
        return {"dropped": dropped, "blanked": blanked}


def _only(t: Table, have: set[str]) -> Table:
    def keep(c: str | None) -> str | None:
        return c if c in have else None
    return dataclasses.replace(
        t, owners=tuple(c for c in t.owners if c in have), mentions=tuple(c for c in t.mentions if c in have),
        place=keep(t.place), event=keep(t.event), source=keep(t.source),
        listing_history_of=keep(t.listing_history_of) if "_changed_at" in have else None,
        purged_with_source=t.purged_with_source and t.source in have and t.time_col in have)


def apply(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection) -> dict:
    ledger = Ledger(lake, con)
    with pg(cfg) as conn:
        pending = conn.execute("select id, kind, target_id, source_id, created_at from wh_export.pending_tombstones()"
                               ).fetchall()
    now = cfg.now
    for _id, kind, target, source, created in pending:
        con.execute("insert into ledger values (?, ?, ?, ?, ?)", [kind, str(target), str(source) if source else None,
                                                                created, now])
    # Finished purges seen in the lake become source-wide entries.
    purges = 0
    if lake.landing_files("purge_runs"):
        purges = con.execute(f"""
          insert into ledger
          select distinct 'purge', source_id, null::uuid, max(finished_at) over (partition by source_id), ?::timestamptz
          from read_parquet({sql_str(lake.landing_glob('purge_runs'))}) p
          where finished_at is not null
            and not exists (select 1 from ledger l where l.kind = 'purge' and l.target_id = p.source_id
                            and l.created_at >= p.finished_at)""", [now]).fetchone()
        purges = purges[0] if purges else 0

    report: dict[str, dict[str, int]] = {}
    if pending or purges:
        for t in TABLES:
            r = ledger.rewrite_landing(t)
            if r["dropped"] or r["blanked"]:
                report[t.name] = r
        refresh_listings(cfg, lake, con, [str(p[2]) for p in pending if p[1] == "source_rows"])
        # The model was built from the files before this; it goes, and the build makes it again.
        if (lake.root / "model").exists():
            shutil.rmtree(lake.root / "model")
    # Data minimisation: forget deleted people's pseudonymous IDs after 90 days.
    cutoff: datetime = now - timedelta(days=KEEP_USER_ENTRIES_DAYS)
    forgot = con.execute("delete from ledger where kind = 'user' and applied_at < ?", [cutoff]).fetchone()
    ledger.save()
    if pending:
        with pg(cfg) as conn:
            conn.execute("select wh_export.mark_tombstones_done(%s)", ([p[0] for p in pending],))
            conn.commit()
    return {"tombstones": len(pending), "purges": purges, "tables": report,
            "ledger_entries_forgotten": forgot[0] if forgot else 0}


def refresh_listings(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection, ids: list[str]) -> None:
    """After a purge removed old versions of a listing, the lake takes its current version again."""
    from .export import batch_name, write_batch
    from .specs import BY_NAME

    if not ids:
        return
    id_list = ", ".join(sql_str(i) for i in sorted(set(ids)))
    for name in ("places", "events"):
        sql = f"select * from wh_export.{name} where id in ({id_list})"
        con.execute(f"create or replace temp table refresh as select * from postgres_query('pg', {sql_str(sql)})")
        # Stamped no earlier than the purge, so the rule "versions before the purge go" keeps it next time.
        con.execute("""update refresh set _changed_at = greatest(_changed_at,
                         (select max(l.created_at) from ledger l
                          where l.kind = 'source_rows' and l.target_id = refresh.id))""")
        if con.execute("select count(*) from refresh").fetchone()[0]:
            write_batch(con, lake, BY_NAME[name], batch_name("refresh"), "refresh")
    con.execute("drop table if exists refresh")
