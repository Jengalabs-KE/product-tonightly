"""The nightly schedule, budgets, run logs, monitoring and alerts (Postgres; rolled back after each test)."""

from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta

import pytest

from discovery.budget import BudgetedFetcher, BudgetSpent, SourceBudget, load_company_budget, record_spend
from discovery.db import connect_postgres
from discovery.monitor import Notifier, breaker_states
from discovery.schedule import ScheduleConfig, Scheduler, nights_report, tick_lock
from discovery.store import Store

from conftest import NAIROBI, PG_URL
from helpers import FIXTURES, fixture_ctx
from test_writer import _seed_places

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


class Clock:
    def __init__(self, t: datetime):
        self.t = t

    def __call__(self) -> datetime:
        return self.t


@pytest.fixture
def sched(tmp_path):
    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    store = Store(conn=conn)
    _seed_places(conn)  # the fixture's known venues as open-data places
    clock = Clock(datetime(2026, 12, 3, 1, 0, tzinfo=NAIROBI))
    ctx = fixture_ctx(clock.t)
    _, checks = __import__("discovery.pipeline", fromlist=["load_state"]).load_state(FIXTURES / "state.json")
    store.seed_source_checks(checks, clock.t)
    notifier = Notifier(tmp_path / "alerts.log", webhook="")
    s = Scheduler(ctx.city, store, ctx.fetcher, ctx.optout, FIXTURES, tmp_path, notifier=notifier, clock=clock,
                  cfg=ScheduleConfig(tz=NAIROBI))
    yield s, clock, tmp_path
    conn.raw.rollback()
    conn.close()


# ------------------------------------------------------------------ without a database


def test_night_window_is_server_time_midnight_to_six():
    cfg = ScheduleConfig(tz=NAIROBI)
    d = date(2026, 12, 3)
    assert cfg.night_of(datetime(2026, 12, 2, 23, 59, tzinfo=NAIROBI)) is None
    assert cfg.night_of(datetime(2026, 12, 3, 0, 0, tzinfo=NAIROBI)) == d
    assert cfg.night_of(datetime(2026, 12, 3, 5, 59, tzinfo=NAIROBI)) == d
    assert cfg.night_of(datetime(2026, 12, 3, 6, 0, tzinfo=NAIROBI)) is None
    assert cfg.last_night(datetime(2026, 12, 3, 6, 5, tzinfo=NAIROBI)) == d
    assert cfg.last_night(datetime(2026, 12, 3, 3, 0, tzinfo=NAIROBI)) == date(2026, 12, 2)
    late = ScheduleConfig(window_start=time(22), window_end=time(4), tz=NAIROBI)
    assert late.night_of(datetime(2026, 12, 3, 2, 0, tzinfo=NAIROBI)) == date(2026, 12, 2)
    assert late.night_of(datetime(2026, 12, 3, 23, 0, tzinfo=NAIROBI)) == d


def test_source_budget_stops_the_source_not_the_night():
    budget = SourceBudget(max_fetches=2)

    class Inner:
        def get(self, url):
            return url

    f = BudgetedFetcher(Inner(), budget)
    f.get("a"), f.get("b")
    with pytest.raises(BudgetSpent):
        f.get("c")
    assert budget.spent_reason == "fetch budget of 2 pages used"


def test_tick_lock_lets_one_tick_in(tmp_path):
    with tick_lock(tmp_path / "t.lock") as a:
        with tick_lock(tmp_path / "t.lock") as b:
            assert a is True and b is False


# ------------------------------------------------------------------ the schedule on the real schema


