"""Source health (pex17s): per-source yield and last success for the night report, and the check that the
config's sources and the database's sources agree. Everything here is made up. The pure functions run offline;
the one query that needs the Postgres tables is marked and skipped without DISCOVERY_TEST_DATABASE_URL."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from discovery.monitor import (
    Alert,
    check_source_agreement,
    compare_source_ids,
    render_source_health,
    source_health,
    source_mismatch_alert,
    source_run_history,
)

from conftest import NOW, NAIROBI, PG_URL

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")

DAY = timedelta(days=1)


def run(key, days_ago, found=10, published=4, stopped=None, finished=True):
    """One nightly run that started `days_ago` days before NOW, at 01:00 the same day."""
    start = (NOW - days_ago * DAY).replace(hour=1, minute=0)
    return {"source_key": key, "fetched": found, "published": published, "stopped_reason": stopped,
            "started_at": start.astimezone(timezone.utc).isoformat(),
            "finished_at": (start + timedelta(minutes=20)).astimezone(timezone.utc).isoformat() if finished else None}


def by_key(rows):
    return {r.source_key: r for r in rows}


# ------------------------------------------------------------------ source_health (pure)


def test_a_source_with_no_runs_never_ran():
    row = by_key(source_health([], ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "never_ran"
    assert row.last_success_at is None and row.last_run_at is None
    assert row.runs == 0 and row.found == 0 and row.yield_per_run == 0.0


def test_last_success_skips_failed_and_unfinished_runs():
    runs = [run("feed:hall", 3, found=12), run("feed:hall", 2, found=0, stopped="failed: adapter failed"),
            run("feed:hall", 1, found=0, finished=False)]
    row = by_key(source_health(runs, ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "ok"
    assert row.last_success_at == datetime.fromisoformat(runs[0]["finished_at"])
    assert row.last_found == 12
    assert row.last_run_at == datetime.fromisoformat(runs[2]["started_at"])      # the unfinished one is the latest try
    assert row.days_since_success == 3


def test_only_failed_runs_never_succeeded():
    row = by_key(source_health([run("feed:hall", 1, stopped="failed: boom")], ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "never_succeeded"
    assert row.last_success_at is None
    assert row.runs == 0


def test_a_blocked_night_is_not_a_success():
    """HTTP 403, a robots refusal or an adapter failure every night: the run finishes but found nothing."""
    runs = [dict(run("feed:hall", d, found=0), errors=3) for d in (1, 2, 3)]
    row = by_key(source_health(runs, ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "never_succeeded"
    assert row.last_success_at is None and row.runs == 0
    assert row.last_run_at is not None


def test_errors_with_items_found_is_still_a_success_and_no_errors_with_none_found_is_too():
    runs = [dict(run("a", 1, found=5), errors=2), dict(run("b", 1, found=0), errors=0)]
    rows = by_key(source_health(runs, ["a", "b"], NOW))
    assert rows["a"].state == "ok" and rows["b"].state == "ok"


def test_a_blocked_night_does_not_hide_an_earlier_success():
    runs = [run("a", 3, found=9), dict(run("a", 1, found=0), errors=1)]
    row = by_key(source_health(runs, ["a"], NOW))["a"]
    assert row.state == "ok" and row.days_since_success == 3 and row.last_found == 9
    assert row.last_run_at == datetime.fromisoformat(runs[1]["started_at"])


def test_a_run_stopped_on_its_budget_still_counts_as_a_success():
    row = by_key(source_health([run("feed:hall", 1, found=7, stopped="fetch budget of 300 pages used")],
                               ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "ok" and row.last_found == 7


def test_yield_is_the_average_over_good_runs_in_the_window():
    runs = [run("feed:hall", 1, found=10, published=4), run("feed:hall", 2, found=20, published=6),
            run("feed:hall", 3, found=0, published=0), run("feed:hall", 4, found=99, stopped="failed: x"),
            run("feed:hall", 30, found=500)]                            # outside the 7 days
    row = by_key(source_health(runs, ["feed:hall"], NOW, days=7))["feed:hall"]
    assert (row.runs, row.found, row.published) == (3, 30, 10)
    assert row.yield_per_run == 10.0
    assert row.last_found == 10


def test_an_old_success_still_gives_last_success_but_no_window_yield():
    row = by_key(source_health([run("feed:hall", 30, found=500)], ["feed:hall"], NOW))["feed:hall"]
    assert row.state == "ok" and row.days_since_success == 30
    assert (row.runs, row.found) == (0, 0)


def test_one_row_per_named_source_in_order_and_other_sources_are_left_out():
    runs = [run("b", 1), run("a", 1), run("zzz", 1)]
    assert [r.source_key for r in source_health(runs, ["b", "a", "c"], NOW)] == ["b", "a", "c"]


def test_datetimes_may_arrive_as_datetimes_not_text():
    r = run("a", 1)
    r["started_at"], r["finished_at"] = datetime.fromisoformat(r["started_at"]), datetime.fromisoformat(r["finished_at"])
    assert by_key(source_health([r], ["a"], NOW))["a"].state == "ok"


def test_render_has_a_row_per_source_and_names_the_ones_that_never_worked():
    runs = [run("a", 1, found=10, published=4), run("b", 2, stopped="failed: x")]
    lines = render_source_health(source_health(runs, ["a", "b", "c"], NOW), NOW)
    text = "\n".join(lines)
    assert lines[0].startswith("| Source | Last success")
    assert "| a |" in text and "| b |" in text and "| c |" in text
    assert "never ran" in text and "never succeeded" in text
    a = next(line for line in lines if line.startswith("| a |"))
    assert "10" in a and "1 day" in a


def test_render_with_no_sources_says_so():
    assert render_source_health([], NOW) == ["No sources are switched on."]


# ------------------------------------------------------------------ config against the database


def test_compare_finds_each_kind_of_difference():
    assert compare_source_ids(["a", "b", "c"], ["a", "b", "d"], ["a"]) == {
        "missing_in_database": ["c"], "not_linked": ["b"], "not_in_config": ["d"]}


def test_compare_agreeing_lists_are_empty():
    assert compare_source_ids(["a", "b"], ["b", "a"], ["a", "b"]) == {
        "missing_in_database": [], "not_linked": [], "not_in_config": []}


class FakeDb:
    """Answers the three source queries from lists; checks the SQL names what it should."""

    def __init__(self, keys, linked):
        self.keys, self.linked, self.asked = keys, linked, []

    def execute(self, sql, params=()):
        self.asked.append((" ".join(sql.split()), tuple(params)))

        class Rows:
            def __init__(self, rows):
                self.rows = rows

            def fetchall(self):
                return self.rows

        low = " ".join(sql.lower().split())
        if "from discovery_sources" in low:
            return Rows([(k,) for k in self.linked])
        return Rows([(k,) for k in self.keys])


def test_alert_when_the_database_misses_a_config_source():
    alert = source_mismatch_alert(FakeDb(["a"], ["a"]), "nairobi", ["a", "b"])
    assert isinstance(alert, Alert)
    assert alert.key == "source_mismatch:nairobi" and alert.kind == "source_mismatch" and alert.severity == "warn"
    assert alert.detail["missing_in_database"] == ["b"]
    assert "b" in alert.message


def test_alert_names_database_rows_the_config_dropped():
    alert = source_mismatch_alert(FakeDb(["old"], []), "nairobi", [])
    assert alert is not None
    assert alert.detail == {"missing_in_database": [], "not_linked": [], "not_in_config": ["old"]}
    assert "old" in alert.message


def test_alert_names_a_row_that_is_not_linked():
    alert = source_mismatch_alert(FakeDb(["a", "b"], ["a"]), "nairobi", ["a", "b"])
    assert alert.detail["not_linked"] == ["b"]


def test_no_alert_when_they_agree():
    assert source_mismatch_alert(FakeDb(["a", "b"], ["a", "b"]), "nairobi", ["a", "b"]) is None


class StubBook:
    def __init__(self):
        self.raised, self.resolved = [], []

    def raise_(self, alert, now):
        self.raised.append(alert.key)

    def resolve(self, key_prefix, still_open, now):
        self.resolved.append((key_prefix, still_open))


def test_check_raises_while_they_differ_and_resolves_when_they_agree():
    book = StubBook()
    assert check_source_agreement(book, FakeDb(["a"], ["a"]), "nairobi", ["a", "b"], NOW) is not None
    assert book.raised == ["source_mismatch:nairobi"] and book.resolved == []
    assert check_source_agreement(book, FakeDb(["a", "b"], ["a", "b"]), "nairobi", ["a", "b"], NOW) is None
    assert book.resolved == [("source_mismatch:nairobi", set())]


def test_the_query_only_looks_at_discovery_made_rows():
    db = FakeDb(["a"], ["a"])
    source_mismatch_alert(db, "nairobi", ["a"])
    sql, params = db.asked[0]
    assert "from sources" in sql and "like ?" in sql and params == ("discovery:%",)


# ------------------------------------------------------------------ the query (needs the Postgres tables)


@pg
def test_source_run_history_and_source_health_on_postgres():
    """One source per case, real rows, real SQL. Everything is rolled back."""
    from discovery.db import connect_postgres

    city, other = "pex-test-city", "pex-test-other"
    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    ids: dict[str, str] = {}

    def source(key):
        if key not in ids:
            ids[key] = conn.execute(
                "insert into sources (key, type, name, url_or_handle, licence_class) values (?, 'site', ?, ?, 'public_page') "
                "returning id", (key, key, "pex-test:" + key)).fetchone()[0]
        return ids[key]

    def put(key, days_ago, found=10, published=4, errors=0, stopped=None, finished=True, trigger="nightly",
            dry=False, in_city=None):
        start = (NOW - days_ago * DAY).replace(hour=1, minute=0).astimezone(timezone.utc)
        end = start + timedelta(minutes=20)
        conn.execute(
            """insert into discovery_runs (source_id, source_key, city, trigger, dry_run, started_at, finished_at,
                                           fetched, published, errors, stopped_reason)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (source(key), key, in_city or city, trigger, dry, start.isoformat(), end.isoformat() if finished else None,
             found, published, errors, stopped))

    keys = ["pextest:window", "pextest:old", "pextest:failed", "pextest:blocked", "pextest:unfinished",
            "pextest:dry", "pextest:tick", "pextest:other", "pextest:none", "pextest:budget"]
    try:
        put("pextest:window", 1, found=10, published=4)
        put("pextest:window", 2, found=20, published=6)
        put("pextest:window", 3, found=0, published=0)                       # a quiet night is still a good run
        put("pextest:old", 30, found=500, published=50)                      # outside the window
        put("pextest:failed", 20, found=7)                                   # the last good run, outside the window
        put("pextest:failed", 1, found=0, stopped="failed: adapter blew up")
        for d in (1, 2, 3):
            put("pextest:blocked", d, found=0, errors=2)                     # finished, but got HTTP 403 every night
        put("pextest:unfinished", 1, finished=False)
        put("pextest:dry", 1, dry=True)
        put("pextest:tick", 1, trigger="tick")
        put("pextest:other", 1, in_city=other)
        put("pextest:budget", 1, found=7, stopped="fetch budget of 300 pages used")
        source("pextest:none")

        hist = source_run_history(conn, city, keys, NOW)
        rows = by_key(source_health(hist, keys, NOW))

        w = rows["pextest:window"]
        assert (w.state, w.runs, w.found, w.published) == ("ok", 3, 30, 10)
        assert w.last_found == 10 and w.days_since_success == 1
        assert w.yield_per_run == 10.0

        o = rows["pextest:old"]
        assert (o.state, o.runs, o.found, o.days_since_success) == ("ok", 0, 0, 30)
        assert o.last_found == 500 and o.last_success_at is not None

        f = rows["pextest:failed"]
        assert f.state == "ok" and f.last_found == 7 and f.days_since_success == 20
        assert f.runs == 0                                                   # the failed night is not in the yield
        assert f.last_run_at == (NOW - 1 * DAY).replace(hour=1, minute=0).astimezone(timezone.utc)

        b = rows["pextest:blocked"]
        assert b.state == "never_succeeded" and b.last_success_at is None and b.runs == 0
        assert b.last_run_at is not None

        u = rows["pextest:unfinished"]
        assert u.state == "never_succeeded" and u.last_success_at is None and u.last_run_at is not None

        for k in ("pextest:dry", "pextest:tick", "pextest:other", "pextest:none"):
            assert rows[k].state == "never_ran" and rows[k].last_run_at is None, k

        g = rows["pextest:budget"]
        assert g.state == "ok" and g.last_found == 7 and g.runs == 1

        # Only the sources asked for come back.
        only = source_run_history(conn, city, ["pextest:window"], NOW)
        assert {r["source_key"] for r in only} == {"pextest:window"}
        # A city with no runs gives nothing.
        assert source_run_history(conn, "no-such-city", keys, NOW) == []
    finally:
        conn.raw.rollback()
        conn.close()


