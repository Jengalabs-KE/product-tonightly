"""ps2013 takedown drill, warehouse step: a place removed by a takedown leaves every landing file at the next run.

Needs tonightly_b32 with the fixture world (bin/test.sh builds it), like test_integration.py. The database side
of the drill (every other copy) is supabase/tests/ps2013_takedown_drill_test.sql; this file proves the lake
applies the `place` tombstone that the removal writes, within one nightly run.
"""

from __future__ import annotations

import json
import time

import duckdb
import pytest
from conftest import owner

from tonightly_warehouse import __main__ as cli
from tonightly_warehouse.db import Config
from tonightly_warehouse.lake import Lake
from tonightly_warehouse.specs import TABLES

pytestmark = pytest.mark.integration

# The bare row of a removed place stays in the database (name, category and point, so links work), and the
# warehouse reads it again after it applies the tombstone. Every other table must hold nothing for the place.
KEPT_BARE = {"places"}
DAY_SECONDS = 24 * 3600


def run_nightly(cfg: Config, lake: Lake, names: list[str]) -> dict:
    assert cli.nightly(cfg, lake, False, names) == 0
    runs = sorted((lake.root / "runs").glob("*.json"), key=lambda p: p.stat().st_mtime)
    return json.loads(runs[-1].read_text())


def landing_rows(lake: Lake, table: str, column: str, value: str) -> int:
    folder = lake.root / "landing" / table
    if not folder.exists() or not any(folder.glob("*.parquet")):
        return 0
    con = duckdb.connect()
    src = f"read_parquet('{lake.landing_glob(table)}', union_by_name = true)"
    cols = {c[0] for c in con.execute(f"describe select * from {src}").fetchall()}
    if column not in cols:
        return 0
    return con.execute(f'select count(*) from {src} where cast("{column}" as varchar) = $v', {"v": value}).fetchone()[0]


def place_tables() -> list[tuple[str, str]]:
    return [(t.name, t.place) for t in TABLES if t.place and t.name not in KEPT_BARE]


def test_removed_place_leaves_every_landing_file(cfg, lake, names):
    run_nightly(cfg, lake, names)  # the lake holds the fixture world
    with owner(cfg.database_url) as c:
        row = c.execute(
            """select p.id::text from public.places p
                where p.listing_status = 'live'
                  and exists (select 1 from public.place_field_values v where v.place_id = p.id)
                  and not exists (select 1 from public.events e where e.place_id = p.id)
                order by p.id limit 1""").fetchone()
    if row is None:
        pytest.skip("the fixture world has no live place with values and no events")
    pid = row[0]
    held = [name for name, col in place_tables() if landing_rows(lake, name, col, pid)]
    assert held, "the drill needs a place the lake holds rows for"

    started = time.monotonic()
    with owner(cfg.database_url) as c:
        c.execute("select private.admin_remove_listing('places', %s::uuid, 'takedown')", (pid,))
        n = c.execute("select count(*) from public.warehouse_tombstones where kind = 'place' and target_id = %s::uuid",
                      (pid,)).fetchone()[0]
    assert n == 1, "the removal tells the warehouse"

    run_nightly(cfg, lake, names)
    left = {name: landing_rows(lake, name, col, pid) for name, col in place_tables()}
    assert not any(left.values()), {k: v for k, v in left.items() if v}
    with owner(cfg.database_url) as c:
        waiting = c.execute("select count(*) from public.warehouse_tombstones "
                            "where kind = 'place' and target_id = %s::uuid and exported_at is null", (pid,)).fetchone()[0]
    assert waiting == 0, "the tombstone is marked done once every file is clean"
    seconds = time.monotonic() - started
    print(f"drill warehouse seconds: {seconds:.1f}")
    assert seconds < DAY_SECONDS