@pg
@pytest.mark.usefixtures("fixture_links_checked")
def test_a_night_runs_each_due_source_once_and_writes_the_report(sched):
    s, clock, var = sched
    out = s.tick()
    ran = {x["source"] for x in out["sources"] if "source" in x and "skipped" not in x}
    assert ran == {"luma:nairobi", "ical:venues", "rss:organisers", "jsonld:seeds", "poster:inbox"}  # not vendor, not forms
    runs = s.db.execute("select source_key, fetched, published, queued, finished_at, trigger from discovery_runs").fetchall()
    assert len(runs) == 5 and all(r["finished_at"] and r["trigger"] == "nightly" for r in runs)
    assert sum(r["fetched"] for r in runs) > 0 and sum(r["published"] for r in runs) >= 1
    # A quarter of an hour later nothing is due.
    clock.t += timedelta(minutes=15)
    again = s.tick()
    assert [x for x in again["sources"] if "source" in x] == []
    # After 06:00 the night closes with its report.
    clock.t = datetime(2026, 12, 3, 6, 5, tzinfo=NAIROBI)
    done = s.tick()
    rep = done["night_report"]
    assert not any(k.startswith(("night_", "tick_step_failed:")) for k in out["alerts"] + done["alerts"])
    assert rep["night"] == "2026-12-03" and rep["found"] == sum(r["fetched"] for r in runs)
    # Each item counts once in the night's totals, however many sources saw it (per-source rows count it per source).
    assert 1 <= rep["auto_published"] <= sum(r["published"] for r in runs) and rep["not_finished"] == []
    listed = s.db.execute("select count(*) from discovery_items where decision = 'publish'").fetchone()[0]
    assert rep["auto_published"] == listed
    assert (var / "reports" / "nairobi-2026-12-03.md").read_text().startswith("# Plansy discovery: Nairobi")
    row = s.db.execute("select finished_at, report from discovery_nights where night = '2026-12-03'").fetchone()
    assert row["finished_at"] and json.loads(row["report"])["queued"] == rep["queued"]
    assert nights_report(s.db, "nairobi", 7)["totals"]["found"] == rep["found"]
    # The next night everything is due again.
    clock.t = datetime(2026, 12, 4, 0, 30, tzinfo=NAIROBI)
    nxt = s.tick()
    assert {x["source"] for x in nxt["sources"] if "source" in x and "skipped" not in x} == ran


@pg
def test_daytime_ticks_only_recheck_and_sync(sched):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 14, 0, tzinfo=NAIROBI)
    out = s.tick()
    assert out["sources"] == [] and "rechecks" in out
    assert s.db.execute("select count(*) from discovery_runs").fetchone()[0] == 0


@pg
def test_weekly_source_waits_a_week(sched):
    s, clock, _ = sched
    s.city.source("jsonld:seeds").options["cadence"] = "weekly"
    s.tick()
    clock.t = datetime(2026, 12, 4, 1, 0, tzinfo=NAIROBI)
    assert "jsonld:seeds" not in {x.id for x in s.due_sources(date(2026, 12, 4), clock.t)}
    assert "jsonld:seeds" in {x.id for x in s.due_sources(date(2026, 12, 10), datetime(2026, 12, 10, 1, tzinfo=NAIROBI))}


@pg
def test_no_source_starts_too_close_to_six(sched):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 5, 55, tzinfo=NAIROBI)
    out = s.tick()
    assert out["sources"] and all("skipped" in x for x in out["sources"] if "source" in x)
    clock.t = datetime(2026, 12, 3, 6, 5, tzinfo=NAIROBI)
    closed = s.tick()
    rep = closed["night_report"]
    assert set(rep["not_finished"]) >= {"luma:nairobi"}
    assert "night_unfinished:nairobi:2026-12-03" in closed["alerts"]  # so `discovery tick` can exit 3
    assert s.db.execute("select severity from discovery_alerts where key like 'night_unfinished:%'").fetchone()[0] == "critical"


