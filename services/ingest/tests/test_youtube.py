"""YouTube trend counts (pdytb): no database, no key, no network. Every transport here is fake."""

from __future__ import annotations

import json
import urllib.parse
from datetime import UTC, date, datetime, timedelta

import pytest

from tonightly_ingest import youtube as yt
from tonightly_ingest.areas import AREAS

NAIROBI = AREAS["nairobi"]
NOW = datetime(2026, 12, 9, 9, 0, tzinfo=UTC)
KEY = "AIzaFAKEKEY-not-real-0123456789"
ENV = {yt.KEY_VAR: KEY}
SRC = "00000000-0000-4000-8000-0000000000aa"
PLACE_WORDS = ["westlands", "kilimani", "nairobi", "nbi", "nai", "kenya", "karen", "lavington"]


def place(pid: str, name: str, **kw) -> yt.Item:
    base = dict(kind="place", id=pid, name=name, category="drinks", lat=-1.27, lng=36.81)
    return yt.Item(**{**base, **kw})


def event(eid: str, name: str, hours: float, **kw) -> yt.Item:
    base = dict(kind="event", id=eid, name=name, category="events", lat=-1.29, lng=36.82, status="scheduled",
                starts_at=NOW + timedelta(hours=hours), venue="Kifaru Lounge")  # an event has a known venue
    return yt.Item(**{**base, **kw})


class FakeDb:
    def __init__(self, items=(), paused=False, opted_out=False, today=(0, 0)):
        self.src = yt.SourceState(id=SRC, paused=paused, opted_out=opted_out)
        self.items = list(items)
        self.today = today
        self.saved: list[yt.CountRow] = []
        self.calls: list[tuple[date, str, int]] = []
        self.expired_deleted = 0
        self.blocked_deleted = 0
        self.taken: list[tuple] = []
        self.commits = 0

    def ensure_source(self):
        return self.src

    def delete_expired(self, now):
        self.expired_deleted += 1
        return 2

    def delete_blocked(self):
        self.blocked_deleted += 1
        return 4

    def place_words(self, area):
        return PLACE_WORDS

    def candidates(self, bbox, now, cap):
        return list(self.items)

    def calls_today(self, day):
        return self.today

    def record_call(self, day, method, units):
        self.calls.append((day, method, units))

    def save(self, rows):
        self.saved.extend(rows)
        return len(rows)

    def commit(self):
        self.commits += 1

    def takedown(self, kind, item_id, request_id):
        self.taken.append((kind, item_id, request_id))
        return 3

    def status(self, day):
        return {"source": "paused", "rows": 0, "optouts": 0, "search": 1, "units": 2}


def fail_transport(url, headers, timeout):
    raise AssertionError(f"no request may be made, got {url}")


def search_body(titles: list[tuple[str, str]], extra: bool = True) -> bytes:
    items = []
    for vid, title in titles:
        it = {"id": {"kind": "youtube#video", "videoId": vid}, "snippet": {"title": title}}
        if extra:  # what a careless API answer could carry anyway: never read
            it["snippet"].update({"channelTitle": "Jane Wanjiku Vlogs", "channelId": "UCpersonchannel",
                                  "description": "by Jane", "thumbnails": {"default": {"url": "https://i.ytimg.com/x.jpg"}}})
        items.append(it)
    return json.dumps({"items": items, "pageInfo": {"totalResults": 999}}).encode()


def videos_body(views: dict[str, int]) -> bytes:
    items = [{"id": v, "statistics": {"viewCount": str(n), "likeCount": "5"},
              "snippet": {"channelTitle": "Jane Wanjiku Vlogs"}} for v, n in views.items()]
    return json.dumps({"items": items}).encode()


class Script:
    """A transport that answers from a list and records every request."""

    def __init__(self, answers):
        self.answers = list(answers)
        self.requests: list[tuple[str, dict]] = []

    def __call__(self, url, headers, timeout):
        self.requests.append((url, dict(headers)))
        if not self.answers:
            raise AssertionError("more requests than expected")
        a = self.answers.pop(0)
        return a if isinstance(a, yt.Response) else yt.Response(200, a)


