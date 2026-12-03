"""B46 step 3: the hourly buzz job (tonightly_warehouse.buzz_hourly, wh_export.refresh_buzz_hourly).

The unit tests use a stand-in connection. The integration test runs the real job against tonightly_b32 as
the warehouse role, with made-up rows it rolls back.
"""

from __future__ import annotations

import fcntl
import json
import os
from datetime import UTC, datetime, timedelta, timezone

import psycopg
import pytest

from tonightly_warehouse import __main__ as cli
from tonightly_warehouse import buzz_hourly
from tonightly_warehouse.db import Config
from tonightly_warehouse.lake import Lake

T = datetime(2027, 2, 5, 16, 42, 13, 5, tzinfo=UTC)


class FakeConn:
    """Answers like wh_export.refresh_buzz_hourly: the same hour gives the same counts, and runs goes up."""

    def __init__(self, log: list):
        self.log = log

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, args):
        self.log.append((sql, args))
        hour = args[0]
        runs = sum(1 for s, a in self.log if s != "commit" and a[0] == hour)
        self._row = ({"hour": hour.isoformat(), "items": 3, "labels": 2, "held": 0, "runs": runs},)
        return self

    def fetchone(self):
        return self._row

    def commit(self):
        self.log.append(("commit", None))


@pytest.fixture
def fake(monkeypatch):
    log: list = []
    monkeypatch.setattr(buzz_hourly, "pg", lambda cfg: FakeConn(log))
    return log


def cfg(now: datetime = T) -> Config:
    return Config("postgresql://unused/tonightly_b32", "tonightly_warehouse", now)


def test_hour_of_pins_to_the_start_of_the_hour_in_utc():
    assert buzz_hourly.hour_of(T) == datetime(2027, 2, 5, 16, tzinfo=UTC)
    nairobi = timezone(timedelta(hours=3))
    assert buzz_hourly.hour_of(datetime(2027, 2, 5, 19, 59, tzinfo=nairobi)) == datetime(2027, 2, 5, 16, tzinfo=UTC)
    with pytest.raises(ValueError, match="time zone"):
        buzz_hourly.hour_of(datetime(2027, 2, 5, 19, 0))


def test_refresh_asks_the_database_for_the_hour_and_commits(fake):
    r = buzz_hourly.refresh(cfg())
    assert fake[0] == ("select wh_export.refresh_buzz_hourly(%s)", (datetime(2027, 2, 5, 16, tzinfo=UTC),))
    assert fake[1] == ("commit", None)
    assert r["labels"] == 2


def test_running_the_same_hour_twice_sends_the_same_hour(fake):
    a = buzz_hourly.refresh(cfg(T))
    b = buzz_hourly.refresh(cfg(T + timedelta(minutes=10)))
    assert {k: v for k, v in a.items() if k != "runs"} == {k: v for k, v in b.items() if k != "runs"}
    assert [x[1] for x in fake if x[0] != "commit"] == [(datetime(2027, 2, 5, 16, tzinfo=UTC),)] * 2


def test_the_command_prints_the_report_and_exits_zero(fake, tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("WAREHOUSE_DATABASE_URL", "postgresql://unused/tonightly_b32")
    monkeypatch.setenv("WAREHOUSE_LAKE", str(tmp_path))
    assert cli.main(["buzz-hourly", "--hour", "2027-02-05T16:30:00Z"]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["ok"] is True and out["hour"].startswith("2027-02-05T16:00:00")


def test_a_second_run_on_the_same_host_waits_its_turn(fake, tmp_path):
    lake = Lake(tmp_path)
    with open(lake.path("state", "buzz.lock"), "w") as held:
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        code, r = buzz_hourly.run(cfg(), lake)
    assert (code, r["ok"]) == (3, False)
    assert fake == []


def test_a_database_error_is_reported_not_raised(monkeypatch, tmp_path):
    def boom(cfg):
        raise psycopg.OperationalError("no database here")
    monkeypatch.setattr(buzz_hourly, "pg", boom)
    code, r = buzz_hourly.run(cfg(), Lake(tmp_path))
    assert code == 1 and "no database here" in r["error"]


# ---------- against the database ----------

def _buzz_db() -> str | None:
    url = os.environ.get("WAREHOUSE_DATABASE_URL")
    if not url or "tonightly_b32" not in url:
        return None
    try:
        with psycopg.connect(url, connect_timeout=3) as c:
            ok = c.execute("select to_regprocedure('wh_export.refresh_buzz_hourly(timestamptz)') is not null").fetchone()[0]
            return url if ok else None
    except psycopg.Error:
        return None


@pytest.mark.integration
def test_the_job_rebuilds_buzz_from_observations_and_repeats_safely():
    url = _buzz_db()
    if not url:
        pytest.skip("tonightly_b32 with the B46 migrations is not available")
    pid = lambda n: f"00000000-0000-4000-8000-{n:0>12}"  # noqa: E731
    src, place, event = pid("b46c01"), pid("b46c71"), pid("b46c81")
    with psycopg.connect(url) as conn:  # one transaction, rolled back at the end
        hour = conn.execute("select date_trunc('hour', now()) - interval '1 hour'").fetchone()[0]
        conn.execute("""insert into public.sources (id, key, type, name, url_or_handle, licence_class)
                        values (%s, 'b46c_tix', 'site', 'Tickets (test)', 'b46c-tix', 'public_page')""", (src,))
        conn.execute("""insert into public.places (id, name, category, location, listing_status, source_ids)
                        values (%s, 'Test Hourly Job', 'drinks',
                                extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography, 'live', '{}')""", (place,))
        conn.execute("""insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status)
                        values (%s, %s, 'Test Hourly Job Night', 'nightlife', now() + interval '2 days',
                                now() + interval '54 hours', 'scheduled', 'live')""", (event, place))
        conn.execute("select ranking.record_buzz(%s::jsonb)", (json.dumps([{
            "kind": "event", "item_id": event, "source_id": src, "family": "ticketing", "channel": "ticket_signal",
            "voice_key": "few_left", "ticket_signal": "few_left", "observed_at": (hour - timedelta(hours=2)).isoformat()}]),))
        conn.execute("set local role tonightly_warehouse")

        first = conn.execute("select wh_export.refresh_buzz_hourly(%s)", (hour + timedelta(minutes=20),)).fetchone()[0]
        conn.execute("reset role")
        label = conn.execute("select label from ranking.buzz where kind = 'event' and id = %s", (event,)).fetchone()
        snap = conn.execute("select jsonb_agg(to_jsonb(b) - 'computed_at' order by kind, id) from ranking.buzz b").fetchone()[0]
        conn.execute("set local role tonightly_warehouse")
        second = conn.execute("select wh_export.refresh_buzz_hourly(%s)", (hour,)).fetchone()[0]
        late = conn.execute("select wh_export.refresh_buzz_hourly(%s)", (hour - timedelta(hours=1),)).fetchone()[0]
        conn.execute("reset role")
        snap2 = conn.execute("select jsonb_agg(to_jsonb(b) - 'computed_at' order by kind, id) from ranking.buzz b").fetchone()[0]
        conn.rollback()

    assert label == ("selling_fast",)
    assert first["runs"] == 1 and second["runs"] == 2
    assert {k: first[k] for k in ("hour", "items", "labels", "held")} == {k: second[k] for k in ("hour", "items", "labels", "held")}
    assert snap2 == snap
    assert late["skipped"] == "a newer hour has already run"