@pg
def test_budget_and_blocked_sources_raise_alerts_and_clear(sched):
    s, clock, var = sched
    s.city.source("luma:nairobi").options["budget"] = {"max_fetches": 0}
    out = s.tick()
    luma = next(x for x in out["sources"] if x.get("source") == "luma:nairobi")
    assert luma["stopped_reason"] and luma["fetches"] == 0
    keys = {r[0] for r in s.db.execute("select key from discovery_alerts where resolved_at is null").fetchall()}
    assert "source_budget:luma:nairobi" in keys
    assert "source_blocked:jsonld:seeds" in keys  # the fixture's guarded site shows a bot check
    assert "source_budget:luma:nairobi" in (var / "alerts.log").read_text()
    stopped = s.db.execute("select stopped_reason from discovery_runs where source_key = 'luma:nairobi'").fetchone()[0]
    assert stopped == "fetch budget of 0 pages used"
    # Next night with the budget back: the alert resolves.
    del s.city.source("luma:nairobi").options["budget"]
    clock.t = datetime(2026, 12, 4, 1, 0, tzinfo=NAIROBI)
    s.tick()
    assert s.db.execute("select resolved_at from discovery_alerts where key = 'source_budget:luma:nairobi'").fetchone()[0]


@pg
def test_a_stopped_schedule_is_noticed(sched):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 12, 0, tzinfo=NAIROBI)
    s.tick()
    clock.t += timedelta(hours=3)
    out = s.tick()
    assert "tick_gap:nairobi" in out["alerts"]
    clock.t += timedelta(minutes=15)
    s.tick()
    assert s.db.execute("select resolved_at from discovery_alerts where key = 'tick_gap:nairobi'").fetchone()[0]


def _paid(db, day, zero_spend=True):
    """The paid path, for the day Nilay sets a cap: a $5 company cap (zero spend switched off)."""
    b = load_company_budget(db, day, zero_spend=True)
    b.cap_micro_usd = 5_000_000
    return b


@pg
def test_company_budget_warns_at_70_percent(sched, monkeypatch):
    import discovery.schedule as schedule_mod

    monkeypatch.setattr(schedule_mod, "load_company_budget", _paid)
    s, clock, _ = sched
    s.city.zero_spend = False
    b = _paid(s.db, clock.t.date())
    record_spend(s.db, b, int(b.cap_micro_usd * 0.75))
    out = s.tick()
    assert any(k.startswith("company_budget:") for k in out["alerts"])
    assert _paid(s.db, clock.t.date()).allows(urgent=False)
    record_spend(s.db, b, b.cap_micro_usd)
    b2 = _paid(s.db, clock.t.date())
    assert b2.state == "tripped" and not b2.allows(urgent=False) and b2.allows(urgent=True)


@pg
def test_source_breaker_sends_everything_from_the_source_to_a_person(sched):
    s, clock, _ = sched
    s.tick()  # first night publishes some items
    db = s.db
    ref = s.writer.controls["luma:nairobi"].uuid
    for i in range(20):
        db.execute("insert into spot_checks (item_table, item_id, source_id, sampled_at, correct) values ('events', gen_random_uuid(), ?, ?, ?)",
                   (ref, (clock.t - timedelta(days=1)).isoformat(), i > 0))  # 1 wrong of 20 = 5%
    clock.t = datetime(2026, 12, 4, 1, 0, tzinfo=NAIROBI)
    out = s.tick()
    assert out["breakers"]["sources"]["luma:nairobi"]["tripped"]
    assert "source_breaker:luma:nairobi" in out["alerts"]
    luma = next(x for x in out["sources"] if x.get("source") == "luma:nairobi")
    assert luma["published"] == 0


