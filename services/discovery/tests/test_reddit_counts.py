"""pdrdt: Reddit mention counts. Offline only: made-up recorded answers (tests/fixtures/reddit), SQLite."""

from __future__ import annotations

import copy
import json
import subprocess
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

import pytest

from discovery.cli import main
from discovery.config import load_city
from discovery.fetch import Blocked, FetchError, PoliteFetcher, Response
from discovery.optout import OptOutList
from discovery.reddit_counts import (ENV_ID, ENV_SECRET, TOKEN_URL, Known, RedditCounts, build_matchers, make_matcher,
                                     matches)
from discovery.store import Store

FIX = Path(__file__).parent / "fixtures" / "reddit" / "answers.json"
ANSWERS = json.loads(FIX.read_text())
NAIROBI = ZoneInfo("Africa/Nairobi")
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
ENV = {ENV_ID: "made-up-client-id-Q7", ENV_SECRET: "made-up-secret-XK42-do-not-leak"}
SOURCE = "reddit:nairobi"

# Everything personal or identifying in the fixture: none of it may reach the store, the logs or the output.
FORBIDDEN = ["made_up_user", "made_up_commenter", "t2_fakeauthor", "fakep", "fakec", "/comments/", "www.reddit.com/r/",
             "example.invalid", "Wednesday", "John Kamau", "Ghost Bar", "0700", "quiet night", "overrated",
             "made-up-token-ZZ9", ENV[ENV_ID], ENV[ENV_SECRET]]


# ------------------------------------------------------------------ helpers


class FakeReddit:
    """A transport pair serving the recorded answers; records every request."""

    def __init__(self, answers=None, status=None, headers=None):
        self.answers = answers or ANSWERS
        self.status = status or {}          # "Nairobi/new/1" -> status code
        self.headers = headers or {}        # "Nairobi/new/1" -> extra headers
        self.gets: list[tuple[str, dict]] = []
        self.posts: list[tuple[str, dict, bytes]] = []

    def get(self, url: str, headers: dict, timeout: float) -> Response:
        self.gets.append((url, dict(headers)))
        parts = urlsplit(url)
        assert parts.hostname == "oauth.reddit.com", url
        _, _, sub, kind = parts.path.split("/")
        page = "2" if parse_qs(parts.query).get("after") else "1"
        key = f"{sub}/{kind}/{page}"
        status = self.status.get(key, 200)
        hdrs = {"x-ratelimit-remaining": "95", "x-ratelimit-used": "5", "x-ratelimit-reset": "300", **self.headers.get(key, {})}
        body = self.answers.get(key, {"kind": "Listing", "data": {"after": None, "children": []}})
        return Response(url=url, status=status, text=json.dumps(body) if status == 200 else '{"error": 429}', headers=hdrs)

    def post(self, url: str, headers: dict, body: bytes, timeout: float) -> Response:
        self.posts.append((url, dict(headers), body))
        return Response(url=url, status=self.status.get("token", 200), text=json.dumps(self.answers["token"]))


def city(**opts):
    c = load_city("nairobi")
    src = c.source(SOURCE)
    src.enabled = opts.pop("enabled", True)
    src.options = {**src.options, "terms_approved": True, "one_word_names": ["Mawingu"], **opts}
    return c


def add_item(store: Store, iid: str, kind: str, title: str, visibility: str = "live", start: str | None = None,
             venue: str | None = None) -> None:
    payload = {"name": title} if kind == "place" else {"title": title, "venue_name": venue}
    store.db.execute(
        """insert into discovery_items (id, kind, title, category, start_at, end_at, venue_name, status, confidence,
             decision, visibility, payload, first_seen, last_checked, updated_at)
           values (?, ?, ?, 'nightlife', ?, null, ?, 'scheduled', 0.9, 'publish', ?, ?, ?, ?, ?)""",
        (iid, kind, title, start, venue, visibility, json.dumps(payload), NOW.isoformat(), NOW.isoformat(), NOW.isoformat()))
    store.db.commit()


