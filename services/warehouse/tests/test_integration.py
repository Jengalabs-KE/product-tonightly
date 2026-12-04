"""The warehouse against a real database: tonightly_b32 with the fixture world (bin/test.sh builds it).

The tests run in file order and change the database (a deletion, a purge), so bin/test.sh rebuilds it first.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import duckdb
import pytest
from conftest import owner

from tonightly_warehouse import __main__ as cli
from tonightly_warehouse import build, checks, privacy
from tonightly_warehouse.db import Config, duck
from tonightly_warehouse.lake import Lake

pytestmark = pytest.mark.integration


def run_nightly(cfg: Config, lake: Lake, names: list[str], weekly: bool = False) -> dict:
    assert cli.nightly(cfg, lake, weekly, names) == 0, last_run(lake)
    return last_run(lake)


def last_run(lake: Lake) -> dict:
    runs = sorted((lake.root / "runs").glob("*.json"), key=lambda p: p.stat().st_mtime)
    return json.loads(runs[-1].read_text())


def model_rows(lake: Lake, name: str, where: str = "true") -> int:
    return duckdb.connect().execute(f"select count(*) from read_parquet('{lake.model_file(name)}') where {where}").fetchone()[0]


def lake_contains(lake: Lake, needle: str) -> list[str]:
    """Every Parquet file in the lake that holds this value anywhere, as text."""
    con = duckdb.connect()
    hits = []
    for f in lake.all_parquet():
        cols = [c[0] for c in con.execute(f"describe select * from read_parquet('{f}')").fetchall()]
        if not cols:
            continue
        expr = " or ".join(f"contains(cast(\"{c}\" as varchar), $needle)" for c in cols)
        if con.execute(f"select count(*) from read_parquet('{f}') where {expr}", {"needle": needle}).fetchone()[0]:
            hits.append(str(f.relative_to(lake.root)))
    return hits


def test_nightly_from_zero_on_fixture_data(cfg, lake, names):
    r = run_nightly(cfg, lake, names, weekly=True)
    assert r["ok"]
    assert all(c["ok"] for c in r["checks"]), [c for c in r["checks"] if not c["ok"]]
    assert r["privacy"] == []
    assert r["export"]["total"] > 10_000
    assert r["build"]["model_rows"]["fact_interaction"] > 3000
    # 12 fixture plans, one of them a party; B31 keeps party plans out of the warehouse
    assert r["build"]["model_rows"]["fact_plan"] == 11
    # The marts are back in Postgres for the admin console.
    with owner(cfg.database_url) as c:
        for m, n in r["publish"]["marts"].items():
            assert n > 0, m
            assert c.execute(f"select count(*) from public.{m}").fetchone()[0] == n
        assert c.execute("select ok from public.warehouse_runs where id = %s", (r["run"],)).fetchone()[0] is True


def test_no_name_number_or_coordinate_in_any_parquet_file(lake, names):
    assert names, "fixture names list missing"
    assert privacy.scan(lake, names) == []
    # The planted text (Ask text, candidate fields, booking notes, chat, encrypted phones) never left the database.
    for planted in ("+254000100001", "Mama Oliech", "Wanjiru's pop-up", "Ask for Kevin", "near Amani"):
        assert lake_contains(lake, planted) == [], planted


def test_rebuild_from_zero_gives_the_same_model(cfg, lake):
    con = duck()
    first = build.build(lake, con, cfg.now)
    snap = {m: duckdb.connect().execute(f"select * exclude (built_at) from read_parquet('{lake.model_file(m)}')"
                                        ).fetchall() if "built_at" in _cols(lake, m) else
            duckdb.connect().execute(f"select * from read_parquet('{lake.model_file(m)}')").fetchall()
            for m in first["model_rows"]}
    import shutil
    shutil.rmtree(lake.root / "model")
    second = build.build(lake, duck(), cfg.now)
    assert first["model_rows"] == second["model_rows"]
    for m, rows in snap.items():
        q = (f"select * exclude (built_at) from read_parquet('{lake.model_file(m)}')" if "built_at" in _cols(lake, m)
             else f"select * from read_parquet('{lake.model_file(m)}')")
        assert sorted(map(repr, duckdb.connect().execute(q).fetchall())) == sorted(map(repr, rows)), m
    res = checks.run(con, build.ts_literal(cfg.now), with_database=False, cutoff_day=build.cutoff_literal(cfg.now))
    assert all(c["ok"] for c in res), [c for c in res if not c["ok"]]


def _cols(lake: Lake, m: str) -> list[str]:
    return [c[0] for c in duckdb.connect().execute(f"describe select * from read_parquet('{lake.model_file(m)}')").fetchall()]


def test_a_late_commit_inside_the_overlap_is_still_exported(cfg, lake, names):
    wm = datetime.fromisoformat(lake.watermarks()["watermarks"]["events_raw"])
    late = wm - timedelta(minutes=20)  # a row that arrived after the export started but was stamped before it
    with owner(cfg.database_url) as c:
        c.execute("""insert into public.events_raw (id, name, occurred_at, platform, properties, created_at)
                     values ('00000000-0000-4000-8000-00000000b32a', 'map_opened', %s, 'web', '{}', %s)""", (late, late))
    r = run_nightly(cfg, lake, names)
    assert model_rows(lake, "fact_interaction", "event_row_id = '00000000-0000-4000-8000-00000000b32a'") == 1
    assert all(c["ok"] for c in r["checks"])


def test_an_undo_in_the_app_leaves_the_current_tables(cfg, lake, names):
    with owner(cfg.database_url) as c:
        save_id, pid = c.execute("""select s.id, k.pseudo_id from public.saves s
                                    join pseudo.pseudonym_keys k on k.user_id = s.user_id limit 1""").fetchone()
        c.execute("delete from public.saves where id = %s", (save_id,))
        n_follows = c.execute("select count(*) from public.follows").fetchone()[0]
        c.execute("delete from public.follows where ctid = (select ctid from public.follows limit 1)")
    r = run_nightly(cfg, lake, names)
    assert r["export"]["gone"].get("saves") == 1 and r["export"]["gone"].get("follows") == 1
    con = duck()
    from tonightly_warehouse import build as b
    b.stage(lake, con)
    assert con.execute("select count(*) from cur_saves where id = ?", [save_id]).fetchone()[0] == 0
    assert con.execute("select count(*) from cur_follows").fetchone()[0] == n_follows - 1
    # History keeps it: the save happened.
    assert con.execute("select count(*) from raw_saves where id = ?", [save_id]).fetchone()[0] == 1
    assert all(c["ok"] for c in r["checks"])


def test_a_write_after_the_export_does_not_fail_the_checks(cfg, lake, names):
    from tonightly_warehouse import export as ex
    real = ex.mark_gone

    def write_meanwhile(*a, **k):  # runs after every table was read: like an event arriving at 2am
        with owner(cfg.database_url) as c:
            c.execute("select private.track_events(null, %s::jsonb)", (json.dumps([{
                "id": "00000000-0000-4000-8000-00000000b32b", "name": "map_opened", "platform": "web",
                "occurred_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"), "properties": {}}]),))
        return real(*a, **k)
    ex.mark_gone = write_meanwhile
    try:
        r = run_nightly(cfg, lake, names)
    finally:
        ex.mark_gone = real
    assert all(c["ok"] for c in r["checks"]), [c for c in r["checks"] if not c["ok"]]


def test_a_long_transaction_open_during_the_export(cfg, lake, names):
    """Like the Overture import: rows stamped at its start, committed after the export read the table."""
    import psycopg

    from tonightly_warehouse import export as ex
    long = psycopg.connect(cfg.database_url)
    long.execute("""insert into public.events_raw (id, name, occurred_at, platform, properties)
                    values ('00000000-0000-4000-8000-00000000b32c', 'map_opened', now(), 'web', '{}')""")
    # Another row commits after the long one began, so the batch's newest row is later than its start.
    with owner(cfg.database_url) as c:
        c.execute("""insert into public.events_raw (id, name, occurred_at, platform, properties)
                     values ('00000000-0000-4000-8000-00000000b32d', 'map_opened', now(), 'web', '{}')""")
    real = ex.mark_gone

    def commit_meanwhile(*a, **k):
        long.commit()  # after every table was read, before the checks
        # And an unsave after the export saw the keys: it must not fail tonight's checks either.
        with owner(cfg.database_url) as c:
            c.execute("delete from public.saves where ctid = (select ctid from public.saves limit 1)")
        return real(*a, **k)
    ex.mark_gone = commit_meanwhile
    try:
        r = run_nightly(cfg, lake, names)
    finally:
        ex.mark_gone = real
        long.close()
    assert all(c["ok"] for c in r["checks"]), [c for c in r["checks"] if not c["ok"]]
    assert r["export"]["oldest_open_transaction"] is not None
    r = run_nightly(cfg, lake, names)  # the held-back watermark brings it in
    assert model_rows(lake, "fact_interaction", "event_row_id = '00000000-0000-4000-8000-00000000b32c'") == 1
    assert all(c["ok"] for c in r["checks"])


def test_turning_personalisation_off_takes_the_profile_out_of_the_lake(cfg, lake, names):
    with owner(cfg.database_url) as c:
        user, pid = c.execute("""select t.user_id, k.pseudo_id from public.taste_profiles t
                                 join pseudo.pseudonym_keys k on k.user_id = t.user_id where t.personalisation
                                 order by t.user_id limit 1""").fetchone()
        # The person says no; the database puts the profile's copy off.
        c.execute("""insert into public.consents (user_id, type, granted, wording_version, surface)
                     values (%s, 'personalisation', false, 'C-1', 'settings')""", (user,))
    assert lake_contains(lake, str(pid))
    r = run_nightly(cfg, lake, names)
    assert r["export"]["gone"].get("taste_profiles") == 1
    con = duckdb.connect()
    left = con.execute(f"select count(*), count(taste_vector) + count(category_weights) + count(top_tags) "
                       f"from read_parquet('{lake.landing_glob('taste_profiles')}', union_by_name = true) "
                       f"where user_pid = '{pid}'").fetchone()
    assert left == (1, 0), left  # only the gone marker, with no profile in it
    assert model_rows(lake, "snap_taste_daily", f"user_pid = '{pid}'") == 0
    assert all(c["ok"] for c in r["checks"])


def test_account_deletion_reaches_every_file(cfg, lake, names):
    with owner(cfg.database_url) as c:
        user, pid = c.execute("""select u.id, k.pseudo_id from public.users u join pseudo.pseudonym_keys k on k.user_id = u.id
                                 where u.first_name = 'Otieno'""").fetchone()
        assert c.execute("select count(*) from public.events_raw where pseudo_user_id = %s", (pid,)).fetchone()[0] > 0
    assert lake_contains(lake, str(pid)), "the person should be in the lake before the deletion"
    with owner(cfg.database_url) as c:
        c.execute("select private.delete_account(%s, false)", (user,))
        # B32's trigger: their raw events leave the database with the tombstone.
        assert c.execute("select count(*) from public.events_raw where pseudo_user_id = %s", (pid,)).fetchone()[0] == 0
    r = run_nightly(cfg, lake, names)
    assert r["deletions"]["tombstones"] >= 1
    assert lake_contains(lake, str(pid)) == ["state/tombstones.parquet"]
    assert model_rows(lake, "dim_user", f"user_pid = '{pid}'") == 0
    with owner(cfg.database_url) as c:
        assert c.execute("select count(*) from public.warehouse_tombstones where exported_at is null").fetchone()[0] == 0
    assert all(c["ok"] for c in r["checks"])


def test_ledger_forgets_deleted_people_after_90_days(cfg, lake, names):
    later = Config(cfg.database_url, cfg.role, cfg.now + timedelta(days=91))
    from tonightly_warehouse import tombstones
    tombstones.apply(later, lake, duck(later))
    con = duckdb.connect()
    left = con.execute(f"select count(*) from read_parquet('{lake.root / 'state' / 'tombstones.parquet'}') "
                       "where kind = 'user'").fetchone()[0]
    assert left == 0


def test_purge_drill_vendor_source(cfg, lake, names):
    with owner(cfg.database_url) as c:
        vendor = c.execute("select id from public.sources where key like 'fixture_vendor_%'").fetchone()[0]
        places = c.execute("select count(distinct place_id) from public.place_ratings_external where source_id = %s",
                           (vendor,)).fetchone()[0]
        assert places > 0
    assert model_rows(lake, "fact_rating_snapshot", f"source_id = '{vendor}'") > 0
    with owner(cfg.database_url) as c:
        c.execute("select private.purge_source(%s, null)", (vendor,))
    r = run_nightly(cfg, lake, names)
    assert r["deletions"]["purges"] >= 1
    con = duckdb.connect()
    for t in ("place_ratings_external", "place_field_values", "deals", "event_sources", "venue_changes", "candidates"):
        n = con.execute(f"select count(*) from read_parquet('{lake.landing_glob(t)}', union_by_name = true) "
                        f"where source_id = '{vendor}'").fetchone()[0]
        assert n == 0, t
    assert model_rows(lake, "fact_rating_snapshot", f"source_id = '{vendor}'") == 0
    assert model_rows(lake, "fact_place_field_change", f"source_id = '{vendor}'") == 0
    # The places stay (other sources hold them) and no page breaks: each still has a current version.
    with owner(cfg.database_url) as c:
        live = c.execute("select count(*) from public.places").fetchone()[0]
    assert model_rows(lake, "dim_place", "is_current") == live
    assert model_rows(lake, "dim_source", f"source_id = '{vendor}' and purged") > 0
    assert all(c["ok"] for c in r["checks"]), [c for c in r["checks"] if not c["ok"]]


def test_weekly_reliability_moves_once_a_week(cfg, lake, names):
    with owner(cfg.database_url) as c:
        before = dict(c.execute("select id, reliability from public.sources").fetchall())
    run_nightly(cfg, lake, names, weekly=True)  # same week as the first run: nothing moves again
    with owner(cfg.database_url) as c:
        after = dict(c.execute("select id, reliability from public.sources").fetchall())
        logged = c.execute("select count(*), count(distinct target_id) from public.audit_log "
                           "where action = 'source_reliability_updated'").fetchone()
    assert before == after
    assert logged[0] == logged[1]


def test_build_needs_no_database(lake):
    r = build.build(lake, duck(), datetime.now(UTC))
    assert r["model_rows"]["mart_funnel_weekly"] > 0