def run(db, transport, *, limit=20, dry_run=False, env=ENV, sleeps=None):
    lines: list[str] = []
    rc = yt.cmd_run(db, area="nairobi", limit=limit, dry_run=dry_run, env=env, transport=transport,
                    sleep=(sleeps.append if sleeps is not None else (lambda s: None)), now=NOW, log=lines.append)
    return rc, lines


@pytest.fixture()
def allowed(monkeypatch):
    """Tests only: the verdict constant set to allowed, so the rest of the job can be tested."""
    monkeypatch.setattr(yt, "VERDICT", "allowed")


# Verdict, switch and key: no request ---------------------------------------------------------------


def test_shipped_verdict_is_forbidden_and_not_settable():
    assert yt.VERDICT == "forbidden"
    src = open(yt.__file__, encoding="utf-8").read()
    assert "os.environ" not in src.split("def main")[0]  # nothing above main reads the environment
    assert "--verdict" not in src and "getenv" not in src


def test_forbidden_verdict_makes_no_request_and_writes_nothing():
    db = FakeDb([place("p1", "Alchemist Bar Westlands")])
    rc, lines = run(db, fail_transport)
    assert rc == 0 and db.saved == [] and db.calls == []
    assert db.expired_deleted == 1  # expired rows still go
    assert any("Waiting on YouTube's terms" in line and "forbidden" in line for line in lines)


@pytest.mark.parametrize("state,expect", [
    (dict(paused=True), "paused"),
    (dict(opted_out=True), "opted out"),
])
def test_paused_or_opted_out_makes_no_request(allowed, state, expect):
    db = FakeDb([place("p1", "Alchemist Bar Westlands")], **state)
    rc, lines = run(db, fail_transport)
    assert rc == 0 and db.saved == [] and db.calls == []
    assert db.expired_deleted == 1
    assert any(expect in line for line in lines)


@pytest.mark.parametrize("env", [{}, {yt.KEY_VAR: ""}, {yt.KEY_VAR: "   "}])
def test_no_key_makes_no_request(allowed, env):
    db = FakeDb([place("p1", "Alchemist Bar Westlands")])
    rc, lines = run(db, fail_transport, env=env)
    assert rc == 0 and db.saved == [] and db.calls == []
    assert any("Waiting on a key" in line for line in lines)


def test_dry_run_makes_no_request(allowed):
    db = FakeDb([place("p1", "Alchemist Bar Westlands")])
    rc, lines = run(db, fail_transport, dry_run=True)
    assert rc == 0 and db.saved == [] and db.calls == []
    assert any("Alchemist Bar Westlands nairobi" in line for line in lines)


# Budget and errors ---------------------------------------------------------------------------------


def test_budget_is_counted_before_each_call_and_never_passed(allowed):
    items = [place(f"p{i:02}", f"Kifaru Lounge {i}") for i in range(30)]
    db = FakeDb(items, today=(75, 0))
    t = Script([search_body([]) for _ in range(30)])
    seen_before: list[int] = []
    orig = db.record_call

    def record(day, method, units):
        seen_before.append(len(t.requests))
        orig(day, method, units)

    db.record_call = record
    rc, lines = run(db, t)
    assert rc == 0
    assert len(t.requests) == 5  # 80 a day, 75 used
    assert seen_before == [0, 1, 2, 3, 4]  # each call recorded before it was made
    assert any("Budget used up" in line for line in lines)
    assert len(db.saved) == 5


def test_per_run_budget_and_limit(allowed):
    items = [place(f"p{i:02}", f"Kifaru Lounge {i}") for i in range(40)]
    db = FakeDb(items)
    t = Script([search_body([]) for _ in range(40)])
    rc, _ = run(db, t, limit=500)
    assert rc == 0 and len(t.requests) == yt.SEARCH_PER_RUN


def test_units_budget():
    b = yt.Budget(units_today=yt.UNITS_PER_DAY - 1)
    b.charge("videos.list")
    with pytest.raises(yt.BudgetSpent):
        b.charge("videos.list")
    assert b.units_today == yt.UNITS_PER_DAY


def err(status: int, reason: str = "", message: str = "") -> yt.Response:
    return yt.Response(status, json.dumps({"error": {"code": status, "message": message,
                                                     "errors": [{"reason": reason, "message": message}]}}).encode())


