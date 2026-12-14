"""The Instagram trends job (P2, decision 46): session, pace, kill switches, halts, counts, takedown, purge.

The real Instaloader classes run here against a fake Instagram (trends_fakes.FakeInstagram, made-up people
and venues); nothing reaches the network. Library-level proofs (no retry, no sleep) are in
test_trends_library.py.
"""

from __future__ import annotations

import json
import os
import pickle
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from discovery import cli
from discovery.optout import OptOutList
from discovery.store import Store
from discovery.trends.client import AccountFacts, PostFact, ScriptedClient
from discovery.trends.config import CONFIG_DIR, HARD_MAX_REQUESTS_PER_DAY, MIN_WAIT_FLOOR_SECONDS, load_trends
from discovery.trends.guard import FakeAnswer
from discovery.trends.job import plan_targets, takedown
from discovery.trends.state import StateDir
from discovery.trends.store import COUNT_TABLES, TrendStore, row_counts
from trends_fakes import (
    PLACE_A, SECRET_STRINGS, USER, USER_ENV, VENUES, BrokenNotifier, FakeClock, FakeInstagram, business_account,
    config_text, library_factory, make_job, write_session,
)

SRC = "ig:trends"


def fake_ig() -> FakeInstagram:
    return FakeInstagram(accounts={"examplelounge.biz": business_account("examplelounge.biz", "5550001"),
                                   "personal.person.acct": business_account("personal.person.acct", "5550002", business=False)})


def scripted(script):
    holder = {}

    def factory(guard, user, cookies):
        holder["client"] = ScriptedClient(guard, script)
        return holder["client"]

    return factory, holder


def local(s: str) -> datetime:
    return datetime.fromisoformat(s).replace(tzinfo=timezone(timedelta(hours=3))).astimezone(timezone.utc)


def requests_today(job) -> int:
    return job.state.pace(job.clock().astimezone(job.cfg.tz).date())["requests"]


# ---------------------------------------------------------------- the session file


def _cli_run(tmp_path, monkeypatch, capsys, home: Path, env: dict):
    cfg_dir = tmp_path / "cfg"
    cfg_dir.mkdir(exist_ok=True)
    (cfg_dir / "nairobi.toml").write_text(config_text())
    monkeypatch.setenv("HOME", str(home))
    monkeypatch.delenv(USER_ENV, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    sent = []
    import requests

    monkeypatch.setattr(requests.Session, "send", lambda *a, **k: sent.append(a) or (_ for _ in ()).throw(AssertionError("request")))
    code = cli.main(["trends", "run", "--config-dir", str(cfg_dir), "--state-dir", str(tmp_path / "state"),
                     "--db", str(tmp_path / "d.db"), "--optout", str(tmp_path / "optout.json")])
    out = capsys.readouterr()
    return code, out.out + out.err, sent


@pytest.mark.parametrize("case", ["no_file", "unreadable", "empty", "not_a_session", "logged_out"])
def test_missing_session_file(tmp_path, monkeypatch, capsys, case):
    home = tmp_path / "home"
    folder = home / ".config" / "instaloader"
    folder.mkdir(parents=True)
    path = folder / f"session-{USER}"
    if case == "unreadable":
        write_session(home)
        path.chmod(0)
        if os.access(path, os.R_OK):   # running as root: make it a folder instead, which cannot be read as a file
            path.chmod(0o600)
            path.unlink()
            path.mkdir()
    elif case == "empty":
        path.write_bytes(b"")
    elif case == "not_a_session":
        path.write_bytes(pickle.dumps(datetime(2026, 1, 1)))   # a pickled object, never loaded
    elif case == "logged_out":
        write_session(home, data={"sessionid": "", "csrftoken": ""})
    code, text, sent = _cli_run(tmp_path, monkeypatch, capsys, home, {USER_ENV: USER})
    assert code == 2
    assert "Traceback" not in text
    assert "instaloader --login" in text and "Nilay" in text
    assert str(folder) in text
    assert sent == []
    assert not (tmp_path / "state" / "pace.json").exists()


def test_session_file_must_be_private(tmp_path, monkeypatch, capsys):
    home = tmp_path / "home"
    path = write_session(home)
    path.chmod(0o644)
    code, text, sent = _cli_run(tmp_path, monkeypatch, capsys, home, {USER_ENV: USER})
    assert code == 2 and "mode 600" in text and "Traceback" not in text
    assert not (tmp_path / "state" / "pace.json").exists()


class _PgDb:
    is_pg = True

    def __init__(self):
        self.sql: list[tuple[str, tuple]] = []

    def execute(self, sql, params=()):
        self.sql.append((sql, params))
        return self

    def commit(self):
        pass


def test_pause_source_sets_the_shared_switch():
    from discovery.trends.store import TrendStore

    ts = TrendStore.__new__(TrendStore)
    ts.db, ts.source_id = _PgDb(), SRC
    assert ts.pause_source() is True
    sql, params = ts.db.sql[0]
    assert "update sources set paused = true" in sql and params == (SRC,)
    assert "paused = false" not in sql


def test_challenge_pauses_the_source(tmp_path, monkeypatch):
    job = make_job(tmp_path, client_factory=library_factory(_challenge_fake()))
    called = []
    monkeypatch.setattr(job.trends, "pause_source", lambda: called.append(1))
    assert job.run().code == 3
    assert called == [1]


def _challenge_fake():
    fake = fake_ig()
    fake.override = [CHALLENGES["challenge"]]
    return fake


def test_missing_session_no_user_name(tmp_path, monkeypatch, capsys):
    home = tmp_path / "home"
    write_session(home)
    code, text, sent = _cli_run(tmp_path, monkeypatch, capsys, home, {})
    assert code == 2 and "Traceback" not in text
    assert USER_ENV in text and "instaloader --login" in text and "session-<user>" in text
    assert sent == []


# ---------------------------------------------------------------- challenges and halts


CHALLENGES = {
    "challenge": FakeAnswer(400, {"message": "challenge_required", "status": "fail"}),
    "checkpoint": FakeAnswer(400, {"message": "checkpoint_required", "checkpoint_url": "https://www.instagram.com/challenge/x/",
                                   "status": "fail"}),
    "please_wait": FakeAnswer(400, {"message": "Please wait a few minutes before you try again.", "status": "fail"}),
    "feedback_required": FakeAnswer(400, {"message": "feedback_required", "status": "fail"}),
    "http_400": FakeAnswer(400, {"status": "fail"}),
    "http_401": FakeAnswer(401, {"status": "fail"}),
    "http_403": FakeAnswer(403, "<html>Forbidden</html>", {"Content-Type": "text/html"}),
    "http_429": FakeAnswer(429, {"status": "fail"}),
    "login_redirect": FakeAnswer(302, b"", {"Location": "https://www.instagram.com/accounts/login/?next=/x/"}),
    "login_required": FakeAnswer(200, {"message": "login_required", "status": "fail"}),
    "require_login": FakeAnswer(200, {"require_login": True, "status": "ok"}),
    "challenge_ok_status": FakeAnswer(200, {"status": "ok", "challenge": {"url": "/challenge/"}}),
    "server_error": FakeAnswer(500, b"oops", {"Content-Type": "text/plain"}),
    "unknown_text": FakeAnswer(200, b"\x00\x01binary?", {"Content-Type": "application/octet-stream"}),
    "unreadable_json": FakeAnswer(200, b"{not json", {"Content-Type": "application/json"}),
    "unexpected_shape": FakeAnswer(200, {"status": "ok", "nothing": "we know"}),
}


@pytest.mark.parametrize("case", sorted(CHALLENGES))
def test_challenge_stops_no_retry(tmp_path, case):
    fake = fake_ig()
    fake.override = [CHALLENGES[case]]
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("testnightlife", "testbrunch", "testparty")),
                   client_factory=library_factory(fake))
    res = job.run()
    assert res.code == 3
    assert len(fake.seen) == 1, f"exactly one request, then none: {fake.seen}"
    assert res.requests == 1 and requests_today(job) == 1
    halt = job.state.halted()
    assert halt is not None and halt["source"] == SRC
    assert len(job.notifier.sent) == 1 and job.notifier.sent[0].severity == "critical"
    alert = json.loads(job.state.alert_path.read_text())
    assert alert["severity"] == "critical" and "resume" in alert["message"]
    # Every later run refuses before any request.
    again = job.run()
    assert again.code == 3 and len(fake.seen) == 1 and len(job.notifier.sent) == 1


