"""pdgtr: the hourly search-trend job. Offline: SQLite and a made-up recorded feed; no live call anywhere."""

from __future__ import annotations

import json
import subprocess
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from discovery import search_trends as st
from discovery.cli import main as cli_main
from discovery.config import load_city
from discovery.fetch import Blocked, FetchError, PoliteFetcher, Response, fixture_transport
from discovery.monitor import Notifier
from discovery.optout import OptOutList
from discovery.schedule import NOT_CRAWLED
from discovery.store import Store

FIX = Path(__file__).parent / "fixtures" / "search_trends"
FEED = "https://trends.google.com/trending/rss?geo=KE"
ROBOTS = "https://trends.google.com/robots.txt"
NOW = datetime(2026, 12, 8, 14, 20, tzinfo=timezone.utc)
SID = "gtrends:nairobi"
PERSON = "jane testperson"
HEADLINE = "HEADLINE-SHOULD-NEVER-BE-STORED"


class Recorder:
    """A transport that records every URL asked for and answers from the recorded fixture (or `answers`)."""

    def __init__(self, answers: dict[str, Response] | None = None):
        self.inner = fixture_transport(FIX)
        self.answers = answers or {}
        self.asked: list[str] = []

    def __call__(self, url, headers, timeout):
        self.asked.append(url)
        if url in self.answers:
            return self.answers[url]
        return self.inner(url, headers, timeout)

    @property
    def feed_calls(self) -> int:
        return sum(1 for u in self.asked if u == FEED)


def city(enabled: bool = True, **options):
    c = load_city("nairobi")
    src = c.source(SID)
    src.enabled = enabled
    src.options.update(options)
    return c


def fetcher(rec: Recorder, optout: OptOutList | None = None) -> PoliteFetcher:
    return PoliteFetcher(transport=rec, optout=optout or OptOutList(), min_interval=0, sleep=lambda s: None)


def store_with_known() -> Store:
    s = Store()
    rows = [("pl_1", "place", "Mawingu Rooftop", None, None),
            ("ev_1", "event", "Savannah Sounds Festival", "Mawingu Rooftop", (NOW + timedelta(days=5)).isoformat())]
    for iid, kind, title, venue, start in rows:
        s.db.execute(
            """insert into discovery_items (id, kind, title, category, venue_name, start_at, status, confidence, decision,
                 visibility, payload, first_seen, last_checked, updated_at)
               values (?, ?, ?, 'music', ?, ?, 'scheduled', 0.95, 'publish', 'live', '{}', ?, ?, ?)""",
            (iid, kind, title, venue, start, NOW.isoformat(), NOW.isoformat(), NOW.isoformat()))
    s.db.commit()
    return s


def run(c, s, rec, *, optout=None, state=None, now=NOW, notifier=None, **kw):
    optout = optout or OptOutList()
    return st.run_once(c, s, fetcher(rec, optout), optout, now, state=state or st.RunState(None),
                       notifier=notifier, **kw)


def stored_terms(s: Store) -> list[str]:
    return [r["term"] for r in st.rows(s.db, SID)]


# ------------------------------------------------------------------ switched off and kill switches


def test_is_committed_on_and_switched_off_makes_no_request():
    c = load_city("nairobi")
    assert c.source(SID).enabled is True  # DECISIONS #53
    c.source(SID).enabled = False
    rec = Recorder()
    res = run(c, store_with_known(), rec)
    assert res.status == "skipped" and "switched off" in res.message
    assert rec.asked == [] and res.requests == 0


