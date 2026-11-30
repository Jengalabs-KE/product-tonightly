"""The daily copy of the audit chain heads, kept outside the database (supabase/README, "History and audit").

Each run copies `private.audit_checkpoint()` (the newest row number and hash of each audit chain) and the
anchors left by the 7-year trim into the lake, and keeps every copy. It then asks the database whether
each copied head is still in its chain. A "no" means a chain was rewritten after that copy was taken,
which only someone with the database owner's rights could do: the run fails and says which chain.
"""

from __future__ import annotations

import duckdb

from .db import Config, pg, sql_str
from .lake import Lake


def copy_and_verify(cfg: Config, lake: Lake, con: duckdb.DuckDBPyConnection, run_id: str) -> dict:
    with pg(cfg) as conn:
        heads = conn.execute("select chain, last_seq, last_hash, taken_at from wh_export.audit_checkpoint()").fetchall()
        conn.commit()
    con.execute("create or replace temp table heads (chain varchar, last_seq bigint, last_hash varchar, "
                "taken_at timestamptz)")
    if heads:
        con.executemany("insert into heads values (?, ?, ?, ?)", heads)
    f = lake.path("audit", "checkpoints", f"{run_id}.parquet")
    con.execute(f"copy heads to {sql_str(str(f))} (format parquet)")
    con.execute(f"create or replace temp table anchors as select * from postgres_query('pg', "
                f"{sql_str('select * from wh_export.audit_anchors')})")
    if con.execute("select count(*) from anchors").fetchone()[0]:
        dest = lake.path("audit", "anchors", f"{run_id}.parquet")
        con.execute(f"copy anchors to {sql_str(str(dest))} (format parquet)")

    # A rewrite of any row at or before an earlier copy's head changes that head's hash, so the newest earlier
    # copy of each chain is enough; checking every copy every night would grow without end.
    every = con.execute(f"""select chain, last_seq, last_hash, taken_at from
                            read_parquet({sql_str(str(lake.root / 'audit' / 'checkpoints' / '*.parquet'))})
                            where last_seq > 0 and taken_at < (select coalesce(min(taken_at), 'infinity') from heads)
                            qualify row_number() over (partition by chain order by last_seq desc, taken_at desc) = 1"""
                        ).fetchall()  # an empty chain has nothing to prove
    broken = []
    with pg(cfg) as conn:
        for table, seq, h, taken in every:
            ok = conn.execute("select wh_export.chain_contains(%s, %s, %s, %s)", (table, seq, h, taken)).fetchone()[0]
            if not ok:
                broken.append({"chain": table, "seq": seq, "copied_at": str(taken)})
        conn.commit()
    # An anchor, once written, never changes: compare every copy of each one.
    changed_anchors = 0
    anchors_glob = sql_str(str(lake.root / "audit" / "anchors" / "*.parquet"))
    if any((lake.root / "audit" / "anchors").glob("*.parquet")):
        changed_anchors = con.execute(f"""select count(*) from (
            select id from read_parquet({anchors_glob}, union_by_name = true)
            group by id having count(distinct (chain, last_seq, last_hash, rows_removed)) > 1)""").fetchone()[0]
        if changed_anchors:
            broken.append({"chain": "audit_anchors", "changed_anchors": changed_anchors})
        # An anchor, once copied, must still be there.
        tonight = lake.root / "audit" / "anchors" / f"{run_id}.parquet"
        tonight_ids = (f"select id from read_parquet({sql_str(str(tonight))})" if tonight.exists()
                       else "select null::bigint as id where false")
        lost = con.execute(f"select count(distinct id) from read_parquet({anchors_glob}, union_by_name = true) "
                           f"where id not in ({tonight_ids})").fetchone()[0]
        if lost:
            broken.append({"chain": "audit_anchors", "anchors_missing": lost})
    return {"heads_copied": len(heads), "copies_checked": len(every), "broken": broken}
