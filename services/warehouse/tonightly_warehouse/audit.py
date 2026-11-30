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

    every = con.execute(f"select distinct chain, last_seq, last_hash, taken_at from "
                        f"read_parquet({sql_str(str(lake.root / 'audit' / 'checkpoints' / '*.parquet'))}) "
                        f"where last_seq > 0").fetchall()  # an empty chain has nothing to prove
    broken = []
    with pg(cfg) as conn:
        for table, seq, h, taken in every:
            ok = conn.execute("select wh_export.chain_contains(%s, %s, %s, %s)", (table, seq, h, taken)).fetchone()[0]
            if not ok:
                broken.append({"chain": table, "seq": seq, "copied_at": str(taken)})
        conn.commit()
    return {"heads_copied": len(heads), "copies_checked": len(every), "broken": broken}