@pg
def test_one_person_reporting_often_counts_once_a_listing_towards_the_city_breaker(sched):
    s, clock, _ = sched
    s.tick()
    db = s.db
    listing, other = [db.execute(
        """update discovery_items set listing_table = 'events', listing_id = gen_random_uuid()
            where id = (select id from discovery_items where listing_id is null order by id limit 1) returning listing_id""").fetchone()[0]
        for _ in range(2)]
    before = breaker_states(db, s.writer.city_uuid, clock.t)[1]["corrections"]
    db.execute("reset role")  # members file reports through the API, not as the writer
    people = [db.execute("insert into auth.users (id) values (gen_random_uuid()) returning id").fetchone()[0] for _ in range(2)]
    for person in people:
        db.execute("insert into users (id, first_name) values (?, 'Test')", (person,))

    def report(person, target, claim):
        db.execute("""insert into field_reports (user_id, target_table, target_id, claim, created_at)
                      values (?, 'events', ?, ?, ?)""", (person, target, claim, (clock.t - timedelta(hours=1)).isoformat()))

    def added():
        db.execute("set role tonightly_discovery")
        n = breaker_states(db, s.writer.city_uuid, clock.t)[1]["corrections"] - before
        db.execute("reset role")
        return n

    for claim in ("closed", "moved", "wrong_hours", "wrong_price", "cancelled"):
        report(people[0], listing, claim)
    assert added() == 1  # five facts from one person on one listing
    report(people[1], listing, "closed")
    assert added() == 2  # a second person
    report(people[0], other, "closed")
    assert added() == 3  # the first person, about another listing
    report(None, listing, "closed"), report(None, listing, "moved")
    assert added() == 4  # deleted accounts can't be told apart: one a listing
    db.execute("set role tonightly_discovery")


# ------------------------------------------------------------------ closing a failed night

SEEDS = "jsonld:seeds"


def _only(s, source_id):
    for src in s.city.sources:
        src.enabled = src.id == source_id


def _switch_off(s):
    s.city.source(SEEDS).enabled = False


def _break_the_run(monkeypatch):
    """The night's run starts its sources, then fails as a whole."""
    import discovery.schedule as schedule_mod

    def run(city, *args, only, before_source, **kwargs):
        for src in city.sources:
            if src.id in only:
                before_source(src)
        raise RuntimeError("the database went away")

    monkeypatch.setattr(schedule_mod, "run", run)


def _night_alerts(s):
    return s.db.execute("""select resolved_at, notified_at from discovery_alerts where key = 'night_failed:nairobi'
                            order by first_at""").fetchall()


@pg
def test_a_failed_night_closes_once_its_only_source_is_switched_off(sched, monkeypatch):
    s, clock, _ = sched
    _only(s, SEEDS)
    _break_the_run(monkeypatch)
    assert "night_failed:nairobi" in s.tick()["alerts"]
    assert [a["resolved_at"] for a in _night_alerts(s)] == [None]
    _switch_off(s)
    clock.t += timedelta(minutes=15)
    assert "night_failed:nairobi" not in s.tick()["alerts"]
    assert [bool(a["resolved_at"]) for a in _night_alerts(s)] == [True]
    # A later, new failure is a new alert, and somebody is told.
    s.city.source(SEEDS).enabled = True
    clock.t = datetime(2026, 12, 4, 1, 0, tzinfo=NAIROBI)
    assert "night_failed:nairobi" in s.tick()["alerts"]
    first, later = _night_alerts(s)
    assert first["resolved_at"] and later["resolved_at"] is None and later["notified_at"]


@pg
def test_a_failed_night_stays_open_while_a_source_is_to_be_retried(sched, monkeypatch):
    s, clock, _ = sched
    _only(s, SEEDS)
    _break_the_run(monkeypatch)
    s.tick()
    assert [x.id for x in s.due_sources(date(2026, 12, 3), clock.t)] == [SEEDS]
    assert [a["resolved_at"] for a in _night_alerts(s)] == [None]


@pg
def test_a_failed_night_stays_open_after_a_source_failed_three_times(sched, monkeypatch):
    s, clock, _ = sched
    _only(s, SEEDS)
    _break_the_run(monkeypatch)
    for _ in range(3):
        s.tick()
        clock.t += timedelta(minutes=15)
    assert s.due_sources(date(2026, 12, 3), clock.t) == []  # given up for tonight, not done
    s.tick()
    assert [a["resolved_at"] for a in _night_alerts(s)] == [None]