def seeded_store() -> Store:
    s = Store()
    add_item(s, "plc_zebra", "place", "Zebra Crossing Lounge")
    add_item(s, "plc_kipepeo", "place", "Kipepeo Rooftop Bar")
    add_item(s, "plc_mawingu", "place", "Mawingu")
    add_item(s, "plc_person", "place", "John Kamau")
    add_item(s, "plc_social", "place", "The Social")
    add_item(s, "plc_hidden", "place", "Hidden Garden Bar", visibility="taken_down")
    add_item(s, "evt_picnic", "event", "Sunset Jazz Picnic", start="2026-12-06T13:00:00+00:00", venue="Arboretum Lawn")
    add_item(s, "evt_old", "event", "Old Gig Night", start="2026-11-20T18:00:00+00:00", venue="Somewhere Hall")
    return s


def job(store, fake, c=None, env=ENV, optout=None, tmp: Path | None = None, alerts=None, **kw):
    f = PoliteFetcher(transport=fake.get, post_transport=fake.post, optout=optout or OptOutList(),
                      min_interval=0.0, sleep=lambda s: None)
    alert = (lambda k, sev, m: alerts.append((k, sev, m))) if alerts is not None else None
    return RedditCounts(c or city(), store, f, optout or OptOutList(), env=env, var_dir=tmp, alert=alert, **kw), f


def counts(store) -> dict:
    rows = store.db.execute("select item_kind, item_id, subreddit, day, mentions from reddit_mention_counts").fetchall()
    return {(r[0], r[1], r[2], str(r[3])): r[4] for r in rows}


def dump(store) -> str:
    out = []
    for (t,) in store.db.execute("select name from sqlite_master where type = 'table' and name != 'discovery_items'").fetchall():
        # (discovery_items holds the test's own seeded known items, not anything from the fixture)
        out += [repr(tuple(r)) for r in store.db.execute(f"select * from {t}").fetchall()]
    return "\n".join(out)


EXPECTED = {
    ("place", "plc_zebra", "Nairobi", "2026-12-03"): 2,
    ("place", "plc_kipepeo", "Nairobi", "2026-12-03"): 1,
    ("event", "evt_picnic", "Nairobi", "2026-12-03"): 1,
    ("place", "plc_mawingu", "Nairobi", "2026-12-02"): 1,
    ("place", "plc_kipepeo", "Nairobi", "2026-12-02"): 1,
}


# ------------------------------------------------------------------ gates: no call, a reason


def test_shipped_city_file_is_off_and_gated():
    c = load_city("nairobi")
    src = c.source(SOURCE)
    assert src is not None and src.adapter == "reddit_counts"
    assert src.enabled is False and src.options.get("terms_approved") is False
    assert src not in c.select("all") and src not in c.select("reddit_counts")


@pytest.mark.parametrize("make, env, reason", [
    (lambda: load_city("nairobi"), ENV, "switched off"),
    (lambda: city(terms_approved=False), ENV, "terms_approved = false"),
    (lambda: city(terms_approved="yes"), ENV, "terms_approved = false"),
    (lambda: city(), {}, "key missing"),
    (lambda: city(), {ENV_ID: "x-id-only"}, ENV_SECRET),
])
def test_closed_gate_makes_no_call_and_says_why(make, env, reason):
    fake = FakeReddit()
    rc, f = job(seeded_store(), fake, c=make(), env=env)
    rep = rc.run(NOW)
    assert reason in rep.gate
    assert not rep.made_calls and fake.gets == [] and fake.posts == [] and f.log == []
    assert "no call" in rep.render()


def test_purged_or_paused_source_makes_no_call():
    store = seeded_store()
    store.ensure_sources(city(), NOW)
    store.purge_source(SOURCE, NOW, "test")
    fake = FakeReddit()
    rep = job(store, fake)[0].run(NOW)
    assert "purged" in rep.gate and fake.gets == [] and fake.posts == []
    fake2 = FakeReddit()
    rep2 = job(seeded_store(), fake2, stopped={SOURCE})[0].run(NOW)
    assert "paused or opted out" in rep2.gate and fake2.posts == []