@pytest.mark.parametrize("why", ["purged", "opted_out_list", "refused", "paused", "opted_out_flag"])
def test_paused_purged_opted_out_or_refused_source_makes_no_request(why, monkeypatch):
    s, optout = store_with_known(), OptOutList()
    c = city()
    if why == "purged":
        s.ensure_sources(c, NOW)
        s.purge_source(SID, NOW, "kill switch drill")
    elif why == "opted_out_list":
        optout.add("domains", "trends.google.com")
    elif why == "refused":
        c = city(refused="8 Dec 2026: terms forbid it (drill)")
    else:
        monkeypatch.setattr(st, "source_ref", lambda *a, **k: ("uuid", why == "paused", why == "opted_out_flag"))
    rec = Recorder()
    res = run(c, s, rec, optout=optout)
    assert res.status in ("skipped", "refused"), res
    assert rec.asked == []


def test_a_bad_address_in_the_city_file_is_refused_not_fetched():
    rec = Recorder()
    res = run(city(url="https://trends.google.com/trends/api/widgetdata/relatedsearches?geo=KE"), store_with_known(), rec)
    assert res.status == "refused" and rec.asked == []


# ------------------------------------------------------------------ only the one feed


@pytest.mark.parametrize("url", [
    "https://trends.google.com/trends/explore?geo=KE&q=x",
    "https://trends.google.com/trends/api/dailytrends?geo=KE",
    "https://trends.google.com/trends/api/widgetdata/multiline?req=x",
    "https://trends.google.com/trending?geo=KE",
    "https://trends.google.com/trending/rss?geo=KE&hl=en",
    "https://trends.google.com/trending/rss?geo=KE-30",
    "http://trends.google.com/trending/rss?geo=KE",
    "https://www.google.com/maps/place/x",
    "https://news.google.com/rss?geo=KE",
    "https://trends.google.com.evil.example/trending/rss?geo=KE",
])
def test_every_other_google_address_stays_refused(url):
    with pytest.raises(st.RouteRefused):
        st.check_feed_url(url)
    guarded = st.only_the_feed(Recorder(), FEED)
    with pytest.raises(Blocked):
        guarded(url, {}, 1.0)


def test_the_fetcher_itself_still_refuses_maps_and_explore():
    rec = Recorder({"https://www.google.com/robots.txt": Response("x", 200, "User-agent: *\nAllow: /\n")})
    f = fetcher(rec)
    with pytest.raises(Blocked):
        f.get("https://www.google.com/maps/place/x")          # sites.py: Google Maps is never read
    with pytest.raises(Blocked):
        f.get("https://trends.google.com/explore?geo=KE")     # robots.txt disallows /explore?
    assert st.check_feed_url(FEED) == "KE"


def test_a_redirect_away_from_the_feed_is_never_followed():
    rec = Recorder({FEED: Response(FEED, 302, "", location="https://trends.google.com/trends/api/widgetdata/x")})
    res = run(city(), store_with_known(), rec)
    assert res.status == "blocked"
    assert all(u in (FEED, ROBOTS) for u in rec.asked)


# ------------------------------------------------------------------ blocks stop the run, no retry


@pytest.mark.parametrize("case", ["robots", "403", "429", "bot_check", "login"])
def test_robots_disallow_block_or_bot_check_stops_with_no_retry(case):
    answers = {}
    if case == "robots":
        answers[ROBOTS] = Response(ROBOTS, 200, "User-agent: *\nDisallow: /trending/\n", "text/plain")
    elif case in ("403", "429"):
        answers[FEED] = Response(FEED, int(case), "no")
    elif case == "bot_check":
        answers[FEED] = Response(FEED, 200, "<html><title>Just a moment...</title>unusual traffic</html>", "text/html")
    else:
        answers[FEED] = Response(FEED, 302, "", location="https://trends.google.com/accounts/login?continue=x")
    rec = Recorder(answers)
    s = store_with_known()
    res = run(c := city(), s, rec, notifier=Notifier(None, webhook=""))
    assert res.status == "blocked", res
    assert rec.feed_calls == (0 if case == "robots" else 1)  # asked once at most, never again in this run
    assert stored_terms(s) == []
    assert f"source_blocked:{SID}" in res.alerts
    if case in ("403", "429"):  # the host rests: the next hourly run asks nothing
        rec2 = Recorder()
        res2 = run(c, s, rec2, now=NOW + timedelta(hours=1))
        assert res2.status == "blocked" and rec2.feed_calls == 0


