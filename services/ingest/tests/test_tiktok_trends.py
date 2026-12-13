"""TikTok trend counts: the gates, the client's stops, the matcher and row shaping. No network, no database.
All trend data here is made up."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import pytest

from tonightly_ingest import tiktok_trends as tt
from tonightly_ingest.tiktok_trends_client import (
    HEADERS,
    Client,
    GaveUp,
    Response,
    Stop,
    check_headers,
    no_public_route,
)
from tonightly_ingest.tiktok_trends_db import SourceState
from tonightly_ingest.tiktok_trends_match import (
    MatchReport,
    Target,
    hashtag_key,
    match_items,
    may_be_person,
    name_keys,
    shape_rows,
    to_item,
)

NOW = datetime(2026, 12, 8, 18, 0, tzinfo=UTC)
PAGE = "https://ads.tiktok.com/business/creativecenter/test-page"
ROBOTS_OK = Response(200, "https://ads.tiktok.com/robots.txt", {}, "User-agent: *\nAllow: /\n")
LIVE = SourceState(id="00000000-0000-4000-8000-00000000c0c0", key="tiktok_creative_center", paused=False,
                   opted_out=False)
ALLOW = tt.Verdict(terms="allowed", public_data="yes")

PLACE = Target("place", "00000000-0000-4000-8000-0000000000a1", "Example Rooftop Lounge")
EVENT = Target("event", "00000000-0000-4000-8000-0000000000e1", "Made Up Jazz Night",
               starts_at=NOW + timedelta(days=3), people=("Alex Example",))


def failing_transport(url, headers):  # noqa: ANN001
    raise AssertionError(f"no request may be made, got {url}")


class Recorder:
    """A transport that answers from a script and records what was sent."""

    def __init__(self, *responses: Response):
        self.responses = list(responses)
        self.calls: list[tuple[str, dict]] = []

    def __call__(self, url, headers):  # noqa: ANN001
        self.calls.append((url, dict(headers)))
        if not self.responses:
            raise AssertionError("unexpected extra request")
        return self.responses.pop(0)


def page_ok(body: str = "<html>trends</html>") -> Response:
    return Response(200, PAGE, {}, body)


def made_up_items():
    return [
        {"hashtag": "#ExampleRooftopLounge", "posts": 420, "rank": 3, "country": "KE",
         "creator": "someone_real", "handle": "@someone", "sound_artist": "An Artist",
         "video_url": "https://example.invalid/v/1", "avatar": "https://example.invalid/a.png"},
        {"hashtag": "#madeupjazznightnairobi", "posts": 90, "rank": 12, "country": "KE"},
        {"hashtag": "#somebodysname", "posts": 9999, "rank": 1, "country": "KE", "creator": "x"},
        {"hashtag": "#alexexample", "posts": 500, "rank": 2, "country": "KE"},
        {"hashtag": "#examplerooftoplounge", "posts": 1, "rank": 40, "country": "UG"},
    ]


def run(**kw):
    logs: list[str] = []
    writes: list[list] = []
    defaults = dict(
        source=LIVE, verdict=ALLOW, transport=failing_transport, parser=lambda p: made_up_items(),
        load_targets=lambda: [PLACE, EVENT], write=lambda rows: writes.append(rows) or len(rows),
        pages=[PAGE], now=lambda: NOW, sleep=lambda s: None, log=logs.append,
    )
    defaults.update(kw)
    res = tt.run_job(**defaults)
    return res, logs, writes


# --- The gates: no request, nothing written -------------------------------------------------------

def test_shipped_verdict_forbids_and_has_no_override():
    v = tt.Verdict()
    assert v.terms == "forbidden" and v.public_data == "no"
    assert not v.allows()
    assert tt.TERMS_VERDICT == "forbidden" and tt.PUBLIC_DATA == "no"


@pytest.mark.parametrize("verdict", [
    tt.Verdict(), tt.Verdict("allowed", "no"), tt.Verdict("allowed", "unknown"),
    tt.Verdict("not checked", "yes"), tt.Verdict("forbidden", "yes"),
])
def test_verdict_not_allowed_makes_no_request(verdict):
    res, logs, writes = run(verdict=verdict)
    assert res.code == 0 and res.requests == 0 and writes == []
    assert "No request made" in logs[0]


@pytest.mark.parametrize("src", [
    SourceState(LIVE.id, LIVE.key, paused=True, opted_out=False),
    SourceState(LIVE.id, LIVE.key, paused=False, opted_out=True),
    SourceState(LIVE.id, LIVE.key, paused=False, opted_out=False, market_on=False),
])
def test_switched_off_source_makes_no_request(src):
    res, logs, writes = run(source=src)
    assert res.requests == 0 and writes == []
    assert "nothing written" in logs[0]


def test_env_cannot_override_verdict(monkeypatch):
    for k in ("TIKTOK_TRENDS_ALLOW", "TERMS_VERDICT", "PUBLIC_DATA", "FORCE"):
        monkeypatch.setenv(k, "allowed")
    assert not tt.Verdict().allows()


def test_main_run_without_database_makes_no_request(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(tt, "urllib_transport", failing_transport)
    with pytest.raises(SystemExit):
        tt.main(["run"])


def test_default_parser_is_no_public_route():
    t = Recorder(ROBOTS_OK, page_ok())
    res, logs, writes = run(transport=t, parser=no_public_route)
    assert res.code == 0 and writes == [] and "no public route" in logs[-1]


# --- The client ------------------------------------------------------------------------------------

def test_robots_disallow_stops_before_page():
    t = Recorder(Response(200, "", {}, "User-agent: *\nDisallow: /business/\n"))
    res, logs, writes = run(transport=t)
    assert res.code == 2 and len(t.calls) == 1 and t.calls[0][0].endswith("/robots.txt")
    assert writes == []


def test_robots_403_means_disallow_all():
    t = Recorder(Response(403, "", {}, ""))
    res, _, writes = run(transport=t)
    assert res.code == 2 and len(t.calls) == 1 and writes == []


@pytest.mark.parametrize("resp", [
    Response(401, PAGE, {}, ""),
    Response(403, PAGE, {}, ""),
    Response(302, PAGE, {"Location": "https://www.tiktok.com/login?redirect=x"}, ""),
    Response(301, PAGE, {"Location": "https://ads.tiktok.com/somewhere/else"}, ""),
    Response(200, PAGE, {}, "<html><div id='captcha-verify'>Verify you are human</div></html>"),
    Response(200, PAGE, {}, "<html>Access Denied</html>"),
])
def test_site_refusals_stop_the_run(resp):
    t = Recorder(ROBOTS_OK, resp)
    res, logs, writes = run(transport=t)
    assert res.code == 2 and writes == [] and len(t.calls) == 2
    assert "Stopped by the site" in logs[-1]


def test_login_redirect_is_named():
    t = Recorder(ROBOTS_OK, Response(302, PAGE, {"Location": "https://ads.tiktok.com/i18n/login/"}, ""))
    res, logs, _ = run(transport=t)
    assert "login" in logs[-1]


def test_429_backs_off_then_succeeds():
    sleeps: list[float] = []
    t = Recorder(ROBOTS_OK, Response(429, PAGE, {"Retry-After": "90"}, ""), Response(503, PAGE, {}, ""), page_ok())
    res, _, writes = run(transport=t, sleep=sleeps.append)
    assert res.code == 0 and len(writes) == 1
    assert 90.0 in sleeps and 120.0 in sleeps  # Retry-After honoured, then the next back-off step


def test_429_forever_gives_up():
    t = Recorder(ROBOTS_OK, *[Response(429, PAGE, {}, "")] * 4)
    res, _, writes = run(transport=t)
    assert res.code == 1 and writes == [] and len(t.calls) == 5


def test_page_cap_holds():
    c = Client(Recorder(ROBOTS_OK, page_ok(), page_ok()), sleep=lambda s: None, max_pages=2)
    c.page(PAGE)
    c.page(PAGE)
    with pytest.raises(Stop):
        c.page(PAGE)


def test_run_never_asks_for_more_than_max_pages():
    t = Recorder(ROBOTS_OK, *[page_ok()] * tt.MAX_PAGES)
    res, _, _ = run(transport=t, pages=[PAGE] * (tt.MAX_PAGES + 4))
    assert res.requests == 1 + tt.MAX_PAGES


def test_fixed_pause_between_requests():
    sleeps: list[float] = []
    c = Client(Recorder(ROBOTS_OK, page_ok()), sleep=sleeps.append)
    c.page(PAGE)
    assert sleeps == [30.0]


def test_no_cookie_or_signed_header_is_sent():
    t = Recorder(ROBOTS_OK, page_ok())
    run(transport=t)
    for _, headers in t.calls:
        assert set(k.lower() for k in headers) == {"user-agent", "accept"}
        assert "mozilla" not in headers["User-Agent"].lower()  # no browser impersonation
    for bad in ({"Cookie": "a=b"}, {"Authorization": "x"}, {"X-Bogus": "x"}, {"msToken": "x"}):
        with pytest.raises(ValueError):
            check_headers({**HEADERS, **bad})


def test_gave_up_is_an_exception_type():
    c = Client(Recorder(*[Response(500, "", {}, "")] * 4), sleep=lambda s: None)
    with pytest.raises(GaveUp):
        c.page(PAGE)


# --- Matching: only clear matches; nothing personal reaches a row or a log ----------------------------

def test_only_clear_matches_are_kept_and_nothing_personal_leaks():
    t = Recorder(ROBOTS_OK, page_ok())
    res, logs, writes = run(transport=t)
    rows = writes[0]
    assert sorted((r.kind, r.hashtag) for r in rows) == [
        ("event", "madeupjazznightnairobi"), ("place", "examplerooftoplounge")]
    text = repr(rows) + "\n".join(logs)
    for leaked in ("someone_real", "@someone", "An Artist", "example.invalid", "somebodysname", "alexexample"):
        assert leaked not in text


def test_to_item_reads_fixed_fields_only():
    item = to_item({"hashtag": "#A_b", "posts": "5", "rank": 1, "country": "ke", "creator": "x", "handle": "@y"})
    assert item is not None and set(vars(item)) == {"hashtag", "posts", "rank", "country"}
    assert item.hashtag == "ab" and item.country == "KE"
    assert to_item({"hashtag": "x", "posts": -1, "rank": None, "country": "KE"}) is None
    assert to_item({"hashtag": "x", "posts": 1, "rank": None, "country": "Kenya"}) is None


def items(*tags, country="KE"):
    return [{"hashtag": t, "posts": 10, "rank": 1, "country": country} for t in tags]


def test_ambiguous_hashtag_is_dropped():
    a = Target("place", "00000000-0000-4000-8000-0000000000b1", "Twin Garden Bar")
    b = Target("place", "00000000-0000-4000-8000-0000000000b2", "Twin Garden Bar")
    rep = MatchReport()
    assert match_items(items("twingardenbar"), [a, b], NOW, rep) == []
    assert rep.dropped["ambiguous"] == 1


def test_removed_held_or_optout_target_is_never_matched_nor_reassigned():
    blocked = Target("place", "00000000-0000-4000-8000-0000000000c1", "Gone Garden Bar", blocked=True)
    other = Target("place", "00000000-0000-4000-8000-0000000000c2", "Gone Garden Bar Westlands")
    rep = MatchReport()
    assert match_items(items("gonegardenbar"), [blocked, other], NOW, rep) == []
    assert rep.dropped["blocked"] == 1


def test_not_live_place_and_past_event_are_dropped():
    cand = Target("place", "00000000-0000-4000-8000-0000000000d1", "Pending Pizza Bar", live=False)
    past = Target("event", "00000000-0000-4000-8000-0000000000d2", "Old Comedy Show", starts_at=NOW - timedelta(days=2))
    rep = MatchReport()
    assert match_items(items("pendingpizzabar", "oldcomedyshow"), [cand, past], NOW, rep) == []
    assert rep.dropped["not_live"] == 2


def test_person_like_names_and_performers_are_dropped():
    person_place = Target("place", "00000000-0000-4000-8000-0000000000f1", "Mama Wanjiru")
    rep = MatchReport()
    assert match_items(items("mamawanjiru", "alexexample", "alexexamplenairobi"), [person_place, EVENT], NOW, rep) == []
    assert rep.dropped["person_name"] == 3
    assert may_be_person("Jane Doe") and not may_be_person("Java House") and not may_be_person("Sky Bar")


@pytest.mark.parametrize("kind,name,tags", [
    ("place", "Rooftop Bar", ("rooftopbar", "rooftopbarnairobi")),
    ("place", "Sports Bar", ("sportsbar",)),
    ("place", "Nairobi Club", ("nairobiclub",)),
    ("place", "Brunch", ("brunch", "brunchnairobi")),
    ("event", "Ladies Night", ("ladiesnight",)),
    ("event", "Karaoke Night", ("karaokenight",)),
    ("event", "Live Music", ("livemusic", "livemusicnairobi")),
])
def test_generic_names_get_no_hashtag_key(kind, name, tags):
    t = Target(kind, "00000000-0000-4000-8000-0000000000aa", name, starts_at=NOW + timedelta(days=2))
    assert name_keys(name) == set()
    rep = MatchReport()
    assert match_items(items(*tags), [t], NOW, rep) == []
    assert rep.dropped["no_match"] == len(tags)


def test_distinctive_names_with_generic_words_still_match():
    t = Target("place", "00000000-0000-4000-8000-0000000000ab", "Zuri Rooftop Bar")
    assert "zurirooftopbar" in name_keys("Zuri Rooftop Bar")
    assert [i.hashtag for i, _ in match_items(items("zurirooftopbar"), [t], NOW)] == ["zurirooftopbar"]


def test_one_word_and_four_word_person_like_names_are_dropped():
    assert may_be_person("Wanjiku") and may_be_person("Mary Wambui Kamau Njeri")
    assert not may_be_person("Java House") and not may_be_person("Zuri Rooftop Bar")
    assert not may_be_person("Club 254") and not may_be_person("The Mary and Joseph Kamau Njeri")
    ones = Target("place", "00000000-0000-4000-8000-0000000000ac", "Wanjiku")
    four = Target("place", "00000000-0000-4000-8000-0000000000ad", "Mary Wambui Kamau Njeri")
    rep = MatchReport()
    assert match_items(items("wanjiku", "marywambuikamaunjeri"), [ones, four], NOW, rep) == []
    assert rep.dropped["person_name"] == 2


def test_short_names_never_match_and_partial_hashtags_dont_either():
    short = Target("place", "00000000-0000-4000-8000-0000000000f2", "K1")
    rep = MatchReport()
    assert match_items(items("k1", "rooftop", "examplerooftop"), [short, PLACE], NOW, rep) == []
    assert rep.dropped["no_match"] == 3


def test_taken_down_hashtag_is_dropped():
    rep = MatchReport()
    assert match_items(items("#ExampleRooftopLounge"), [PLACE], NOW, rep, blocked_tags={"examplerooftoplounge"}) == []
    assert rep.dropped["taken_down"] == 1


def test_other_countries_are_dropped():
    assert match_items(items("examplerooftoplounge", country="UG"), [PLACE], NOW) == []


def test_hashtag_key():
    assert hashtag_key("#Café_Nairobi!") == "cafenairobi"


# --- Row shaping --------------------------------------------------------------------------------------

def test_rows_carry_provenance_and_rerun_adds_no_duplicate():
    matched = match_items(items("examplerooftoplounge", "#ExampleRooftopLounge"), [PLACE], NOW)
    rows = shape_rows(matched, day=date(2026, 12, 8), page_url=PAGE, source_id=LIVE.id, fetched_at=NOW)
    assert len(rows) == 1
    r = rows[0]
    assert r.source_id == LIVE.id and r.page_url == PAGE and r.country == "KE" and r.fetched_at == NOW
    assert r.day == date(2026, 12, 8)


def test_shape_rows_refuses_bad_provenance():
    matched = match_items(items("examplerooftoplounge"), [PLACE], NOW)
    with pytest.raises(ValueError):
        shape_rows(matched, day=NOW.date(), page_url="https://example.com/", source_id="s", fetched_at=NOW)
    with pytest.raises(ValueError):
        shape_rows(matched, day=NOW.date(), page_url=PAGE, source_id="s", fetched_at=NOW.replace(tzinfo=None))


def test_two_pages_listing_one_hashtag_make_one_row():
    t = Recorder(ROBOTS_OK, page_ok(), page_ok())
    res, _, writes = run(transport=t, pages=[PAGE, PAGE + "?p=2"])
    keys = [(r.kind, r.item_id, r.hashtag) for r in writes[0]]
    assert len(keys) == len(set(keys))


def test_dry_run_writes_nothing():
    t = Recorder(ROBOTS_OK, page_ok())
    res, logs, writes = run(transport=t, dry_run=True)
    assert writes == [] and res.rows and "Dry run" in logs[-1]


def test_source_switched_off_mid_run_is_a_stop():
    class Off(Exception):
        sqlstate = "55000"

    def write(rows):
        raise Off()

    t = Recorder(ROBOTS_OK, page_ok())
    res, logs, _ = run(transport=t, write=write)
    assert res.code == 0 and "switched off" in logs[-1]