def test_halt_persists(tmp_path):
    fake = fake_ig()
    fake.override = [CHALLENGES["http_429"]]
    job = make_job(tmp_path, client_factory=library_factory(fake))
    assert job.run().code == 3
    clock = job.clock
    # No timer clears it: a week later, still halted, still no request.
    clock.now += timedelta(days=7)
    job2 = make_job(tmp_path, client_factory=library_factory(fake), clock=clock)
    assert job2.run().code == 3 and len(fake.seen) == 1
    # Only the resume command clears it.
    code = cli.main(["trends", "resume", "--reviewer", "ops-1", "--config-dir", str(tmp_path / "cfg"),
                     "--state-dir", str(tmp_path / "state"), "--db", str(tmp_path / "d.db")])
    assert code == 0 and job2.state.halted() is None
    log = (tmp_path / "state" / "halts.log").read_text()
    assert "ops-1" in log
    res = make_job(tmp_path, client_factory=library_factory(fake), clock=clock).run()
    assert res.code == 0 and len(fake.seen) > 1


def test_alert_failure_keeps_halt(tmp_path, monkeypatch):
    fake = fake_ig()
    fake.override = [CHALLENGES["challenge"]]
    calls = []

    def broken_cmd(args, **kw):
        calls.append((args, kw))
        raise OSError("no such command")

    job = make_job(tmp_path, client_factory=library_factory(fake), notifier=BrokenNotifier(), run_cmd=broken_cmd,
                   env={USER_ENV: USER, "PLANSY_TRENDS_ALERT_CMD": "/opt/notify-mac --channel plansy"})
    # The alert file cannot be written either.
    monkeypatch.setattr(StateDir, "write_alert", lambda self, rec: (_ for _ in ()).throw(OSError("disk full")))
    res = job.run()
    assert res.code == 3
    assert job.state.halted() is not None
    assert len(calls) == 1
    args, kw = calls[0]
    assert args[:3] == ["/opt/notify-mac", "--channel", "plansy"] and kw["shell"] is False
    assert "halted" in args[-1] and USER not in args[-1] and "instagram.com" not in args[-1]
    assert make_job(tmp_path, client_factory=library_factory(fake)).run().code == 3
    assert len(fake.seen) == 1


# ---------------------------------------------------------------- pace