def test_a_web_page_instead_of_the_feed_stops_the_run():
    rec = Recorder({FEED: Response(FEED, 200, "<html><body>consent</body></html>", "text/html")})
    res = run(city(), store_with_known(), rec)
    assert res.status == "blocked" and rec.feed_calls == 1


# ------------------------------------------------------------------ what is kept


def test_unknown_terms_and_names_are_neither_stored_nor_logged(tmp_path, capsys):
    s, rec = store_with_known(), Recorder()
    state = st.RunState(tmp_path / "state.json")
    notifier = Notifier(tmp_path / "alerts.log", webhook="")
    res = run(city(), s, rec, state=state, notifier=notifier)
    assert res.status == "ok"
    terms = stored_terms(s)
    assert sorted(terms) == ["Mawingu Rooftop", "Savannah Sounds Festival 2026", "westlands bars tonight"]
    assert res.dropped == 3 and res.kept == 3
    # Nowhere: not in the result, the run state, the fetch log, the alert log or the database.
    blob = json.dumps(res.as_dict()) + (tmp_path / "state.json").read_text() + capsys.readouterr().out
    blob += " ".join(rec.asked)
    if (tmp_path / "alerts.log").exists():
        blob += (tmp_path / "alerts.log").read_text()
    dump = "\n".join(s.db.raw.iterdump()).lower()
    for word in ("testperson", "harambee", "imaginary", HEADLINE.lower(), "news.example", "picture"):
        assert word not in blob.lower()
        assert word not in dump, word


def test_the_term_filter():
    v = st.Vocabulary(filler=set(st.FILLER) | {"nairobi", "kenya"})
    for name in ("Mawingu Rooftop", "Savannah Sounds Festival", "Westlands"):
        v.add_anchor(name)
    v.anchors.add(("concerts",))
    assert v.keep("Concerts in Nairobi 2026") == "concerts in nairobi 2026"
    assert v.keep("Mawingu Rooftop") == "mawingu rooftop"
    assert v.keep("John Mwangi") is None
    assert v.keep("John Mwangi concerts") is None          # a name next to a going-out word is still a name
    assert v.keep("Mawingu John") is None                   # half a venue name is not a venue
    assert v.keep("nairobi") is None                        # filler alone says nothing
    assert v.keep("tonight 2026") is None
    v.blocked = {"mawingu rooftop"}
    assert v.keep("Mawingu Rooftop") is None


FOREIGN = ["Иван Петров", "محمد علي", "李 雷", "አበበ በለው"]  # made-up names in four other scripts


def _vocab() -> st.Vocabulary:
    v = st.Vocabulary(filler=set(st.FILLER) | {"nairobi", "kenya"})
    for name in ("Mawingu Rooftop", "Café Lumière", "Savannah Sounds Festival"):
        v.add_anchor(name)
    return v


@pytest.mark.parametrize("name", FOREIGN)
def test_a_non_latin_name_next_to_a_known_venue_is_dropped(name):
    v = _vocab()
    assert v.keep(f"Mawingu Rooftop {name}") is None
    assert v.keep(f"{name} Mawingu Rooftop") is None


@pytest.mark.parametrize("term", ["MawinguИ Rooftop", "Mawingu Rooftoр", "Mawingu Rooftop™Ж", "Mawingu Roofтop"])
def test_a_non_latin_letter_inside_or_on_a_known_word_is_dropped(term):
    assert _vocab().keep(term) is None


def test_plain_and_accented_latin_venues_are_still_kept():
    v = _vocab()
    assert v.keep("Mawingu Rooftop") == "mawingu rooftop"
    assert v.keep("Café Lumière") == "cafe lumiere"