@pg
def test_a_killed_tick_then_a_switch_off_does_not_stay_failed(sched):
    s, clock, _ = sched
    _only(s, SEEDS)
    s.writer.ensure_sources(clock.t)
    # What a killed tick leaves behind: a run with no finished_at.
    s.db.execute("""insert into discovery_runs (source_id, source_key, city, trigger, started_at)
                    values (?, ?, 'nairobi', 'nightly', ?)""",
                 (s.writer.controls[SEEDS].uuid, SEEDS, (clock.t - timedelta(minutes=15)).isoformat()))
    _switch_off(s)
    s.tick()  # says the run was interrupted, and has nothing left to try
    assert [bool(a["resolved_at"]) for a in _night_alerts(s)] == [True]
    clock.t += timedelta(minutes=15)
    assert "night_failed:nairobi" not in s.tick()["alerts"]


@pg
def test_a_night_run_by_hand_for_another_date_reports_its_sources_as_done(sched):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 15, 0, tzinfo=NAIROBI)
    s.tick(force_night=date(2026, 12, 4))
    rep = s.finish_night(date(2026, 12, 4))
    assert rep["not_finished"] == [] and rep["found"] > 0


@pg
def test_the_night_report_has_source_health_with_yield_and_last_success(sched):
    s, clock, var = sched
    s.tick()
    clock.t = datetime(2026, 12, 3, 6, 5, tzinfo=NAIROBI)
    rep = s.tick()["night_report"]
    stored = json.loads(s.db.execute("select report from discovery_nights where night = '2026-12-03'").fetchone()[0])
    on = [x.id for x in s.city.sources if x.enabled]
    assert [h["source_key"] for h in stored["source_health"]] == on
    luma = next(h for h in stored["source_health"] if h["source_key"] == "luma:nairobi")
    assert luma["state"] == "ok" and luma["runs"] == 1 and luma["found"] > 0 and luma["last_success_at"]
    never = [h for h in stored["source_health"] if h["state"] == "never_ran"]
    assert {h["source_key"] for h in never} == set(on) - {r[0] for r in s.db.execute(
        "select source_key from discovery_runs").fetchall()}
    md = (var / "reports" / "nairobi-2026-12-03.md").read_text()
    assert "## Source health" in md and "| Source | Last success |" in md
    row = next(line for line in md.splitlines() if line.startswith("| luma:nairobi | 2026-12-03"))
    assert "(today)" in row and "| ok |" in row
    assert "source_health" not in rep                                   # the tick's own summary stays short


@pg
def test_source_mismatch_rises_and_clears_on_a_tick(sched):
    s, clock, _ = sched
    # The migrations seed real cities' rows (eventbrite:nairobi); this made-up city does not name them.
    s.db.execute("update sources set url_or_handle = 'seed:' || key where url_or_handle like 'discovery:%'")
    s.tick()
    open_keys = lambda: {r[0] for r in s.db.execute(
        "select key from discovery_alerts where resolved_at is null").fetchall()}      # noqa: E731
    assert "source_mismatch:nairobi" not in open_keys()
    # A database row the writer made for a source the config no longer names.
    s.db.execute("insert into sources (key, type, name, url_or_handle, licence_class) "
                 "values ('ghost:nairobi', 'site', 'Ghost', 'discovery:ghost:nairobi', 'public_page')")
    clock.t += timedelta(minutes=15)
    s.tick()
    assert "source_mismatch:nairobi" in open_keys()
    msg = s.db.execute("select message from discovery_alerts where key = 'source_mismatch:nairobi'").fetchone()[0]
    assert "ghost:nairobi" in msg
    # The writer's role may not delete a source; retiring its row is what the grant allows.
    s.db.execute("update sources set url_or_handle = 'retired:ghost' where key = 'ghost:nairobi'")
    clock.t += timedelta(minutes=15)
    s.tick()
    assert "source_mismatch:nairobi" not in open_keys()