def test_daily_cap(tmp_path):
    pace = "max_requests_per_day = 7\nmax_requests_per_run = 4"
    fake = fake_ig()
    clock = FakeClock()
    cfg = config_text(hashtags=("t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"), pace=pace)
    job = make_job(tmp_path, cfg_text=cfg, client_factory=library_factory(fake), clock=clock)
    r1 = job.run()
    assert r1.requests == 4 and "run budget" in r1.message
    # A restart: a new job, a new process, the same state folder. The count carries on.
    job2 = make_job(tmp_path, client_factory=library_factory(fake), clock=clock)
    r2 = job2.run()
    assert r2.requests == 3 and "daily cap" in r2.message
    r3 = make_job(tmp_path, client_factory=library_factory(fake), clock=clock).run()
    assert r3.requests == 0 and "daily cap" in r3.message
    assert len(fake.seen) == 7 == requests_today(job2)
    # The next Nairobi day starts again at zero.
    clock.now += timedelta(days=1)
    r4 = make_job(tmp_path, client_factory=library_factory(fake), clock=clock).run()
    assert r4.requests == 4


def test_daily_cap_counts_every_library_request(tmp_path):
    """One account read is several HTTP requests inside the library (page, start page, two queries): each counts."""
    fake = fake_ig()
    venues = VENUES.replace('location_id = "100000000000001"\n', "").split("[[venues]]\nid = \"venue-b\"")[0]
    job = make_job(tmp_path, cfg_text=config_text(hashtags=(), venues=venues), client_factory=library_factory(fake))
    res = job.run()
    assert fake.seen == ["GET www.instagram.com/examplelounge.biz/", "GET www.instagram.com/",
                         "POST www.instagram.com/api/graphql", "POST www.instagram.com/api/graphql"]
    assert res.requests == 4 == requests_today(job)


def test_config_cannot_raise_cap_or_shorten_waits(tmp_path):
    job = make_job(tmp_path, cfg_text=config_text(pace="max_requests_per_day = 99999\nmin_wait_seconds = 1\nmax_wait_seconds = 2"))
    assert job.cfg.pace.max_requests_per_day == HARD_MAX_REQUESTS_PER_DAY == 500
    assert job.cfg.pace.min_wait_seconds == MIN_WAIT_FLOOR_SECONDS == 30
    assert job.cfg.pace.max_wait_seconds >= 30
    assert any("hard ceiling" in n for n in job.cfg.notes) and any("floor" in n for n in job.cfg.notes)


def test_waits_bounded(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=tuple(f"t{i}" for i in range(12)),
                                                   pace="min_wait_seconds = 5\nmax_wait_seconds = 90"),
                   client_factory=library_factory(fake), clock=clock)
    job.run()
    assert len(clock.sleeps) == 12 == len(fake.seen)
    assert all(30 <= s <= 90 for s in clock.sleeps)
    assert len({round(s, 3) for s in clock.sleeps}) > 6   # random, not one fixed wait
    # A run soon after the last one still waits out the gap since the last request.
    gap_job = make_job(tmp_path, client_factory=library_factory(fake), clock=clock)
    clock.sleeps.clear()
    gap_job.run()
    assert clock.sleeps and all(s <= 90 for s in clock.sleeps)


def test_single_run_lock(tmp_path):
    fake = fake_ig()
    job = make_job(tmp_path, client_factory=library_factory(fake))
    with job.state.run_lock() as got:
        assert got
        res = make_job(tmp_path, client_factory=library_factory(fake)).run()
    assert res.code == 0 and "Another trends run" in res.message
    assert fake.seen == []


# ---------------------------------------------------------------- kill switches


def test_kill_switch_file(tmp_path):
    fake = fake_ig()
    job = make_job(tmp_path, client_factory=library_factory(fake))
    job.state.set_kill(True, job.clock())
    res = job.run()
    assert "kill file" in res.message and fake.seen == []
    job.state.set_kill(False, job.clock())
    assert make_job(tmp_path, client_factory=library_factory(fake)).run().requests > 0


def test_kill_switch_disabled_config(tmp_path):
    fake = fake_ig()
    res = make_job(tmp_path, cfg_text=config_text(enabled=False), client_factory=library_factory(fake)).run()
    assert "enabled = false" in res.message and fake.seen == []


@pytest.mark.parametrize("why", ["paused", "opted out"])
def test_kill_switch_source_stopped_by_staff(tmp_path, monkeypatch, why):
    # On Postgres these come from public.sources (staff's switches); see test_trends_postgres_source_switches.
    monkeypatch.setattr(TrendStore, "stopped", lambda self: why)
    fake = fake_ig()
    res = make_job(tmp_path, client_factory=library_factory(fake)).run()
    assert why in res.message and fake.seen == []


def test_kill_switch_purged(tmp_path):
    fake = fake_ig()
    job = make_job(tmp_path, client_factory=library_factory(fake))
    job.run()
    n = len(fake.seen)
    job.store.purge_source(SRC, job.clock(), "kill switch drill")
    res = make_job(tmp_path, client_factory=library_factory(fake), store=job.store).run()
    assert "purged" in res.message and len(fake.seen) == n


def test_kill_switch_mid_run(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("t1", "t2", "t3")), client_factory=library_factory(fake),
                   clock=clock)
    clock.on_sleep = lambda n: job.state.set_kill(True, clock()) if n == 2 else None
    res = job.run()
    assert len(fake.seen) == 1 and res.requests == 1
    assert "kill file" in res.message


def test_kill_switch_config_switched_off_mid_run(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("t1", "t2", "t3")), client_factory=library_factory(fake),
                   clock=clock)
    clock.on_sleep = lambda n: (tmp_path / "cfg" / "nairobi.toml").write_text(config_text(enabled=False)) if n == 3 else None
    res = job.run()
    assert len(fake.seen) == 2 and "enabled = false" in res.message