@pytest.mark.parametrize("name", FOREIGN)
def test_a_run_with_a_non_latin_name_stores_and_prints_none_of_it(name, tmp_path, capsys):
    feed = (FIX / "web" / "feed-ke.xml").read_text(encoding="utf-8").replace(
        "<title>Jane Testperson</title>", f"<title>Mawingu Rooftop {name}</title>")
    assert name in feed
    s = store_with_known()
    state = st.RunState(tmp_path / "state.json")
    notifier = Notifier(tmp_path / "alerts.log", webhook="")
    rec = Recorder({FEED: Response(FEED, 200, feed, "text/xml; charset=utf-8")})
    res = run(city(), s, rec, state=state, notifier=notifier)
    assert res.status == "ok"
    blob = json.dumps(res.as_dict(), ensure_ascii=False) + (tmp_path / "state.json").read_text(encoding="utf-8")
    blob += capsys.readouterr().out + "\n".join(s.db.raw.iterdump())
    if (tmp_path / "alerts.log").exists():
        blob += (tmp_path / "alerts.log").read_text(encoding="utf-8")
    for word in name.split():
        assert word not in blob
    assert all(ch.isascii() or not ch.isalnum() for t in stored_terms(s) for ch in t)
    assert "Mawingu Rooftop" in stored_terms(s)  # the plain feed term still lands


def _fresh(code: str) -> subprocess.CompletedProcess:
    import os
    import sys

    src = str(Path(st.__file__).resolve().parents[1])
    env = {**os.environ, "PYTHONPATH": src}
    return subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env, timeout=120)


def test_search_trends_imports_first_in_a_fresh_interpreter():
    r = _fresh("import discovery.search_trends")
    assert r.returncode == 0, r.stderr


def test_purge_source_works_when_only_the_store_was_imported():
    code = ("from discovery.store import Store\nfrom datetime import datetime, timezone\n"
            "Store().purge_source('gtrends:nairobi', datetime.now(timezone.utc), 'test')\n")
    r = _fresh(code)
    assert r.returncode == 0, r.stderr


def test_venue_takedown_works_when_only_the_store_was_imported():
    code = ("from discovery.store import Store\nfrom discovery.optout import OptOutList\n"
            "from datetime import datetime, timezone\n"
            "Store().takedown(OptOutList(), datetime.now(timezone.utc), reason='t', requested_by='t', venue='Nowhere')\n")
    r = _fresh(code)
    assert r.returncode == 0, r.stderr


def test_adapters_first_still_registers_the_inert_adapter():
    code = ("from discovery.adapters import REGISTRY\nimport discovery.search_trends\n"
            "a = REGISTRY['search_trends']\nassert a.name == 'search_trends'\n"
            "assert a.fetch.__qualname__.startswith('SearchTrendsAdapter')\n")
    r = _fresh(code)
    assert r.returncode == 0, r.stderr


def test_every_record_carries_its_provenance():
    s = store_with_known()
    run(city(), s, Recorder())
    rows = st.rows(s.db, SID)
    assert rows
    for r in rows:
        assert r["source_key"] == SID
        assert r["feed_url"] == FEED
        assert r["licence_class"] == "public-trend-counts"
        assert r["hour"] == "2026-12-08T14:00:00+00:00"
        assert r["fetched_at"] == NOW.isoformat()
        assert r["area"] == "KE"
        assert isinstance(r["approx_traffic"], int) and r["approx_traffic"] > 0
    assert {r["term"]: r["approx_traffic"] for r in rows}["Savannah Sounds Festival 2026"] == 2000
    cols = [c[1] for c in s.db.execute("pragma table_info(discovery_search_trends)").fetchall()]
    assert not any(x in " ".join(cols) for x in ("news", "picture", "link", "title"))


def test_traffic_numbers():
    assert st.parse_traffic("2,000+") == 2000
    assert st.parse_traffic("10K+") == 10_000
    assert st.parse_traffic("1M+") == 1_000_000
    assert st.parse_traffic("lots") is None