@pytest.mark.parametrize("answer", [
    err(403, "quotaExceeded", "The request cannot be completed because you have exceeded your quota."),
    err(403, "forbidden"),
    err(403, "rateLimitExceeded"),
    err(401, "unauthorized"),
    err(400, "keyInvalid", f"API key not valid: {KEY}"),
])
def test_quota_401_403_stop_the_run_at_once(allowed, answer):
    db = FakeDb([place("p1", "Kifaru Lounge"), place("p2", "Simba Grill Karen")])
    t = Script([answer])
    sleeps: list[float] = []
    rc, lines = run(db, t, sleeps=sleeps)
    assert rc == yt.EXIT_STOPPED
    assert len(t.requests) == 1 and sleeps == []
    assert db.saved == []
    assert all(KEY not in line for line in lines)


def test_429_and_5xx_back_off_then_go_on(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
    t = Script([err(429), err(503), search_body([("vid000001", "Kifaru Lounge Westlands night")]),
                videos_body({"vid000001": 120})])
    sleeps: list[float] = []
    rc, _ = run(db, t, sleeps=sleeps)
    assert rc == 0
    assert sleeps == [2.0, yt.PAUSE_S, 4.0, yt.PAUSE_S, yt.PAUSE_S]
    assert [(r.video_count, r.view_total) for r in db.saved] == [(1, 120)]


def test_retries_run_out_and_stop(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge")])
    t = Script([err(500), err(502), yt.Response(0), err(504)])
    sleeps: list[float] = []
    rc, lines = run(db, t, sleeps=sleeps)
    assert rc == yt.EXIT_STOPPED and len(t.requests) == 4
    assert sleeps == [2.0, yt.PAUSE_S, 4.0, yt.PAUSE_S, 8.0, yt.PAUSE_S]


def test_one_request_at_a_time_with_a_fixed_pause(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge"), place("p2", "Simba Grill")])
    t = Script([search_body([]), search_body([])])
    sleeps: list[float] = []
    run(db, t, sleeps=sleeps)
    assert sleeps == [yt.PAUSE_S]


# Requests: official API, counting fields, key in a header -------------------------------------------


def test_requests_ask_only_for_counting_fields_and_keep_the_key_out_of_urls(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
    t = Script([search_body([("vid000001", "Kifaru Lounge Westlands")]), videos_body({"vid000001": 7})])
    run(db, t)
    assert len(t.requests) == 2
    for url, headers in t.requests:
        assert url.startswith(yt.API_BASE + "/")
        assert "youtube.com/" not in url.replace("youtube.googleapis.com", "")
        assert KEY not in url and "key=" not in url
        assert headers["X-goog-api-key"] == KEY
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
        fields = q["fields"][0].lower()
        for barred in yt.BARRED_FIELDS:
            assert barred not in fields
        assert q["part"][0] in ("snippet", "statistics")
    search_q = urllib.parse.parse_qs(urllib.parse.urlsplit(t.requests[0][0]).query)
    assert search_q["type"] == ["video"] and search_q["regionCode"] == ["KE"]
    assert search_q["publishedAfter"] == ["2026-12-02T09:00:00Z"]


def test_key_in_url_params_is_refused():
    c = yt.Client(key=KEY, transport=fail_transport, budget=yt.Budget())
    with pytest.raises(ValueError):
        c._get("search.list", "search", {"key": KEY})


def test_real_transport_refuses_other_hosts():
    for url in ("https://www.youtube.com/results?search_query=x", "https://example.org/youtube/v3/search"):
        with pytest.raises(ValueError):
            yt.urllib_transport(url, {}, 1)


def test_no_channel_author_title_description_or_key_reaches_a_row_or_a_log(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
    title = "Kifaru Lounge Westlands with Jane Wanjiku"
    t = Script([search_body([("vid000001", title), ("vid000002", "Totally unrelated")]),
                videos_body({"vid000001": 50})])
    rc, lines = run(db, t)
    assert rc == 0 and len(db.saved) == 1
    stored = json.dumps([r.__dict__ for r in db.saved], default=str) + "\n".join(lines)
    for secret in (KEY, title, "Jane", "Wanjiku", "UCpersonchannel", "ytimg", "vid000001", "Totally unrelated"):
        assert secret not in stored


# Matching and picking ------------------------------------------------------------------------------


@pytest.mark.parametrize("title,name,ok", [
    ("Night out at Kifaru Lounge Westlands!", "Kifaru Lounge", True),
    ("K1 Klubhouse Nairobi party", "K1 Klubhouse", True),
    ("K1Klubhouse vibes Nairobi", "K1 Klubhouse", True),
    ("The Alchemist Bar Westlands vlog", "Alchemist Bar", True),
    ("Alchemist Restaurant Westlands", "Alchemist Bar", False),  # a different type word straight after
    ("Kifaru wildlife documentary", "Kifaru Lounge", False),  # "lounge" is generic: one-word core, no place word
    ("Java House", "Java House", True),
    ("Javahouse review", "Java House", True),
    ("House music mix", "Java House", False),
    ("Simba Grill review", "Simba Grill", False),  # one-word core, no area or city word
    ("Simba Grill Karen review", "Simba Grill", True),
    ("Simba Karen", "Simba", True),
    ("Lion king Nairobi", "Simba", False),
    ("Nairobi best bars", "Nairobi Bar", False),  # the only place word is the name itself
    ("", "Kifaru Lounge", False),
])
def test_title_names_item(title, name, ok):
    assert yt.title_names_item(title, name, PLACE_WORDS) is ok


@pytest.mark.parametrize("name,performers,person", [
    ("Kifaru Lounge", (), False),
    ("Mama Oliech", (), True),
    ("Mama Oliech Restaurant", (), False),
    ("John Kamau", (), True),
    ("Wanjiku's", (), True),
    ("DJ Kalonje", (), True),
    ("Sauti Sol live at Carnivore", ("Sauti Sol",), True),
    ("Blankets and Wine", (), False),
    ("Grace", (), True),
    ("", (), True),
])
def test_names_that_could_be_people_are_not_searched(name, performers, person):
    assert yt.looks_like_person(name, performers) is person


def test_event_words_are_not_venue_evidence():
    assert yt.looks_like_person("DJ Kalonje Live") is True
    assert yt.looks_like_person("DJ Kalonje Concert Night") is True
    assert yt.looks_like_person("Wanjiku's Party") is True
    assert yt.EVENT_WORDS >= {"live", "concert", "show", "tour", "party", "night", "nights", "fest", "festival",
                              "experience", "edition"}
    assert not yt.EVENT_WORDS & yt.EVENT_PLACE_WORDS


PERSON_EVENTS = [  # (title, venue): the review's own six titles, then the older three
    ("Bien Live at Kiza Lounge", "Kiza Lounge"),
    ("Nviiri Live at Carnivore", "Carnivore"),
    ("Nyashinski Live at Alchemist Bar", "Alchemist Bar"),
    ("Otile Brown Album Launch at Kiza", "Kiza"),
    ("DJ Kalonje Live at Kiza Lounge", "Kiza Lounge"),
    ("Mejja Birthday Bash Club Edition", "Club"),
    ("DJ Kalonje Live", "Kifaru Lounge"),
    ("Nviiri the Storyteller Live in Concert", "Kifaru Lounge"),
    ("Bensoul Album Launch Party", "Kifaru Lounge"),
]


@pytest.mark.parametrize("title,venue", PERSON_EVENTS)
def test_events_with_a_name_left_in_the_title_are_not_searched(title, venue, allowed):
    ev = event("e-x", title, 5, venue=venue)
    assert yt.why_not(ev, NAIROBI, NOW) == "event title names no place"
    assert yt.pick([ev], NAIROBI, 5, NOW) == []
    db = FakeDb([ev])
    rc, lines = run(db, fail_transport)  # a request would fail the test
    assert rc == 0 and db.saved == []
    assert any("Skipped 1 candidates: event title names no place" in line for line in lines)
    assert not any(w in line for line in lines for w in ("Kalonje", "Nviiri", "Bensoul", "Bien", "Mejja", "Otile"))


@pytest.mark.parametrize("title,venue", [
    ("Kifaru Lounge Jazz Night", "Kifaru Lounge"),
    ("Jazz Night at Kifaru Lounge", "Kifaru Lounge"),
    ("Live at Carnivore", "Carnivore"),
    ("The Carnivore Party", "Carnivore"),
    ("Alchemist Bar Live", "Alchemist Bar"),
    ("Alchemist Live", "Alchemist Bar"),
])
def test_event_whose_title_is_only_its_venue_is_searched(title, venue):
    assert yt.why_not(event("e1", title, 5, venue=venue), NAIROBI, NOW) is None


@pytest.mark.parametrize("title,venue", [
    ("Jazz Night at Kifaru Lounge", ""),  # no linked place: no known venue
    ("Kifaru Lounge Party", "Carnivore"),  # a venue that is not in the title
    ("Bensoul Live", "Live"),  # a venue that is only an event word
    ("Bensoul and Friends", "The"),  # a venue that is only a filler word
    ("Mama Oliech Night", "Mama Oliech"),  # a venue name that could be a person's
    ("Mama Oliech Restaurant Night", "Mama Oliech"),
])
def test_event_with_no_known_or_person_like_venue_is_not_searched(title, venue):
    assert yt.why_not(event("e1", title, 5, venue=venue), NAIROBI, NOW) == "event title names no place"


def test_event_with_a_listed_performer_is_not_searched():
    ev = event("e1", "Kifaru Lounge Night", 5, performers=("Kifaru Lounge",))
    assert yt.why_not(ev, NAIROBI, NOW) == "could be a person's name"


def test_pick_skips_removed_held_opted_out_and_others():
    items = [
        place("p-ok", "Kifaru Lounge"),
        place("p-removed", "Removed Bar", listing_status="removed", removed=True),
        place("p-hidden", "Hidden Bar", listing_status="hidden"),
        place("p-held", "Held Bar", held=True),
        place("p-opt", "Optout Bar", opted_out=True),
        place("p-closed", "Closed Bar", status="closed_permanently"),
        place("p-office", "Some Office Bar", category="business"),
        place("p-far", "Mombasa Bar", lat=-4.04, lng=39.66),
        place("p-nowhere", "Nowhere Bar", lat=None, lng=None),
        place("p-person", "John Kamau"),
        event("e-past", "Old Party at Kifaru Lounge", -2),
        event("e-far", "Later Party at Kifaru Lounge", 24 * 30),
        event("e-cancel", "Cancelled Party at Kifaru Lounge", 5, status="cancelled"),
        event("e-held", "Held Party at Kifaru Lounge", 5, held=True),
        event("e-opt", "Optout Party at Kifaru Lounge", 5, opted_out=True),
    ]
    assert [i.id for i in yt.pick(items, NAIROBI, 50, NOW)] == ["p-ok"]


def test_pick_order_events_soonest_then_places_longest_unread():
    items = [
        place("p-b", "Bravo Bar", last_read=NOW - timedelta(days=1)),
        place("p-a", "Alpha Bar", last_read=NOW - timedelta(days=5)),
        place("p-new2", "Echo Bar"),
        place("p-new1", "Delta Bar"),
        event("e-2", "Party at Kifaru Lounge", 48),
        event("e-1", "Kifaru Lounge Party", 3),
    ]
    assert [i.id for i in yt.pick(items, NAIROBI, 10, NOW)] == ["e-1", "e-2", "p-new1", "p-new2", "p-a", "p-b"]
    assert [i.id for i in yt.pick(items, NAIROBI, 3, NOW)] == ["e-1", "e-2", "p-new1"]


def test_removed_held_opted_out_items_are_never_searched_in_a_run(allowed):
    db = FakeDb([place("p-held", "Held Lounge Westlands", held=True),
                 place("p-opt", "Optout Lounge Westlands", opted_out=True),
                 place("p-gone", "Gone Lounge Westlands", removed=True, listing_status="removed")])
    rc, _ = run(db, fail_transport)
    assert rc == 0 and db.saved == []


@pytest.mark.parametrize("paused,opted_out", [(True, False), (False, True), (False, False)])
def test_every_run_deletes_blocked_counts_even_while_forbidden_and_paused(paused, opted_out):
    # The shipped verdict is forbidden: no request, but the blocked-item delete still runs and is committed.
    assert yt.VERDICT == "forbidden"
    db = FakeDb([], paused=paused, opted_out=opted_out)
    rc, lines = run(db, fail_transport)
    assert rc == 0 and db.blocked_deleted == 1 and db.expired_deleted == 1 and db.commits >= 1
    assert any("removed, held or opted-out items deleted: 4" in line for line in lines)


def test_blocked_delete_runs_before_the_verdict_and_the_dry_run():
    order: list[str] = []

    class Spy(FakeDb):
        def delete_blocked(self):
            order.append("blocked")
            return super().delete_blocked()

        def commit(self):
            order.append("commit")
            super().commit()

    db = Spy([])
    run(db, fail_transport, dry_run=True)
    assert order[:2] == ["blocked", "commit"]


# Rows ----------------------------------------------------------------------------------------------


def test_row_shape(allowed):
    db = FakeDb([event("e1", "Kifaru Lounge Jazz Night", 30), place("p1", "Simba Grill Karen")])
    t = Script([
        search_body([("vid000001", "Kifaru Lounge Jazz Night Nairobi"), ("vid000002", "kifaru lounge jazz night!"),
                     ("vid000003", "Jazz in Nairobi")]),
        videos_body({"vid000001": 100, "vid000002": 23}),
        search_body([]),
    ])
    rc, _ = run(db, t)
    assert rc == 0
    ev, pl = db.saved
    assert (ev.kind, ev.item_id, ev.source_id, ev.video_count, ev.view_total) == ("event", "e1", SRC, 2, 123)
    assert ev.api_method == "search.list+videos.list" and ev.query == "Kifaru Lounge Jazz Night nairobi"
    assert ev.fetched_at == NOW and ev.day == date(2026, 12, 9)
    assert timedelta(0) < ev.expires_at - ev.fetched_at <= timedelta(days=30)
    assert (pl.video_count, pl.view_total, pl.api_method) == (0, 0, "search.list")


def test_rerun_same_day_gives_the_same_row_key(allowed):
    def once():
        db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
        run(db, Script([search_body([])]))
        r = db.saved[0]
        return (r.kind, r.item_id, r.day, r.source_id)

    assert once() == once()


def test_day_is_the_nairobi_day():
    late = datetime(2026, 12, 9, 22, 30, tzinfo=UTC)  # 01:30 on the 10th in Nairobi
    row = yt.shape_row(place("p1", "Kifaru Lounge"), SRC, "q", {}, True, late)
    assert row.day == date(2026, 12, 10)


def test_video_missing_from_videos_list_is_not_counted(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
    t = Script([search_body([("vid000001", "Kifaru Lounge Westlands"), ("vid000002", "Kifaru Lounge Westlands 2")]),
                videos_body({"vid000001": 9})])
    run(db, t)
    assert (db.saved[0].video_count, db.saved[0].view_total) == (1, 9)


def test_source_stopped_during_run_stores_nothing(allowed):
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])

    def stopped(rows):
        raise yt.SourceStopped("Source youtube_data_api was paused or opted out during the run.")

    db.save = stopped
    rc, lines = run(db, Script([search_body([])]))
    assert rc == 0 and any("Nothing was stored" in line for line in lines)


# Commands ------------------------------------------------------------------------------------------


def test_takedown_command():
    db = FakeDb()
    lines: list[str] = []
    pid = "11111111-2222-4333-8444-555555555555"
    req = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    rc = yt.main(["takedown", "--place", pid, "--request", req], env={}, connect=lambda: db, log=lines.append)
    assert rc == 0 and db.taken == [("place", pid, req)] and db.commits == 1
    with pytest.raises(SystemExit):
        yt.main(["takedown", "--place", "not-a-uuid"], env={}, connect=lambda: db, log=lines.append)


def test_status_never_prints_the_key():
    lines: list[str] = []
    rc = yt.main(["status"], env=ENV, connect=FakeDb, log=lines.append, now=NOW)
    assert rc == 0 and KEY not in "\n".join(lines)
    assert any("Key YOUTUBE_API_KEY: set" in line for line in lines)
    assert any("Verdict: forbidden" in line for line in lines)


def test_main_run_with_shipped_verdict_makes_no_request():
    db = FakeDb([place("p1", "Kifaru Lounge Westlands")])
    lines: list[str] = []
    rc = yt.main(["run", "--area", "nairobi"], env=ENV, transport=fail_transport, connect=lambda: db,
                 log=lines.append, now=NOW)
    assert rc == 0 and db.saved == [] and db.calls == []