def test_shipped_config_is_off():
    cfg = load_trends("nairobi")
    assert cfg.enabled is False
    assert cfg.venues == []
    assert cfg.hashtags and all(t.isascii() and " " not in t for t in cfg.hashtags)
    text = (CONFIG_DIR / "trends" / "nairobi.toml").read_text()
    assert "[[sources]]" not in text
    assert cfg.pace.max_requests_per_day == 300 and cfg.pace.min_wait_seconds == 30 and cfg.pace.max_wait_seconds == 180
    assert cfg.notes == []


def test_dry_run_makes_no_request(tmp_path, monkeypatch, capsys):
    import requests

    monkeypatch.setattr(requests.Session, "send", lambda *a, **k: (_ for _ in ()).throw(AssertionError("request")))
    code = cli.main(["trends", "run", "--dry-run", "--state-dir", str(tmp_path / "state")])
    out = capsys.readouterr().out
    assert code == 0 and "would read hashtag" in out and "enabled = false" in out
    assert not (tmp_path / "state").exists()


# ---------------------------------------------------------------- what is stored


def _everything(job, tmp_path: Path, extra: str = "") -> str:
    parts = [extra]
    db = job.store.db
    for (name,) in db.execute("select name from sqlite_master where type = 'table'").fetchall():
        for r in db.execute(f"select * from {name}").fetchall():
            parts.append(" ".join(str(x) for x in r))
    for p in tmp_path.rglob("*"):
        # The session file is Nilay's, and the config is our input (the venue's own business handle is a venue fact).
        if p.is_file() and "instaloader" not in p.parts and "cfg" not in p.parts:
            parts.append(p.read_bytes().decode("utf-8", "replace"))
    parts.append(json.dumps(job.trends.buzz_sent))
    parts.append(" ".join(f"{a.key} {a.message} {a.detail}" for a in job.notifier.sent))
    return "\n".join(parts)


def test_no_personal_data_anywhere(tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    fake = fake_ig()
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=library_factory(fake))
    res = job.run()
    assert res.code == 0 and res.read
    # Then a challenge whose body names people and carries links: none of it reaches the alert.
    fake.override = [FakeAnswer(400, {"message": "checkpoint_required", "status": "fail",
                                      "checkpoint_url": "https://www.instagram.com/challenge/jane.poster.ke/991100220033/"})]
    job2 = make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=job.store)
    job2.state.pace_path.unlink()            # a new day's allowance, so the run reaches Instagram again
    job2.store.db.execute("delete from discovery_trend_targets")
    assert job2.run().code == 3
    out = capsys.readouterr()
    blob = _everything(job2, tmp_path, out.out + out.err) + _everything(job, tmp_path)
    for s in SECRET_STRINGS:
        assert s not in blob, f"{s!r} was stored, logged or written"
    assert "examplelounge" not in json.dumps(row_counts(job.store.db, SRC))
    # Nothing was downloaded: the only files are the ones the job owns.
    written = sorted(str(p.relative_to(tmp_path)) for p in tmp_path.rglob("*") if p.is_file())
    assert all(w.startswith(("state/", "cfg/", "home/")) for w in written), written
    from discovery.pii import scan

    assert scan(job.store.db).clean


def test_counts_by_day(tmp_path):
    a = local("2026-12-08 23:50")
    b = local("2026-12-09 00:10")
    script = {
        ("hashtag", "testnightlife"): [[PostFact(a, "p1"), PostFact(b, "p2"), PostFact(b, "p3")]],
        ("hashtag", "testbrunch"): [[PostFact(b, "p1")]],
        ("location", "100000000000001"): [[PostFact(a, "p1"), PostFact(a, "p1"), PostFact(b, "p2")]],
        ("location", "100000000000002"): [[PostFact(b, "p4"), PostFact(b, "p5")]],
        ("account", "examplelounge.biz"): [AccountFacts("business", [PostFact(a), PostFact(b)])],
        ("account", "personal.person.acct"): [AccountFacts("personal")],
    }
    factory, _ = scripted(script)
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=factory)
    assert job.run().code == 0
    db = job.store.db
    tags = {(r[0], r[1]): r[2] for r in db.execute("select tag, day, posts from discovery_trend_tag_days").fetchall()}
    assert tags == {("testnightlife", "2026-12-08"): 1, ("testnightlife", "2026-12-09"): 2, ("testbrunch", "2026-12-09"): 1}
    venues = {(r[0], r[1]): (r[2], r[3]) for r in db.execute(
        "select venue_id, day, posts, posters from discovery_trend_venue_days").fetchall()}
    assert venues == {("venue-a", "2026-12-08"): (2, 1), ("venue-a", "2026-12-09"): (1, 1), ("venue-b", "2026-12-09"): (2, 2)}
    areas = {r[0]: (r[1], r[2]) for r in db.execute("select day, posts, venues from discovery_trend_area_days").fetchall()}
    assert areas == {"2026-12-08": (2, 1), "2026-12-09": (3, 2)}
    own = [r[0] for r in db.execute("select day from discovery_trend_own_posts order by posted_at").fetchall()]
    assert own == ["2026-12-08", "2026-12-09"]
    # Trending rows: place, instagram, voice '*', no link; location posts as 'hashtag', own posts as 'own_post'.
    rows = [r for batch in job.trends.buzz_sent for r in batch]
    assert rows and all(r["family"] == "instagram" and r["voice_key"] == "*" and r["url"] is None and r["kind"] == "place"
                        for r in rows)
    loc = [r for r in rows if r["channel"] == "hashtag" and r["item_id"] == PLACE_A]
    assert {(r["day"], r["mentions"], r["voices"], r["is_self"]) for r in loc} == {("2026-12-08", 2, 1, False),
                                                                                   ("2026-12-09", 1, 1, False)}
    own_rows = [r for r in rows if r["channel"] == "own_post"]
    assert own_rows and all(r["is_self"] and r["item_id"] == PLACE_A for r in own_rows)