def test_two_runs_in_one_hour_do_not_double_a_count(tmp_path):
    s, state = store_with_known(), st.RunState(tmp_path / "state.json")
    first = run(city(), s, Recorder(), state=state)
    rec = Recorder()
    second = run(city(), s, rec, state=state, now=NOW + timedelta(minutes=30))
    assert first.stored == 3 and second.status == "already" and rec.asked == []
    # `--force` skips our own note of the hour, not the limit of one read an hour (pxread1, round 1)
    rec = Recorder()
    forced = run(city(), s, rec, state=state, now=NOW + timedelta(minutes=31), force=True)
    assert forced.status == "already" and "read 31 min ago" in forced.message and rec.asked == ["https://trends.google.com/robots.txt"]
    forced = run(city(), s, Recorder(), state=state, now=NOW + timedelta(minutes=31), force=True, clock=lambda: NOW + timedelta(hours=1))
    assert forced.status == "ok" and forced.stored == 0
    assert len(st.rows(s.db, SID)) == 3
    nxt = run(city(), s, Recorder(), state=state, now=NOW + timedelta(hours=1), clock=lambda: NOW + timedelta(hours=2))
    assert nxt.stored == 3 and len(st.rows(s.db, SID)) == 6  # a new hour is a new observation


# ------------------------------------------------------------------ purge and takedown


def test_purge_source_removes_every_row_and_they_do_not_come_back():
    s, c = store_with_known(), city()
    s.ensure_sources(c, NOW)
    run(c, s, Recorder())
    assert st.rows(s.db, SID)
    s.purge_source(SID, NOW, "kill switch drill")
    assert st.rows(s.db, SID) == []
    rec = Recorder()
    res = run(c, s, rec, now=NOW + timedelta(hours=1))
    assert res.status == "skipped" and rec.asked == [] and st.rows(s.db, SID) == []


def test_venue_takedown_removes_its_rows_and_keeps_it_out(tmp_path):
    s, c = store_with_known(), city()
    optout = OptOutList(path=tmp_path / "optout.json")
    run(c, s, Recorder(), optout=optout)
    assert "Mawingu Rooftop" in stored_terms(s)
    s.takedown(optout, NOW, reason="venue asked", requested_by="venue", venue="Mawingu Rooftop")
    assert "Mawingu Rooftop" not in stored_terms(s)
    run(c, s, Recorder(), optout=optout, now=NOW + timedelta(hours=1))
    assert "Mawingu Rooftop" not in stored_terms(s)
    assert "Savannah Sounds Festival 2026" in stored_terms(s)


def test_term_takedown_removes_its_rows_and_keeps_it_out(tmp_path):
    s, c = store_with_known(), city()
    optout = OptOutList(path=tmp_path / "optout.json")
    run(c, s, Recorder(), optout=optout)
    n = st.takedown_term(s, optout, "Savannah Sounds Festival", "organiser asked", NOW)
    assert n == 1 and "terms" in json.loads((tmp_path / "optout.json").read_text())
    fresh = OptOutList.load(tmp_path / "optout.json")
    s.load_optouts_into(fresh)
    run(c, s, Recorder(), optout=fresh, now=NOW + timedelta(hours=1))
    assert not any("Savannah" in t for t in stored_terms(s))


def test_a_takedown_made_elsewhere_is_applied_at_the_start_of_the_next_run():
    s, c = store_with_known(), city()
    run(c, s, Recorder())
    optout = OptOutList()
    optout.add("venues", "Mawingu Rooftop")  # e.g. staff opt-out from the console (source_optouts)
    res = run(c, s, Recorder(), optout=optout, now=NOW + timedelta(hours=1))
    assert res.removed == 1 and "Mawingu Rooftop" not in stored_terms(s)


# ------------------------------------------------------------------ the hourly job


