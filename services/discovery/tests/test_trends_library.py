"""Proof that Instaloader's own retries, sleeps and log-ins are off, by driving the real library classes with a
fake transport (no network), and that the session folder is only read."""

from __future__ import annotations

import getpass
import random
import time

import pytest

from discovery.trends.client import InstaloaderClient, make_loader
from discovery.trends.config import load_trends
from discovery.trends.guard import Challenge, FakeAnswer, Guard, StopRun, guarded_requests
from discovery.trends.state import StateDir
from trends_fakes import USER, VENUES, FakeClock, FakeInstagram, business_account, config_text, library_factory, make_job

COOKIES = {"sessionid": "fakecookievalue0001", "csrftoken": "fakecsrf0002", "ds_user_id": "4242"}


def _guard(tmp_path, clock=None, classify_all_ok=False, monkeypatch=None):
    cfg_dir = tmp_path / "cfg"
    cfg_dir.mkdir(parents=True, exist_ok=True)
    (cfg_dir / "nairobi.toml").write_text(config_text())
    clock = clock or FakeClock()
    g = Guard(load_trends("nairobi", cfg_dir), StateDir(tmp_path / "state"), clock, clock.sleep, random.Random(1))
    if classify_all_ok:
        g.after = lambda status, headers, body, url: "ok"   # let the library see the raw answer
    return g


def test_library_never_retries(tmp_path, monkeypatch):
    # Instaloader's own sleeps must never run: time.sleep raises if anything calls it.
    monkeypatch.setattr(time, "sleep", lambda s: (_ for _ in ()).throw(AssertionError(f"slept {s}")))
    loader = make_loader(USER, COOKIES)
    ctx = loader.context
    assert ctx.max_connection_attempts == 1 and ctx.sleep is False and ctx.iphone_support is False
    assert set(ctx.fatal_status_codes) == {400, 401, 403, 429}
    assert loader.resume_prefix is None and not loader.download_pictures and not loader.download_videos
    assert not loader.save_metadata and not loader.download_comments and not loader.download_geotags
    # The rate controller never waits and never backs off: it stops instead.
    with pytest.raises(Challenge):
        ctx._rate_controller.handle_429("iphone")
    with pytest.raises(StopRun):
        ctx._rate_controller.sleep(30)
    ctx.do_sleep()   # sleep=False: returns without sleeping

    # Even with our own classification switched off, a failing answer is asked exactly once (no retry loop).
    from instaloader import Hashtag
    from instaloader.exceptions import AbortDownloadException, ConnectionException, InstaloaderException

    for answer in (FakeAnswer(500, b"x", {"Content-Type": "text/plain"}), FakeAnswer(429, {"status": "fail"}),
                   FakeAnswer(200, b"{broken", {"Content-Type": "application/json"})):
        seen = []
        guard = _guard(tmp_path, classify_all_ok=True)
        with guarded_requests(guard, lambda req, a=answer: seen.append(req.url) or a):
            with pytest.raises((ConnectionException, InstaloaderException, AbortDownloadException)):
                Hashtag.from_name(loader.context, "testnightlife")
        assert len(seen) == 1, f"the library asked again after {answer.status}: {len(seen)} requests"

    # With classification on (as in the job), the first bad answer raises our own stop, which no library
    # `except` can catch, and the next request is never made.
    fake = FakeInstagram(override=[FakeAnswer(429, {"status": "fail"})])
    client = InstaloaderClient(USER, COOKIES, _guard(tmp_path / "b"), transport=fake)
    with pytest.raises(Challenge):
        client.hashtag_posts("testnightlife", FakeClock()(), 10)
    assert len(fake.seen) == 1


def test_library_never_retries_location_and_account(tmp_path):
    for call in ("location", "account"):
        fake = FakeInstagram(override=[FakeAnswer(503, b"busy", {"Content-Type": "text/plain"})],
                             accounts={"examplelounge.biz": business_account("examplelounge.biz", "5550001")})
        client = InstaloaderClient(USER, COOKIES, _guard(tmp_path / call), transport=fake)
        with pytest.raises(Challenge):
            if call == "location":
                client.location_posts("100000000000001", FakeClock()(), 10)
            else:
                client.account("examplelounge.biz", FakeClock()(), 10)
        assert len(fake.seen) == 1


def test_guard_refuses_other_hosts_and_paths(tmp_path):
    """No media download, no other API: refused unsent and uncounted."""
    import requests

    seen = []
    guard = _guard(tmp_path)
    with guarded_requests(guard, lambda req: seen.append(req.url) or FakeAnswer()):
        for url in ("https://scontent.example/x.jpg", "https://i.instagram.com/api/v1/media/1/info/",
                    "https://www.instagram.com/accounts/edit/", "http://www.instagram.com/", "https://www.instagram.com/p/ABC/x/"):
            with pytest.raises(StopRun):
                requests.Session().get(url)
    assert seen == [] and guard.run_requests == 0


def test_requests_patch_is_removed_after_use(tmp_path):
    import requests

    before = requests.Session.send
    with guarded_requests(_guard(tmp_path), lambda req: FakeAnswer()):
        assert requests.Session.send is not before
    assert requests.Session.send is before


def test_session_is_only_read(tmp_path, monkeypatch):
    import instaloader
    from instaloader.instaloadercontext import InstaloaderContext

    def refuse(name):
        def f(*a, **k):
            raise AssertionError(f"{name} was called")
        return f

    for cls, names in ((instaloader.Instaloader, ("login", "two_factor_login", "interactive_login", "save_session_to_file",
                                                  "save_session", "load_session_from_file", "test_login")),
                       (InstaloaderContext, ("login", "two_factor_login", "save_session_to_file", "save_session",
                                             "load_session_from_file", "test_login"))):
        for n in names:
            monkeypatch.setattr(cls, n, refuse(n))
    monkeypatch.setattr(getpass, "getpass", refuse("getpass"))
    monkeypatch.setattr("builtins.input", refuse("input"))

    fake = FakeInstagram(accounts={"examplelounge.biz": business_account("examplelounge.biz", "5550001"),
                                   "personal.person.acct": business_account("personal.person.acct", "5550002", False)})
    job = make_job(tmp_path, cfg_text=config_text(venues=VENUES), client_factory=library_factory(fake))
    folder = tmp_path / "home" / ".config" / "instaloader"

    def snapshot():
        return {p.name: (p.read_bytes(), p.stat().st_mtime_ns, p.stat().st_mode) for p in folder.iterdir()}

    before = snapshot()
    res = job.run()
    assert res.code == 0 and res.read
    assert snapshot() == before
    assert [p.name for p in folder.iterdir()] == [f"session-{USER}"]
    # Re-reads go through the same path and still leave it alone.
    job.state.pace_path.unlink()
    job.store.db.execute("delete from discovery_trend_targets")
    make_job(tmp_path, client_factory=library_factory(fake), clock=job.clock, store=job.store).run()
    assert snapshot() == before