def test_reread_is_idempotent(tmp_path):
    a, b = local("2026-12-08 23:50"), local("2026-12-09 00:10")
    full = {("hashtag", "testnightlife"): [[PostFact(a, "p1"), PostFact(b, "p2"), PostFact(b, "p3")]],
            ("hashtag", "testbrunch"): [[]],
            ("location", "100000000000001"): [[PostFact(b, "p1"), PostFact(b, "p2")]],
            ("location", "100000000000002"): [[]],
            ("account", "examplelounge.biz"): [AccountFacts("business", [PostFact(a), PostFact(b)])],
            ("account", "personal.person.acct"): [AccountFacts("personal")]}
    factory, _ = scripted(full)
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=factory, clock=clock)
    job.run()
    before = {t: sorted(tuple(r)[:7] for r in job.store.db.execute(f"select * from {t}").fetchall()) for t in COUNT_TABLES}
    # The same posts again, and then a shorter read (older posts fell off the page): nothing doubles, nothing shrinks.
    for script in (full, {**full, ("hashtag", "testnightlife"): [[PostFact(b, "p2")]],
                          ("location", "100000000000001"): [[PostFact(b, "p1")]]}):
        job.state.pace_path.unlink()
        factory, _ = scripted(script)
        make_job(tmp_path, client_factory=factory, clock=clock, store=job.store).run()
    after = {t: sorted(tuple(r)[:7] for r in job.store.db.execute(f"select * from {t}").fetchall()) for t in COUNT_TABLES}
    strip = lambda d: {t: [tuple(x for x in r if not str(x).startswith("trends-")) for r in rows] for t, rows in d.items()}  # noqa: E731
    assert strip(after) == strip(before)


def test_personal_account_skipped(tmp_path):
    fake = fake_ig()
    venues = VENUES.split("[[venues]]\nid = \"venue-b\"")[1]
    venues = "[[venues]]\nid = \"venue-b\"" + venues.replace('location_id = "100000000000002"\n', "")
    job = make_job(tmp_path, cfg_text=config_text(hashtags=(), venues=venues), client_factory=library_factory(fake))
    res = job.run()
    assert res.skipped == ["account:venue-b (not a business or creator account)"]
    assert row_counts(job.store.db, SRC)["discovery_trend_own_posts"] == 0
    # It was not asked for its posts: the page and the profile query, no timeline query.
    assert len([s for s in fake.seen if "graphql" in s]) == 1
    outcome = job.store.db.execute("select last_outcome from discovery_trend_targets where kind = 'account'").fetchone()[0]
    assert outcome == "skipped: not a business or creator account"


def test_provenance(tmp_path):
    fake = fake_ig()
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=library_factory(fake))
    job.run()
    db = job.store.db
    for t in COUNT_TABLES:
        rows = db.execute(f"select source_id, read_target, run_id, licence, tool, fetched_at from {t}").fetchall()
        assert rows, t
        for r in rows:
            assert r[0] == SRC and r[1] and r[2].startswith("trends-") and r[3] == "instagram_own_session_d46"
            assert r[4].startswith("instaloader 4.") and datetime.fromisoformat(r[5])
    reads = {r[0] for r in db.execute("select read_target from discovery_trend_tag_days").fetchall()}
    assert reads == {"#testnightlife", "#testbrunch"}
    assert db.execute("select adapter, licence from discovery_sources where id = ?", (SRC,)).fetchone()[:] == \
        ("ig_trends", "instagram_own_session_d46")


# ---------------------------------------------------------------- takedown and purge


def _filled(tmp_path):
    fake = fake_ig()
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=library_factory(fake))
    assert job.run().code == 0
    return job, fake


def test_takedown_hashtag(tmp_path):
    job, fake = _filled(tmp_path)
    res = takedown(job.cfg, job.store, job.optout, job.clock(), reason="creator asked", requested_by="creator",
                   hashtag="#TestBrunch")
    assert res.rows_deleted == 2
    assert job.store.db.execute("select count(*) from discovery_trend_tag_days where tag = 'testbrunch'").fetchone()[0] == 0
    assert "instagram.com/explore/tags/testbrunch" in json.loads((tmp_path / "optout.json").read_text())["urls"]
    log = job.store.db.execute("select target_kind, target from discovery_takedowns").fetchall()
    assert [tuple(r) for r in log] == [("url", "https://www.instagram.com/explore/tags/testbrunch/")]
    job.state.pace_path.unlink()
    n = len(fake.seen)
    again = make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=job.store,
                     optout=OptOutList.load(tmp_path / "optout.json"))
    again.run()
    assert not any("testbrunch" in s for s in fake.seen[n:]) and len(fake.seen) > n


def test_takedown_handle(tmp_path):
    job, fake = _filled(tmp_path)
    takedown(job.cfg, job.store, job.optout, job.clock(), reason="venue asked", requested_by="venue",
             handle="@ExampleLounge.biz")
    assert row_counts(job.store.db, SRC)["discovery_trend_own_posts"] == 0
    assert row_counts(job.store.db, SRC)["discovery_trend_venue_days"] > 0   # the location counts are not the handle's
    job.state.pace_path.unlink()
    n = len(fake.seen)
    make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=job.store,
             optout=OptOutList.load(tmp_path / "optout.json")).run()
    assert not any("examplelounge" in s for s in fake.seen[n:])