def test_failures_retry_next_run_and_alert_after_three_in_a_row(tmp_path):
    s, c = store_with_known(), city()
    state = st.RunState(tmp_path / "state.json")
    notifier = Notifier(tmp_path / "alerts.log", webhook="")
    broken = {FEED: Response(FEED, 500, "")}
    for i in range(3):
        res = run(c, s, Recorder(broken), state=state, notifier=notifier, now=NOW + timedelta(hours=i))
        assert res.status == "failed"
        assert (f"search_trends_failing:{SID}" in res.alerts) == (i == 2)
    book = st.alert_book(s.db, notifier)
    assert [a["key"] for a in book.open_alerts()] == [f"search_trends_failing:{SID}"]
    assert json.loads((tmp_path / "state.json").read_text())["failures"] == 3
    ok = run(c, s, Recorder(), state=state, notifier=notifier, now=NOW + timedelta(hours=3))
    assert ok.status == "ok" and book.open_alerts() == [] and state.failures == 0


def test_the_lock_lets_one_run_at_a_time(tmp_path):
    lock = tmp_path / "search-trends-nairobi.lock"
    with st.run_lock(lock) as first:
        assert first
        with st.run_lock(lock) as second:
            assert not second
    with st.run_lock(lock) as again:
        assert again


def test_cli_run_with_lock_taken_does_nothing(tmp_path, capsys):
    with st.run_lock(tmp_path / "search-trends-nairobi.lock"):
        code = cli_main(["search-trends", "--city", "nairobi", "--db", str(tmp_path / "d.db"), "--var-dir", str(tmp_path),
                         "--fixtures", str(FIX), "--optout", str(tmp_path / "o.json")])
    assert code == 0 and "holds the lock" in capsys.readouterr().out


def test_cli_dry_run_of_a_switched_off_city_file_asks_nothing(tmp_path, capsys):
    cities = tmp_path / "cfg" / "cities"
    cities.mkdir(parents=True)
    text = (Path(st.__file__).resolve().parents[2] / "config" / "cities" / "nairobi.toml").read_text()
    head, block = text.split('id = "gtrends:nairobi"', 1)
    (cities / "nairobi.toml").write_text(head + 'id = "gtrends:nairobi"' + block.replace("enabled = true", "enabled = false", 1))
    code = cli_main(["search-trends", "--city", "nairobi", "--dry-run", "--db", str(tmp_path / "d.db"),
                     "--var-dir", str(tmp_path), "--fixtures", str(FIX), "--optout", str(tmp_path / "o.json"),
                     "--config-dir", str(tmp_path / "cfg")])
    assert code == 0 and capsys.readouterr().out.startswith("skipped: switched off")


def test_cli_run_switched_on_in_a_copy_of_the_city_file(tmp_path, capsys):
    cities = tmp_path / "cfg" / "cities"
    cities.mkdir(parents=True)
    text = (Path(st.__file__).resolve().parents[2] / "config" / "cities" / "nairobi.toml").read_text()
    block = text.split('id = "gtrends:nairobi"', 1)
    (cities / "nairobi.toml").write_text(block[0] + 'id = "gtrends:nairobi"' + block[1].replace("enabled = false", "enabled = true", 1))
    args = ["search-trends", "--city", "nairobi", "--db", str(tmp_path / "d.db"), "--var-dir", str(tmp_path),
            "--fixtures", str(FIX), "--optout", str(tmp_path / "o.json"), "--config-dir", str(tmp_path / "cfg"),
            "--now", NOW.isoformat(), "--json"]
    assert cli_main(args) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["status"] == "ok" and out["kept"] == 1 and out["dropped"] == 5  # an empty store: only the area term
    assert cli_main(args) == 0 and json.loads(capsys.readouterr().out)["status"] == "already"


def test_never_run_by_the_nightly_loop():
    c = city()
    assert "search_trends" in NOT_CRAWLED
    assert SID not in [s.id for s in c.select("all")]
    assert c.select(SID) == [] and c.select("search_trends") == []