def test_source_run_history_asks_for_the_columns_the_report_needs():
    db = FakeDb([], [])
    source_run_history(db, "nairobi", ["a"], NOW.astimezone(NAIROBI))
    sql = " ".join(s for s, _ in db.asked).lower()
    for word in ("source_key", "fetched", "published", "stopped_reason", "started_at", "finished_at", "dry_run",
                 "trigger = 'nightly'", "city = ?"):
        assert word in sql, word


@pg
def test_the_migrations_leave_the_rows_the_ops_check_reads():
    """ops/tools/opscheck.py reads the seeds from the migration files. Here the database those files built is read
    instead, so a change the reader cannot see (a function call, a write through a view) still fails."""
    import sys

    import psycopg

    repo = Path(__file__).resolve().parents[3]
    sys.path.insert(0, str(repo / "ops/tools"))
    import opscheck

    read = {key: (r["type"], r["licence_class"], int(r["risk_tier"]), r.get("paused", "false") == "true")
            for key, r in opscheck.parse_db_sources(repo / "supabase/migrations").items()}
    with psycopg.connect(PG_URL) as conn:
        left = {r[0]: tuple(r[1:]) for r in conn.execute(
            "select key, type, licence_class, risk_tier, paused from public.sources").fetchall()}
    assert left == read