def test_takedown_venue(tmp_path):
    job, fake = _filled(tmp_path)
    res = takedown(job.cfg, job.store, job.optout, job.clock(), reason="venue asked", requested_by="venue",
                   venue="Test Venue A")
    assert res.rows_deleted > 0
    db = job.store.db
    for t in ("discovery_trend_venue_days", "discovery_trend_own_posts"):
        assert db.execute(f"select count(*) from {t} where venue_id = 'venue-a'").fetchone()[0] == 0
    # The area count is rebuilt from the venues left.
    assert db.execute("select sum(venues) from discovery_trend_area_days").fetchone()[0] == \
        db.execute("select count(*) from discovery_trend_venue_days").fetchone()[0]
    job.state.pace_path.unlink()
    n = len(fake.seen)
    make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=job.store,
             optout=OptOutList.load(tmp_path / "optout.json")).run()
    assert not any("100000000000001" in s or "examplelounge" in s for s in fake.seen[n:])


def test_takedown_venue_through_discovery_takedown(tmp_path, monkeypatch, capsys):
    """`discovery takedown --venue` (the general command) clears this job's rows for the venue too."""
    from discovery.trends import config as tcfg

    job, _ = _filled(tmp_path)
    db_path = tmp_path / "d.db"
    disk = Store(str(db_path))
    for t in COUNT_TABLES:
        for r in job.store.db.execute(f"select * from {t}").fetchall():
            disk.db.execute(f"insert into {t} values ({', '.join('?' * len(r))})", tuple(r))
    disk.db.commit()
    monkeypatch.setattr(tcfg, "TRENDS_CONFIG_DIR", tmp_path / "cfg")
    monkeypatch.setattr("discovery.trends.config.load_trends.__defaults__", ("nairobi", tmp_path / "cfg"))
    code = cli.main(["takedown", "--venue", "Test Venue A", "--reason", "venue asked", "--db", str(db_path),
                     "--optout", str(tmp_path / "optout2.json")])
    assert code == 0 and "trend rows deleted" in capsys.readouterr().out
    after = Store(str(db_path))
    assert after.db.execute("select count(*) from discovery_trend_venue_days where venue_id = 'venue-a'").fetchone()[0] == 0


def _takedown_cli(tmp_path, monkeypatch, *flags):
    """Fill the store, copy it to a file, run `discovery takedown <flags>` on it. Returns (job, fake, disk store, opt-out file)."""
    from discovery.trends import config as tcfg

    job, fake = _filled(tmp_path)
    db_path = tmp_path / "d.db"
    disk = Store(str(db_path))
    for t in COUNT_TABLES + ("discovery_trend_targets",):
        for r in job.store.db.execute(f"select * from {t}").fetchall():
            disk.db.execute(f"insert into {t} values ({', '.join('?' * len(r))})", tuple(r))
    disk.db.commit()
    monkeypatch.setattr(tcfg, "TRENDS_CONFIG_DIR", tmp_path / "cfg")
    monkeypatch.setattr("discovery.trends.config.load_trends.__defaults__", ("nairobi", tmp_path / "cfg"))
    opt = tmp_path / "optout2.json"
    assert cli.main(["takedown", *flags, "--reason", "asked", "--db", str(db_path), "--optout", str(opt)]) == 0
    return job, fake, Store(str(db_path)), opt


def _next_run(tmp_path, job, fake, store, opt):
    job.state.pace_path.unlink()
    n = len(fake.seen)
    again = make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=store,
                     optout=OptOutList.load(opt))
    res = again.run()
    return res, fake.seen[n:], again


def _count(store, table, where="1=1"):
    return store.db.execute(f"select count(*) from {table} where {where}").fetchone()[0]


def test_takedown_account_by_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://www.instagram.com/examplelounge.biz/")
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'account' and target = 'venue-a'") == 0
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-a'") > 0       # the location page is not the account
    _, out = plan_targets(job.cfg, OptOutList.load(opt))
    assert "account:venue-a (opted out)" in out
    res, seen, again = _next_run(tmp_path, job, fake, store, opt)
    assert "account:venue-a" not in res.read and "account:venue-a (opted out)" in res.skipped
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") == 0
    # Without the account read the same run makes fewer requests than one that reads it.
    assert not any(s.endswith("/examplelounge.biz/") for s in seen)


def test_takedown_hashtag_by_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://www.instagram.com/explore/tags/testbrunch/")
    assert _count(store, "discovery_trend_tag_days", "tag = 'testbrunch'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'hashtag' and target = 'testbrunch'") == 0
    assert _count(store, "discovery_trend_tag_days", "tag = 'testnightlife'") > 0
    res, _, _ = _next_run(tmp_path, job, fake, store, opt)
    assert "#testbrunch" not in res.read and "#testnightlife" in res.read and "#testbrunch (opted out)" in res.skipped
    assert _count(store, "discovery_trend_tag_days", "tag = 'testbrunch'") == 0


def test_takedown_location_by_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url",
                                          "https://www.instagram.com/explore/locations/100000000000001/")
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-a'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'location' and target = 'venue-a'") == 0
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-b'") > 0
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") > 0         # its account is not the location page
    assert _count(store, "discovery_trend_area_days") > 0                                 # rebuilt from venue-b
    res, _, _ = _next_run(tmp_path, job, fake, store, opt)
    assert "location:venue-a" not in res.read and "location:venue-a (opted out)" in res.skipped
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-a'") == 0