def test_deploy_script_prints_an_hourly_cron_line_and_installs_nothing():
    script = Path(st.__file__).resolve().parents[2] / "deploy" / "search-trends.sh"
    out = subprocess.run(["bash", str(script), "--print"], capture_output=True, text=True, check=True).stdout
    line = [x for x in out.splitlines() if x and not x.startswith("#")]
    assert len(line) == 1 and line[0].split()[1] == "*" and line[0].split()[0].isdigit()
    assert line[0].endswith("deploy/search-trends.sh run nairobi")
    bad = subprocess.run(["bash", str(script)], capture_output=True, text=True)
    assert bad.returncode != 0  # without --print it refuses: cron is installed by a person, not this script


# ------------------------------------------------------------------ the same flow on SQLite and Postgres


def _seed_known(s: Store) -> None:
    for iid, kind, title, venue, start in (
            ("pl_pdgtr_1", "place", "Mawingu Rooftop", None, None),
            ("ev_pdgtr_1", "event", "Savannah Sounds Festival", "Mawingu Rooftop", (NOW + timedelta(days=5)).isoformat())):
        s.db.execute(
            """insert into discovery_items (id, kind, title, category, venue_name, start_at, status, confidence, decision,
                 visibility, payload, first_seen, last_checked, updated_at)
               values (?, ?, ?, 'music', ?, ?, 'scheduled', 0.95, 'publish', 'live', '{}', ?, ?, ?)""",
            (iid, kind, title, venue, start, NOW.isoformat(), NOW.isoformat(), NOW.isoformat()))


def test_store_flow_on_both_databases(make_store, tmp_path):
    """Run, re-run in the hour, venue takedown, purge: on SQLite always, on Postgres with
    DISCOVERY_TEST_DATABASE_URL (the pdgtr_01 table, its unique key and its purge trigger)."""
    s = make_store()
    c = city()
    s.ensure_sources(c, NOW)
    _seed_known(s)
    state = st.RunState(tmp_path / "state.json")
    first = run(c, s, Recorder(), state=state)
    assert first.status == "ok" and first.stored == 3
    again = run(c, s, Recorder(), state=state, force=True, now=NOW + timedelta(minutes=20))
    assert again.stored == 0 and len(st.rows(s.db, SID)) == 3
    s.takedown(OptOutList(), NOW, reason="venue asked", requested_by="venue", venue="Mawingu Rooftop")
    assert "Mawingu Rooftop" not in stored_terms(s)
    s.purge_source(SID, NOW, "kill switch drill")
    assert st.rows(s.db, SID) == []
    rec = Recorder()
    assert run(c, s, rec, now=NOW + timedelta(hours=1)).status == "skipped" and rec.asked == []


@pytest.mark.parametrize("fault", ["timeout", "500", "challenge", "login"])
def test_a_robots_txt_that_could_not_be_read_is_a_failed_run_not_a_blocked_one(fault):
    """Failed is tried again by the job; blocked never is. Nothing is fetched either way."""
    class Faulty(Recorder):
        def __call__(self, url, headers, timeout):
            if url == ROBOTS and fault == "timeout":
                self.asked.append(url)
                raise FetchError(f"{url}: timed out")
            return super().__call__(url, headers, timeout)

    answers = {"500": Response(ROBOTS, 500, "oops"),
               "challenge": Response(ROBOTS, 503, "<html><title>Just a moment...</title></html>", "text/html"),
               "login": Response(ROBOTS, 302, "", location="https://trends.google.com/accounts/login")}
    rec = Faulty({ROBOTS: answers[fault]} if fault in answers else {})
    res = run(city(), store_with_known(), rec, notifier=Notifier(None, webhook=""))
    said_no = fault in ("challenge", "login")
    assert res.status == ("blocked" if said_no else "failed") and rec.feed_calls == 0
    assert ("could not be read" in res.message) is not said_no
    assert (f"source_blocked:{SID}" in res.alerts) is said_no