def test_cli_with_shipped_config_makes_no_call(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv(ENV_ID, ENV[ENV_ID])
    monkeypatch.setenv(ENV_SECRET, ENV[ENV_SECRET])
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    code = main(["reddit-counts", "--city", "nairobi", "--db", str(tmp_path / "d.db"), "--var-dir", str(tmp_path),
                 "--optout", str(tmp_path / "optout.json"), "--now", NOW.isoformat()])
    out = capsys.readouterr().out
    assert code == 0 and "no call made" in out and "switched off" in out
    assert ENV[ENV_SECRET] not in out and ENV[ENV_ID] not in out


# ------------------------------------------------------------------ counting


def test_counts_only_known_live_items_and_nothing_new():
    store = seeded_store()
    items_before = store.db.execute("select count(*) from discovery_items").fetchone()[0]
    fake = FakeReddit()
    rep = job(store, fake)[0].run(NOW)
    assert not rep.failed and rep.stopped == "", rep.stopped
    assert counts(store) == EXPECTED
    # Unknown names (Ghost Bar), a taken-down place, a past event, a person-like and a common-word name: none counted.
    ids = {k[1] for k in counts(store)}
    assert not ids & {"plc_hidden", "evt_old", "plc_person", "plc_social"}
    assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == items_before
    assert store.db.execute("select count(*) from discovery_queue").fetchone()[0] == 0
    # The Kenya listing was read too, and its window is complete with nothing in it.
    assert [x.subreddit for x in rep.listings] == ["Nairobi", "Kenya"]


def test_every_record_carries_provenance():
    store = seeded_store()
    job(store, FakeReddit())[0].run(NOW)
    rows = store.db.execute("select * from reddit_mention_counts").fetchall()
    assert rows
    for r in rows:
        assert r["source_key"] == SOURCE and r["source_id"] == SOURCE
        assert r["endpoint"] == "/r/Nairobi/new" and r["licence_class"] == "public_page"
        assert r["day"] in ("2026-12-02", "2026-12-03") and r["fetched_at"].startswith("2026-12-03T06:00")
        assert r["mentions"] > 0


def test_rerun_over_same_posts_does_not_double():
    store = seeded_store()
    job(store, FakeReddit())[0].run(NOW)
    job(store, FakeReddit())[0].run(NOW)
    job(store, FakeReddit())[0].run(NOW.replace(minute=30))
    assert counts(store) == EXPECTED


def test_comments_counted_when_switched_on():
    store = seeded_store()
    fake = FakeReddit()
    job(store, fake, c=city(count_comments=True))[0].run(NOW)
    rows = store.db.execute("select item_id, day, mentions from reddit_mention_counts where endpoint = '/r/Nairobi/comments'").fetchall()
    assert [tuple(r) for r in rows] == [("evt_picnic", "2026-12-03", 1)]


def test_no_personal_data_in_store_logs_or_output(tmp_path, capsys, caplog):
    store = seeded_store()
    alerts: list = []
    rc, f = job(store, FakeReddit(), tmp=tmp_path, alerts=alerts)
    rep = rc.run(NOW)
    print(rep.render())
    print(json.dumps(rep.as_dict()))
    text = "\n".join([dump(store), "\n".join(f.log), capsys.readouterr().out, caplog.text]
                     + [p.read_text() for p in tmp_path.rglob("*") if p.is_file()])
    for bad in FORBIDDEN:
        assert bad not in text, bad
    # The counts table has no column that could hold a person, a post or its text.
    cols = {r[1] for r in store.db.execute("pragma table_info(reddit_mention_counts)").fetchall()}
    assert cols == {"source_key", "source_id", "item_kind", "item_id", "subreddit", "day", "mentions", "endpoint",
                    "licence_class", "fetched_at"}


# ------------------------------------------------------------------ secrets


def test_secrets_never_in_url_log_or_error(tmp_path):
    store = seeded_store()
    fake = FakeReddit()
    rc, f = job(store, fake, tmp=tmp_path)
    rc.run(NOW)
    # Token request: one form POST to the exact token address, keys in a Basic header, nothing in the URL.
    (url, headers, body), = fake.posts
    assert url == TOKEN_URL and "?" not in url
    assert headers["Authorization"].startswith("Basic ") and headers["Content-Type"] == "application/x-www-form-urlencoded"
    assert body == b"grant_type=client_credentials"
    # API calls: token only in the Authorization header.
    for u, h in fake.gets:
        assert h["Authorization"] == "bearer made-up-token-ZZ9-plural-alpha"
        for secret in ("made-up-token-ZZ9", ENV[ENV_ID], ENV[ENV_SECRET]):
            assert secret not in u
    assert all("?" not in line for line in f.log)
    log = "\n".join(f.log)
    for secret in ("made-up-token-ZZ9", ENV[ENV_ID], ENV[ENV_SECRET]):
        assert secret not in log

    # An error whose text carries the token and the paging cursor is cut before it is kept anywhere.
    class Leaky(FakeReddit):
        def get(self, url, headers, timeout):
            raise FetchError(f"{url}: boom with {headers['Authorization']} and {ENV[ENV_SECRET]}")

    rc2, _ = job(seeded_store(), Leaky(), tmp=tmp_path)
    rep = rc2.run(NOW)
    assert rep.failed
    blob = json.dumps(rep.as_dict()) + rep.render() + "".join(p.read_text() for p in tmp_path.rglob("*.json"))
    for secret in ("made-up-token-ZZ9", ENV[ENV_ID], ENV[ENV_SECRET], "limit=", "raw_json"):
        assert secret not in blob


def test_refused_token_stops_cleanly():
    fake = FakeReddit(status={"token": 401})
    rep = job(seeded_store(), fake)[0].run(NOW)
    assert rep.failed and "token request refused" in rep.stopped and fake.gets == []
    assert ENV[ENV_SECRET] not in rep.stopped


# ------------------------------------------------------------------ rate limits


def test_429_stops_without_retry():
    store = seeded_store()
    fake = FakeReddit(status={"Nairobi/new/1": 429})
    rep = job(store, fake)[0].run(NOW)
    assert len(fake.gets) == 1, "no retry, and no other listing after a 429"
    assert rep.failed and "429" in rep.stopped
    assert counts(store) == {}


def test_ratelimit_header_stops_the_run():
    store = seeded_store()
    fake = FakeReddit(headers={"Nairobi/new/1": {"x-ratelimit-remaining": "3"}})
    rep = job(store, fake)[0].run(NOW)
    assert len(fake.gets) == 1 and "rate limit" in rep.stopped and not rep.failed
    # Only days read completely are written. The oldest post read is on 3 Dec, so 3 Dec is partial and
    # nothing is written; 2 Dec was never reached. The next run recomputes both.
    assert counts(store) == {}


def test_partial_day_is_left_for_the_next_run():
    store = seeded_store()
    # Page 1 stops early after one call at the call cap of 2 (token + page 1): 3 Dec is not complete.
    job(store, FakeReddit(), c=city(max_calls_per_run=2))[0].run(NOW)
    assert counts(store) == {}
    job(store, FakeReddit())[0].run(NOW)
    assert counts(store) == EXPECTED


def test_repeated_failures_raise_one_alert_then_reset(tmp_path):
    alerts: list = []
    for _ in range(3):
        job(seeded_store(), FakeReddit(status={"Nairobi/new/1": 500}), tmp=tmp_path, alerts=alerts)[0].run(NOW)
    assert len(alerts) == 1 and alerts[0][0] == f"reddit_counts_failing:{SOURCE}" and "3 runs" in alerts[0][2]
    state = json.loads((tmp_path / "reddit" / "reddit-nairobi-state.json").read_text())
    assert state["failures"] == 3
    job(seeded_store(), FakeReddit(), tmp=tmp_path, alerts=alerts)[0].run(NOW)
    assert json.loads((tmp_path / "reddit" / "reddit-nairobi-state.json").read_text())["failures"] == 0


def test_alert_notifies_once_per_outage_and_resolves_on_recovery(tmp_path):
    alerts: list = []
    resolved: list = []

    def run(fake):
        f = PoliteFetcher(transport=fake.get, post_transport=fake.post, optout=OptOutList(), min_interval=0.0,
                          sleep=lambda s: None)
        rc = RedditCounts(city(), seeded_store(), f, OptOutList(), env=ENV, var_dir=tmp_path,
                          alert=lambda k, sev, m: alerts.append((k, sev, m)), resolve_alert=resolved.append)
        return rc.run(NOW)

    for _ in range(6):  # outage one: runs 4 to 6 send nothing more
        run(FakeReddit(status={"Nairobi/new/1": 500}))
    assert len(alerts) == 1 and resolved == []
    run(FakeReddit())  # recovery resolves the alert
    assert resolved == [f"reddit_counts_failing:{SOURCE}"]
    for _ in range(3):  # outage two alerts again
        run(FakeReddit(status={"Nairobi/new/1": 500}))
    assert len(alerts) == 2


# ------------------------------------------------------------------ purge and takedown


def test_purge_source_removes_counts_and_they_do_not_come_back():
    store = seeded_store()
    store.ensure_sources(city(), NOW)
    job(store, FakeReddit())[0].run(NOW)
    assert counts(store)
    res = store.purge_source(SOURCE, NOW, "kill switch drill")
    assert res.target == SOURCE and counts(store) == {}
    fake = FakeReddit()
    rep = job(store, fake)[0].run(NOW)
    assert "purged" in rep.gate and fake.posts == [] and counts(store) == {}


def test_cli_purge_source_removes_counts(tmp_path, capsys):
    db = tmp_path / "d.db"
    store = Store(db)
    add_item(store, "plc_zebra", "place", "Zebra Crossing Lounge")
    store.ensure_sources(city(), NOW)
    job(store, FakeReddit())[0].run(NOW)
    assert counts(store)
    store.close()
    assert main(["purge-source", "--source", SOURCE, "--reason", "drill", "--db", str(db)]) == 0
    assert counts(Store(db)) == {}


def test_venue_takedown_removes_counts_and_keeps_it_out(tmp_path):
    store = seeded_store()
    optout = OptOutList()
    job(store, FakeReddit(), optout=optout)[0].run(NOW)
    assert ("place", "plc_zebra", "Nairobi", "2026-12-03") in counts(store)
    store.takedown(optout, NOW, reason="venue asked", requested_by="venue", venue="Zebra Crossing Lounge")
    assert not any(k[1] == "plc_zebra" for k in counts(store))
    job(store, FakeReddit(), optout=optout)[0].run(NOW)
    after = counts(store)
    assert not any(k[1] == "plc_zebra" for k in after)
    assert ("place", "plc_kipepeo", "Nairobi", "2026-12-03") in after


def test_opted_out_venue_name_is_not_counted():
    store = seeded_store()
    optout = OptOutList()
    optout.add("venues", "Kipepeo Rooftop Bar")
    job(store, FakeReddit(), optout=optout)[0].run(NOW)
    assert not any(k[1] == "plc_kipepeo" for k in counts(store))


# ------------------------------------------------------------------ matching rules


def test_matching_rules():
    def m(name):
        return make_matcher(Known("place", "plc_x", name))

    assert m("John Kamau")[1] == "looks like a person's name"
    assert m("The Social")[1] == "a generic title"
    assert m("Bar")[1] in ("name too short", "a generic title")
    assert m("Moyo")[1] == "a one-word name"
    assert m("Mary Wanjiku Kamau")[1] == "looks like a person's name"
    assert m("Sunset Jazz Picnic")[0] is not None
    assert m("Mawingu")[0] is None  # a one-word name is skipped unless allow-listed
    mw, _ = make_matcher(Known("place", "plc_x", "Mawingu"), frozenset({"mawingu"}))
    assert mw is not None and mw.exact is not None
    ms, _ = build_matchers([Known("place", "plc_m", "Mawingu"), Known("place", "plc_k", "Kipepeo Rooftop Bar")],
                           frozenset({"mawingu"}))
    assert matches(ms, "mawingu was nice") == set()
    assert matches(ms, "Mawingu was nice") == {("place", "plc_m")}
    assert matches(ms, "MawinguX") == set()
    assert matches(ms, "KIPEPEO rooftop-bar!") == {("place", "plc_k")}
    assert matches(ms, "Kipepeo Rooftop Barn") == set()


@pytest.mark.parametrize("title", ["Comedy Night", "Jazz Night", "Karaoke Night", "Quiz Night", "Sunday Brunch",
                                   "Wine Tasting", "Coffee Shop"])
def test_generic_titles_are_skipped(title):
    m, why = make_matcher(Known("event", "evt_x", title))
    assert m is None and why == "a generic title"


def test_name_shared_by_more_than_one_item_counts_for_none():
    ms, skipped = build_matchers([Known("event", "evt_1", "Sunset Jazz Picnic"), Known("event", "evt_2", "Sunset Jazz Picnic"),
                                  Known("place", "plc_k", "Kipepeo Rooftop Bar")])
    assert matches(ms, "Sunset Jazz Picnic and Kipepeo Rooftop Bar") == {("place", "plc_k")}
    assert {k.id for k, why in skipped if why == "a name shared by more than one item"} == {"evt_1", "evt_2"}


@pytest.mark.parametrize("name", ["John Kamau", "JOHN KAMAU", "john kamau", "The John Kamau"])
def test_person_names_are_skipped_in_any_case(name):
    assert make_matcher(Known("place", "plc_x", name))[1] == "looks like a person's name"


@pytest.mark.parametrize("name", ["Wanjiru's", "J. Kamau", "John-Kamau", "JOHN-KAMAU", "Kamau, John", "John Kamau."])
def test_punctuation_does_not_get_a_person_name_past_the_rules(name):
    ms, skipped = build_matchers([Known("place", "plc_x", name)])
    assert ms == [] and skipped[0][1] in ("looks like a person's name", "a one-word name")
    assert matches(ms, "My friend Wanjiru's birthday") == set()
    assert matches(ms, "my friend john kamau said hi") == set()


EVENT_TITLES = ["Salsa Night", "Open Mic Night", "Ladies Night", "Trivia Night", "Movie Night", "Game Night",
                "Reggae Night", "Afrobeats Night", "Rhumba Night", "Gospel Brunch", "Easter Brunch", "Pool Party",
                "Kids Party", "Book Club", "Live Band", "Stand Up Comedy", "Valentine's Dinner"]


@pytest.mark.parametrize("title", EVENT_TITLES)
def test_common_event_titles_are_skipped(title):
    m, why = make_matcher(Known("event", "evt_x", title))
    assert m is None and why == "a generic title"


@pytest.mark.parametrize("name", ["Kipepeo Rooftop Bar", "Java House", "Brew Bistro", "Geco Cafe", "Sarit Centre",
                                  "Pizza Inn", "The Alchemist Bar"])
def test_venue_names_still_count(name):
    ms, _ = build_matchers([Known("place", "plc_x", name)])
    assert len(ms) == 1 and matches(ms, f"lunch at {name.upper()} today") == {("place", "plc_x")}


def test_sunset_jazz_picnic_still_counts():
    ms, _ = build_matchers([Known("event", "evt_x", "Sunset Jazz Picnic")])
    assert matches(ms, "sunset jazz picnic tickets?") == {("event", "evt_x")}


def test_generic_event_title_counts_nothing_end_to_end():
    store = Store()
    add_item(store, "evt_salsa", "event", "Salsa Night", start="2026-12-06T13:00:00+00:00", venue="Somewhere Hall")
    answers = {**ANSWERS, "Nairobi/new/1": {"kind": "Listing", "data": {"after": None, "children": [
        {"kind": "t3", "data": {"id": "fakex1", "name": "t3_fakex1", "author": "made_up_user_9", "created_utc": 1796274000,
                                "subreddit": "Nairobi", "title": "salsa night tonight?", "selftext": ""}}]}}}
    rep = job(store, FakeReddit(answers))[0].run(NOW)
    assert not rep.failed and counts(store) == {}


SHORT_EVENT_TITLES = [
    "Gospel Concert", "Christmas Concert", "Reggae Concert", "Christmas Market", "Craft Market", "Farmers Market",
    "Book Fair", "Christmas Fair", "Easter Picnic", "Family Picnic", "Salsa Workshop", "Kids Workshop",
    "Afternoon Tea", "Techno Rave", "Christmas Carnival", "Singles Mixer", "Car Expo", "Jazz Fridays",
    "Karaoke Thursday", "Comedy Wednesday", "Jazz Jam", "Comedy Special",
    # numbers, days, linking words and "open mic" / "stand up" do not make a title longer
    "Christmas Market 2026", "Sunday Salsa Night", "Every Friday Jazz Jam", "Salsa on Saturdays",
    "Open Mic Poetry Night", "Stand Up Comedy Night",
    # a real two-word event is skipped too: when unsure, it is not counted
    "Zebra Festival",
]


@pytest.mark.parametrize("title", SHORT_EVENT_TITLES)
def test_short_event_titles_count_nothing(title):
    ms, skipped = build_matchers([Known("event", "evt_x", title)])
    assert ms == [] and skipped[0][1] in ("a generic title", "looks like a person's name")
    assert matches(ms, f"anyone going to {title} this weekend?") == set()


def test_an_allow_listed_one_word_name_does_not_let_a_one_word_event_count():
    ms, _ = build_matchers([Known("event", "evt_x", "Mawingu")], frozenset({"mawingu"}))
    assert ms == []


def test_a_short_name_still_counts_for_a_place():
    ms, _ = build_matchers([Known("place", "plc_x", "Craft Market")])
    assert matches(ms, "meet at the craft market") == {("place", "plc_x")}


@pytest.mark.parametrize("title, text", [("Gospel Concert", "gospel concert tonight?"),
                                         ("Christmas Market", "anyone going to a christmas market this weekend?"),
                                         ("Afternoon Tea", "where to get afternoon tea?")])
def test_short_event_title_counts_nothing_end_to_end(title, text):
    store = Store()
    add_item(store, "evt_x", "event", title, start="2026-12-06T13:00:00+00:00", venue="Somewhere Hall")
    answers = {**ANSWERS, "Nairobi/new/1": {"kind": "Listing", "data": {"after": None, "children": [
        {"kind": "t3", "data": {"id": "fakex2", "name": "t3_fakex2", "author": "made_up_user_9", "created_utc": 1796274000,
                                "subreddit": "Nairobi", "title": text, "selftext": ""}}]}}}
    rep = job(store, FakeReddit(answers))[0].run(NOW)
    assert not rep.failed and counts(store) == {}


@pytest.mark.parametrize("name", ["Wanjiru", "Mwangi", "Ochieng"])
def test_one_word_names_are_skipped_unless_allow_listed(name):
    ms, skipped = build_matchers([Known("place", "plc_x", name)])
    assert ms == [] and skipped[0][1] == "a one-word name"
    assert matches(ms, f"My friend {name} said hi") == set()
    ok, _ = build_matchers([Known("place", "plc_x", name)], frozenset({name.lower()}))
    assert matches(ok, f"Lunch at {name} was good") == {("place", "plc_x")}


# ------------------------------------------------------------------ the fetcher's Reddit rules


def test_fetcher_reddit_rules():
    fake = FakeReddit()
    f = PoliteFetcher(transport=fake.get, post_transport=fake.post, min_interval=0.0, sleep=lambda s: None)
    # Pages and .json page addresses are never read; the API host needs a token.
    for url in ("https://www.reddit.com/r/Nairobi/new.json", "https://old.reddit.com/r/Kenya/",
                "https://oauth.reddit.com/r/Nairobi/new", "https://redd.it/abc"):
        with pytest.raises(Blocked):
            f.get(url)
    # A form POST only to the exact token address, with credentials.
    with pytest.raises(Blocked):
        f.post("https://www.reddit.com/api/v1/access_token", headers={}, form_body={"grant_type": "client_credentials"})
    with pytest.raises(Blocked):
        f.post("https://www.reddit.com/api/login", headers={"Authorization": "Basic x"}, form_body={"user": "x"})
    with pytest.raises(Blocked):
        f.post("https://www.reddit.com/api/v1/access_token", headers={"Authorization": "Basic x"},
               json_body={"grant_type": "client_credentials"})
    assert fake.gets == [] and fake.posts == []


def test_not_in_the_nightly_loop():
    c = city()  # even switched on and approved
    from discovery.schedule import NOT_CRAWLED

    assert "reddit_counts" in NOT_CRAWLED
    assert all(s.adapter != "reddit_counts" for s in c.select("all"))
    # If an event run ever reached it, the registered guard reads nothing and creates nothing.
    from discovery.adapters import REGISTRY, AdapterContext

    fake = FakeReddit()
    f = PoliteFetcher(transport=fake.get, post_transport=fake.post, min_interval=0.0, sleep=lambda s: None)
    res = REGISTRY["reddit_counts"](c.source(SOURCE), AdapterContext(city=c, fetcher=f, optout=OptOutList(), now=NOW,
                                                                     data_dir=Path("."))).collect()
    assert res.items == [] and res.errors and fake.gets == [] and fake.posts == []


# ------------------------------------------------------------------ Postgres (the batched server gate)


@pytest.mark.postgres
def test_postgres_rerun_and_purge():
    from conftest import PG_URL, _pg_store

    if not PG_URL:
        pytest.skip("set DISCOVERY_TEST_DATABASE_URL to run on Postgres")
    store = _pg_store()
    try:
        c = city()
        store.ensure_sources(c, NOW)
        ref = store.db.execute(
            """insert into sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
               values (?, 'feed', 'test', 'discovery:reddit:nairobi', 2, 0.5, 'public_page')
               on conflict (key) do update set name = excluded.name returning id""", (SOURCE,)).fetchone()[0]
        for iid, kind, title, start in (("plc_zebra", "place", "Zebra Crossing Lounge", None),
                                        ("plc_kipepeo", "place", "Kipepeo Rooftop Bar", None),
                                        ("plc_mawingu", "place", "Mawingu", None),
                                        ("evt_picnic", "event", "Sunset Jazz Picnic", "2026-12-06T13:00:00+00:00")):
            store.db.execute(
                """insert into discovery_items (id, kind, title, category, start_at, status, confidence, decision, visibility,
                     payload, first_seen, last_checked) values (?, ?, ?, 'nightlife', ?, 'scheduled', 0.9, 'publish', 'live',
                     '{}', ?, ?)""", (iid, kind, title, start, NOW.isoformat(), NOW.isoformat()))
        for _ in range(2):
            job(store, FakeReddit(), source_ref=lambda: str(ref))[0].run(NOW)
        assert counts(store) == EXPECTED
        store.purge_source(SOURCE, NOW, "drill")
        assert counts(store) == {}
    finally:
        store.db.raw.rollback()
        store.db.close()


# ------------------------------------------------------------------ deploy script


def test_deploy_print_shows_hourly_line_and_installs_nothing():
    script = Path(__file__).resolve().parents[1] / "deploy" / "reddit-counts.sh"
    out = subprocess.run(["bash", str(script), "nairobi", "--print"], capture_output=True, text=True, check=True).stdout
    assert out.startswith("17 * * * * bash ") and out.strip().endswith("deploy/reddit-counts.sh nairobi")
    assert "crontab" not in script.read_text().replace("# ", "").split("set -euo")[1]