def _optout_rows(store):
    return {(r[0], r[1]) for r in store.db.execute("select kind, value from discovery_optouts").fetchall()}


def test_takedown_location_url_with_slug(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url",
                                          "https://www.instagram.com/explore/locations/100000000000001/example-lounge/")
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-a'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'location' and target = 'venue-a'") == 0
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-b'") > 0
    _, out = plan_targets(job.cfg, OptOutList.load(opt))
    assert "location:venue-a (opted out)" in out
    assert "instagram.com/explore/locations/100000000000001" in OptOutList.load(opt).urls
    assert ("urls", "www.instagram.com/explore/locations/100000000000001") in _optout_rows(store)
    res, _, _ = _next_run(tmp_path, job, fake, store, opt)
    assert "location:venue-a" not in res.read


def test_takedown_mixed_case_profile_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://www.instagram.com/ExampleLounge.biz/")
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'account' and target = 'venue-a'") == 0
    assert _count(store, "discovery_trend_venue_days", "venue_id = 'venue-a'") > 0
    loaded = OptOutList.load(opt)
    assert "examplelounge.biz" in loaded.handles
    assert ("handles", "examplelounge.biz") in _optout_rows(store)
    _, out = plan_targets(job.cfg, loaded)
    assert "account:venue-a (opted out)" in out


def test_takedown_mixed_case_tag_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://www.instagram.com/explore/tags/TestBrunch/")
    assert _count(store, "discovery_trend_tag_days", "tag = 'testbrunch'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'hashtag' and target = 'testbrunch'") == 0
    assert _count(store, "discovery_trend_tag_days", "tag = 'testnightlife'") > 0
    loaded = OptOutList.load(opt)
    assert "instagram.com/explore/tags/testbrunch" in loaded.urls
    assert ("urls", "www.instagram.com/explore/tags/testbrunch") in _optout_rows(store)
    out = plan_targets(job.cfg, loaded)[1]
    assert "#testbrunch (opted out)" in out


def test_takedown_mobile_host_profile_url(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://m.instagram.com/examplelounge.biz/")
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") == 0
    assert _count(store, "discovery_trend_targets", "kind = 'account' and target = 'venue-a'") == 0
    _, out = plan_targets(job.cfg, OptOutList.load(opt))
    assert "account:venue-a (opted out)" in out


def test_takedown_long_mixed_case_entry_already_in_list(tmp_path):
    job, _ = _filled(tmp_path)
    lst = OptOutList()
    lst.add("urls", "https://m.instagram.com/ExampleLounge.biz/reels/")
    lst.add("urls", "https://www.instagram.com/explore/Locations/100000000000001/Example-Lounge/")
    lst.add("urls", "https://www.instagram.com/explore/tags/TestBrunch/")
    _, out = plan_targets(job.cfg, lst)
    assert {"account:venue-a (opted out)", "location:venue-a (opted out)", "#testbrunch (opted out)"} <= set(out)


def test_takedown_post_url_matches_no_trends_target(tmp_path, monkeypatch, capsys):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://www.instagram.com/reel/AbC123xyz/")
    assert "matched no trends target" in capsys.readouterr().out
    assert row_counts(store.db, SRC) == row_counts(job.store.db, SRC)
    loaded = OptOutList.load(opt)
    assert loaded.handles == set()
    assert not any(k == "handles" for k, _ in _optout_rows(store))
    _, out = plan_targets(job.cfg, loaded)
    assert not any("opted out" in o and "venue-a" in o for o in out if o.startswith(("account", "location")))


def test_look_alike_host_matches_no_trends_target(tmp_path, monkeypatch):
    from discovery.trends.job import instagram_target

    assert instagram_target("https://notinstagram.com/examplelounge.biz/") is None
    assert instagram_target("https://instagram.com.evil.example/examplelounge.biz/") is None
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--url", "https://notinstagram.com/examplelounge.biz/")
    assert _count(store, "discovery_trend_own_posts", "venue_id = 'venue-a'") > 0
    _, out = plan_targets(job.cfg, OptOutList.load(opt))
    assert "account:venue-a (opted out)" not in out


def test_takedown_domain_instagram(tmp_path, monkeypatch):
    job, fake, store, opt = _takedown_cli(tmp_path, monkeypatch, "--domain", "instagram.com")
    assert row_counts(store.db, SRC) == {t: 0 for t in COUNT_TABLES}
    assert _count(store, "discovery_trend_targets") == 0
    res, seen, _ = _next_run(tmp_path, job, fake, store, opt)
    assert seen == [] and res.requests == 0 and res.read == []
    assert row_counts(store.db, SRC) == {t: 0 for t in COUNT_TABLES}


def test_takedown_mid_run_target_not_yet_read(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("t1", "t2", "t3")), client_factory=library_factory(fake),
                   clock=clock)
    clock.on_sleep = lambda n: takedown(job.cfg, job.store, job.optout, clock(), reason="asked", requested_by="creator",
                                        hashtag="t3") if n == 2 else None
    res = job.run()
    assert len(fake.seen) == 2 and res.requests == 2                      # t1 and t2 only: t3 never requested
    assert "#t3 (opted out)" in res.skipped and "#t3" not in res.read
    assert _count(job.store, "discovery_trend_tag_days", "tag = 't3'") == 0


def test_takedown_mid_run_by_another_process(tmp_path):
    """A takedown made through the opt-out file and the database (another process) is seen by the running job."""
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("t1", "t2", "t3")), client_factory=library_factory(fake),
                   clock=clock)

    def other_process(n):
        if n == 2:
            other = OptOutList.load(tmp_path / "optout.json")
            other.add("urls", "https://www.instagram.com/explore/tags/t3/")
            other.save()
    clock.on_sleep = other_process
    res = job.run()
    assert len(fake.seen) == 2 and "#t3 (opted out)" in res.skipped


def test_takedown_while_target_is_read(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=("t1", "t2")), client_factory=library_factory(fake), clock=clock)
    clock.on_sleep = lambda n: takedown(job.cfg, job.store, job.optout, clock(), reason="asked", requested_by="creator",
                                        hashtag="t2") if n == 2 else None
    res = job.run()
    assert "#t2" not in res.read and "#t2 (opted out)" in res.skipped
    assert _count(job.store, "discovery_trend_tag_days", "tag = 't2'") == 0
    assert _count(job.store, "discovery_trend_targets", "target = 't2'") == 0
    assert _count(job.store, "discovery_trend_tag_days", "tag = 't1'") > 0


def test_takedown_while_account_is_read(tmp_path):
    fake = fake_ig()
    clock = FakeClock()
    job = make_job(tmp_path, cfg_text=config_text(hashtags=(), venues=VENUES), client_factory=library_factory(fake),
                   clock=clock)
    clock.on_sleep = lambda n: takedown(job.cfg, job.store, job.optout, clock(), reason="asked", requested_by="venue",
                                        handle="examplelounge.biz") if n == 2 else None
    res = job.run()
    assert "account:venue-a" not in res.read and "account:venue-a (opted out)" in res.skipped
    assert _count(job.store, "discovery_trend_own_posts", "venue_id = 'venue-a'") == 0
    assert not [r for batch in job.trends.buzz_sent for r in batch if r["channel"] == "own_post" and r["item_id"] == PLACE_A]
    assert _count(job.store, "discovery_trend_venue_days", "venue_id = 'venue-a'") > 0   # only the account was taken down


def test_purge_source(tmp_path):
    job, _ = _filled(tmp_path)
    assert all(n > 0 for n in row_counts(job.store.db, SRC).values())
    job.store.purge_source(SRC, job.clock(), "kill switch")
    assert row_counts(job.store.db, SRC) == {t: 0 for t in COUNT_TABLES}
    assert job.store.db.execute("select count(*) from discovery_trend_targets").fetchone()[0] == 0
    assert TrendStore(job.store, job.cfg).stopped() == "purged"


def test_purge_source_cli(tmp_path, capsys):
    job, _ = _filled(tmp_path)
    db_path = tmp_path / "p.db"
    disk = Store(str(db_path))
    disk.db.execute("insert into discovery_sources (id, adapter, source_type, licence, created_at, updated_at) "
                    "values ('ig:trends', 'ig_trends', 'curated_social', 'x', '2026-12-08', '2026-12-08')")
    disk.db.execute("insert into discovery_trend_tag_days values ('ig:trends', 't', '2026-12-08', 3, '#t', 'r', 'l', 'x', 'y')")
    disk.db.commit()
    assert cli.main(["purge-source", "--source", "ig:trends", "--reason", "drill", "--db", str(db_path)]) == 0
    assert Store(str(db_path)).db.execute("select count(*) from discovery_trend_tag_days").fetchone()[0] == 0


def test_status_command(tmp_path, capsys):
    job, _ = _filled(tmp_path)
    code = cli.main(["trends", "status", "--config-dir", str(tmp_path / "cfg"), "--state-dir", str(tmp_path / "state"),
                     "--db", str(tmp_path / "s.db")])
    data = json.loads(capsys.readouterr().out)
    assert code == 0 and data["enabled"] is True and data["halted"] is None and data["killed"] is False
    assert data["daily_cap"] == 300 and "requests_today" in data and data["venues"] == 2


def test_kill_command(tmp_path):
    state = tmp_path / "state"
    args = ["--config-dir", str(tmp_path / "cfg"), "--state-dir", str(state)]
    make_job(tmp_path)
    assert cli.main(["trends", "kill", *args]) == 0 and (state / "kill").exists()
    assert cli.main(["trends", "kill", "--off", *args]) == 0 and not (state / "kill").exists()


# ---------------------------------------------------------------- Postgres (the server gate)


@pytest.mark.postgres
def test_trends_postgres_roundtrip(make_store, tmp_path):
    """On the real schema: rows land, record_buzz gets the venue rows, staff switches stop the job, purge clears."""
    store = make_store()
    if not store.db.is_pg:
        pytest.skip("Postgres only")
    db = store.db
    city = db.execute("select id from cities where slug = 'nairobi'").fetchone()[0]
    db.execute("""insert into places (id, name, category, city_id, location, listing_status)
                  values (?, 'Test Venue A', 'nightlife', ?, 'SRID=4326;POINT(36.80 -1.26)', 'live') on conflict do nothing""",
               (PLACE_A, city))
    fake = fake_ig()
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=library_factory(fake), store=store)
    assert job.run().code == 0
    n = db.execute("select count(*) from discovery_trend_venue_days where source_id = 'ig:trends'").fetchone()[0]
    assert n > 0
    # pltrend reads only 'mention' and 'poster'; these rows are 'hashtag' and 'own_post' (see the migration).
    assert db.execute("select private.trends_record_buzz('[]'::jsonb)").fetchone()[0] is not None
    store.purge_source(SRC, job.clock(), "drill")
    assert db.execute("select count(*) from discovery_trend_venue_days where source_id = 'ig:trends'").fetchone()[0] == 0
