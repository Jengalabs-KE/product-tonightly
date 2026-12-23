"""Kill switch, takedowns, matching, slow reading, the nightly cap, walls and the command line, with
fakes and made-up pages only."""

from __future__ import annotations

import json
from dataclasses import replace

import pytest
from conftest import (
    GRILL,
    NOWHERE,
    ROOFTOP,
    ROOFTOP_GID,
    TARGETS,
    TODAY,
    TWIN,
    WEB,
    ExplodingReader,
    FakeStore,
    target,
)

from tonightly_gmaps import cli, job
from tonightly_gmaps.reader import FixtureReader, ReaderStopped, ReadFailed
from tonightly_gmaps.state import Locked, State
from tonightly_gmaps.takedown import Block, blocked, blocked_id, distance_m

ALL = [ROOFTOP, GRILL, TWIN, NOWHERE]


def _state(tmp_path) -> dict:
    return json.loads((tmp_path / "state" / "state.json").read_text(encoding="utf-8"))


def _unsure(tmp_path) -> list[dict]:
    path = tmp_path / "state" / "unsure.jsonl"
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []


# Kill switch ----------------------------------------------------------------------------------------

@pytest.mark.parametrize("over, why", [({"paused": True}, "paused"), ({"opted_out": True}, "opted out")])
def test_switched_off_source_is_skipped_without_request_or_write(run_job, over, why):
    store = FakeStore(**over)
    res = run_job(ALL, reader=ExplodingReader(), store=store)
    assert res.state == "skipped" and why in res.lines[0]
    assert store.written == [] and store.closed


def test_missing_source_row_stops(run_job):
    res = run_job(ALL, reader=ExplodingReader(), store=FakeStore(present=False))
    assert res.state == "stopped"


def test_no_database_and_not_a_dry_run_stops(write_clearance):
    res = job.run(ALL, reader=ExplodingReader(), store_factory=None, state_factory=None,
                  clearance_path=write_clearance(), today=TODAY)
    assert res.state == "stopped"


# A whole run -------------------------------------------------------------------------------------------

def test_a_run_matches_writes_and_lists_the_unsure(run_job, web, tmp_path):
    store = FakeStore()
    res = run_job(ALL, reader=web, store=store)
    assert res.state == "done", res.lines
    assert [pid for pid, _ in store.written] == [ROOFTOP.place_id, GRILL.place_id]
    c = res.counts
    # rooftop 2 pages (search, page), grill 1 (the search went to the page), twin 1, nowhere 1.
    assert (c["pages_asked"], c["pages_read"], c["matched"], c["with_hours"], c["with_rating"]) == (5, 5, 2, 2, 1)
    assert (c["unsure"], c["not_found"]) == (1, 1)
    assert "Counts: pages asked 5, pages read 5, matched 2, with hours 2, with rating 1." in res.lines
    rows = {r.table: r.values for r in store.written[0][1]}
    assert rows["place_ratings_external"]["rating"] == 4.4
    assert rows["place_external_ids"]["external_id"] == ROOFTOP_GID
    assert rows["place_sources"]["raw_facts"]["hours"] == {
        "0": ["17:00-23:00"], "1": [], "5": ["12:00-15:00", "18:00-02:00"]}
    assert rows["place_sources"]["raw_facts"]["url"].startswith("https://www.google.com/maps/place/Test+Rooftop")
    grill = {r.table: r.values for r in store.written[1][1]}
    assert "place_ratings_external" not in grill
    assert grill["place_external_ids"]["external_id"] == "0xeee1:0xfff1"
    assert grill["place_sources"]["raw_facts"]["status"] == "closed_temporarily"
    assert [u["place_id"] for u in _unsure(tmp_path)] == [TWIN.place_id]
    assert _state(tmp_path)["places"][ROOFTOP.place_id] == {"on": TODAY.isoformat(), "outcome": "matched"}
    assert web.calls[0].startswith("https://www.google.com/maps/search/Test+Rooftop+Lounge+Nairobi/@-1.292100")


def test_an_unsure_match_is_never_stored(run_job, tmp_path):
    store = FakeStore()
    run_job([TWIN], store=store)
    assert store.written == []
    line = _unsure(tmp_path)[0]
    assert line["our_name"] == "Test Twin Cafe" and line["url"].startswith("https://www.google.com/maps/place/")


def test_a_page_already_linked_to_another_of_our_places_is_unsure(run_job, tmp_path):
    store = FakeStore(linked={ROOFTOP_GID: "another-place"})
    res = run_job([ROOFTOP], store=store)
    assert store.written == [] and res.counts["unsure"] == 1


def test_a_dry_run_writes_nothing_and_forgets_no_place(run_job, tmp_path):
    store = FakeStore()
    res = run_job(ALL, store=store, dry_run=True)
    assert store.written == [] and res.counts["would_write"] == 2
    assert _state(tmp_path)["places"] == {}  # the next real run still reads them
    assert _state(tmp_path)["pages"] == {TODAY.isoformat(): 5}  # but the pages were asked for


def test_the_targets_come_from_the_database_when_none_are_given(run_job):
    store = FakeStore(targets=[ROOFTOP])
    run_job(None, store=store)
    assert [pid for pid, _ in store.written] == [ROOFTOP.place_id]


def test_most_viewed_places_are_read_first(run_job, web):
    viewed = target(9, "Test Nowhere Bar", views=5)
    run_job([ROOFTOP, viewed], reader=web)
    assert "Nowhere" in web.calls[0]


def test_a_tried_place_waits_its_turn(run_job, web):
    run_job([ROOFTOP, TWIN])
    res = run_job([ROOFTOP, TWIN], reader=web)
    assert web.calls == [] and res.counts["not_due_yet"] == 2


def test_the_next_week_opens_the_matched_page_without_searching(run_job, web):
    run_job([ROOFTOP])
    later = TODAY.replace(day=31)
    kept = target(1, ROOFTOP.name, lat=ROOFTOP.lat, lng=ROOFTOP.lng,
                  url="https://www.google.com/maps/place/Test+Rooftop+Lounge/data=!1s0xaaa1:0xbbb1!8m2!3d-1.2921!4d36.8219")
    res = run_job([kept], reader=web, today=later)
    assert len(web.calls) == 1 and "/maps/place/" in web.calls[0]
    assert res.counts["matched"] == 1


# Slow and capped --------------------------------------------------------------------------------------

def test_pages_are_fifteen_seconds_or_more_apart(run_job):
    gaps: list[float] = []
    run_job(ALL, sleep=gaps.append, settings=job.Settings(min_gap_s=1))
    assert gaps == [15.0] * 5
    assert job.Settings(min_gap_s=10).safe().min_gap_s == 15.0


def test_the_cap_counts_searches_and_holds_across_runs(run_job, web, tmp_path):
    res = run_job(ALL, reader=web, settings=job.Settings(page_cap=1))
    assert len(web.calls) == 1 and "/maps/search/" in web.calls[0]
    assert res.counts["left_for_next_night"] == 4  # the first one too: its page was not read
    assert _state(tmp_path)["places"] == {}
    second = FixtureReader(WEB)
    res = run_job(ALL, reader=second, settings=job.Settings(page_cap=1))
    assert second.calls == [] and "already used" in res.lines[0]
    tomorrow = FixtureReader(WEB)
    run_job(ALL, reader=tomorrow, today=TODAY.replace(day=24), settings=job.Settings(page_cap=1))
    assert len(tomorrow.calls) == 1
    assert job.Settings(page_cap=500).safe().page_cap == job.PAGE_CAP_CEILING == 50
    assert job.Settings().page_cap == 40


def test_unreadable_pages_back_off_longer_each_time_and_three_end_the_run(run_job, tmp_path):
    gaps: list[float] = []
    missing = [target(n, f"Test Missing {n}") for n in range(1, 6)]
    res = run_job(missing, sleep=gaps.append)
    assert gaps == [15.0, 600.0, 1200.0]
    assert res.counts["unreadable"] == 3 and res.counts["pages_asked"] == 3
    assert any("could not be read" in ln and ln.startswith("STOP") for ln in res.lines)


# Walls -------------------------------------------------------------------------------------------------

class _Wall:
    name = "wall"

    def __init__(self, what):
        self.what, self.calls = what, []

    def robots(self):
        return FixtureReader(WEB).robots()

    def read(self, url):
        self.calls.append(url)
        if isinstance(self.what, Exception):
            raise self.what
        from tonightly_gmaps.reader import Page

        return Page(*self.what)

    def close(self):
        pass


@pytest.mark.parametrize("what", [
    ReaderStopped("HTTP 401 from www.google.com"),
    ReaderStopped("HTTP 403 from www.google.com"),
    ReaderStopped("HTTP 429 from www.google.com"),
    ("https://consent.google.com/m", ""),
    ("https://accounts.google.com/signin", ""),
    ("https://www.google.com/sorry/index", ""),
    ("https://www.google.com/maps/search/x", "<p>Before you continue to Google</p>"),
    ("https://www.google.com/maps/search/x", '<div class="g-recaptcha"></div>'),
    ("https://www.google.com/maps/search/x", "<p>Sign in to continue</p>"),
    ("https://www.google.com/maps/search/x", "<p>You're seeing a limited view of Google Maps.</p>"),
])
def test_any_wall_stops_the_whole_run_and_the_day(run_job, tmp_path, what):
    reader, store = _Wall(what), FakeStore()
    res = run_job(ALL, reader=reader, store=store)
    assert res.state == "stopped_by_site", res.lines
    assert len(reader.calls) == 1 and store.written == []
    assert _state(tmp_path)["walled_on"] == TODAY.isoformat()
    again = run_job(ALL, reader=ExplodingReader())
    assert again.state == "stopped" and "wall was met earlier today" in again.lines[0]


def test_a_wall_on_the_second_page_keeps_nothing_after_it(run_job):
    limited = target(8, "Test Limited Bistro")
    store = FakeStore()
    res = run_job([ROOFTOP, limited, GRILL], store=store)
    assert res.state == "stopped_by_site"
    assert [pid for pid, _ in store.written] == [ROOFTOP.place_id]


def test_the_fixture_refusal_stops(run_job):
    res = run_job([target(7, "Test Refused Pub"), ROOFTOP])
    assert res.state == "stopped_by_site" and res.counts["pages_asked"] == 1


# robots.txt --------------------------------------------------------------------------------------------

class _Robots(FixtureReader):
    def __init__(self, outcome):
        super().__init__(WEB)
        self.outcome = outcome

    def robots(self):
        if isinstance(self.outcome, Exception):
            raise self.outcome
        from tonightly_gmaps._reuse import Robots

        r = Robots()
        r.parse(self.outcome)
        return r


@pytest.mark.parametrize("outcome, state", [
    (ReadFailed("robots.txt could not be fetched"), "stopped"),
    (ReaderStopped("HTTP 429 for robots.txt"), "stopped_by_site"),
    (["User-agent: *", "Disallow: /maps/"], "stopped"),
    (["User-agent: *", "Disallow: /maps/", "Allow: /maps/place/"], "stopped"),
    (["User-agent: PlansyPlacesBot", "Disallow: /"], "stopped"),
])
def test_no_robots_or_a_refusal_opens_no_page(run_job, outcome, state):
    reader = _Robots(outcome)
    res = run_job(ALL, reader=reader)
    assert res.state == state and reader.calls == []


def test_one_run_at_a_time(tmp_path, run_job):
    held = State(tmp_path / "state", TODAY)
    try:
        with pytest.raises(Locked):
            State(tmp_path / "state", TODAY)
        res = run_job(ALL, reader=ExplodingReader())
        assert res.state == "skipped" and "another run" in res.lines[0]
    finally:
        held.close()


# Takedown and opt-out ----------------------------------------------------------------------------------

@pytest.mark.parametrize("block", [
    Block(place_id=ROOFTOP.place_id),
    Block(name_key="test rooftop lounge", lat=ROOFTOP.lat, lng=ROOFTOP.lng),
])
def test_taken_down_place_is_never_asked_about(run_job, web, block):
    res = run_job([ROOFTOP], reader=web, store=FakeStore(blocks=[block]))
    assert web.calls == [] and res.counts["taken_down"] == 1


def test_taken_down_google_id_is_not_written_under_another_place(run_job):
    """The block names only the Google ID: it is met on the page, and nothing is written."""
    store = FakeStore(blocks=[Block(google_place_id=ROOFTOP_GID)])
    res = run_job([ROOFTOP], store=store)
    assert store.written == [] and res.counts["taken_down"] == 1


@pytest.mark.parametrize("optout, website", [
    (("test rooftop lounge", "venue"), None),
    ((ROOFTOP.place_id, "venue"), None),
    (("test-rooftop.example", "domain"), "https://test-rooftop.example"),
])
def test_opted_out_place_is_never_asked_about(run_job, web, optout, website):
    ours = target(1, ROOFTOP.name, lat=ROOFTOP.lat, lng=ROOFTOP.lng, website=website)
    res = run_job([ours], reader=web, store=FakeStore(optouts=[optout]))
    assert web.calls == [] and res.counts["taken_down"] == 1


def test_opt_out_of_the_website_the_page_shows_stops_the_write(run_job):
    store = FakeStore(optouts=[("test-rooftop.example", "domain")])
    run_job([ROOFTOP], store=store)
    assert store.written == []


@pytest.mark.parametrize("optout, handles", [
    (("@testrooftop", "handle"), {"instagram": "testrooftop"}),
    (("testrooftop", "handle"), {"instagram": "@TestRooftop"}),
    (("https://www.instagram.com/testrooftop", "url"), {"instagram": "https://www.instagram.com/testrooftop/"}),
    ((ROOFTOP_GID.lower(), "venue"), {"external_ids": (ROOFTOP_GID,)}),
    (("node/9", "venue"), {"external_ids": ("NODE/9",)}),
])
def test_opt_out_by_the_instagram_or_outside_id_on_file_asks_nothing(run_job, web, optout, handles):
    store = FakeStore(optouts=[optout], handles={ROOFTOP.place_id: handles})
    res = run_job([ROOFTOP], reader=web, store=store)
    assert web.calls == [] and store.written == [] and res.counts["taken_down"] == 1


def test_an_at_handle_opt_out_meets_the_website(run_job, web):
    ours = target(1, ROOFTOP.name, lat=ROOFTOP.lat, lng=ROOFTOP.lng, website="https://instagram.com/testrooftop")
    res = run_job([ours], reader=web, store=FakeStore(optouts=[("@testrooftop", "handle")]))
    assert web.calls == [] and res.counts["taken_down"] == 1


def test_an_empty_handle_opts_nobody_out(run_job):
    store = FakeStore(optouts=[("@", "handle"), ("", "venue"), ("  ", "domain")],
                      handles={ROOFTOP.place_id: {"instagram": "@testrooftop"}})
    run_job([ROOFTOP], store=store)
    assert [pid for pid, _ in store.written] == [ROOFTOP.place_id]


SHORT = target(1, "Test Rooftop", lat=ROOFTOP.lat, lng=ROOFTOP.lng)  # Google calls it "Test Rooftop Lounge"
ROOFTOP_PAGE = ("https://www.google.com/maps/place/Test+Rooftop+Lounge/data=!4m7!3m6!1s0xaaa1:0xbbb1!8m2"
                f"!3d-1.2921000!4d36.8219000!19s{ROOFTOP_GID}")


class _Straight(FixtureReader):
    """The search goes straight to the place page, so its name and ID are known only once it is read."""

    def read(self, url):
        page = super().read("https://www.google.com/maps/place/Test+Rooftop+Lounge")
        self.calls[-1] = url
        return type(page)(ROOFTOP_PAGE, page.html)


PAGE_OPTOUTS = [("test rooftop lounge", "venue"), (ROOFTOP_GID.lower(), "venue"), ("0xaaa1:0xbbb1", "venue")]


def test_the_short_name_is_ours_without_an_opt_out(run_job):
    store = FakeStore()
    run_job([SHORT], reader=_Straight(WEB), store=store)
    assert [pid for pid, _ in store.written] == [SHORT.place_id]


@pytest.mark.parametrize("optout", PAGE_OPTOUTS)
def test_opt_out_by_the_pages_name_or_id_stops_the_write(run_job, tmp_path, optout):
    store = FakeStore(optouts=[optout])
    res = run_job([SHORT], reader=_Straight(WEB), store=store)
    assert store.written == [] and _unsure(tmp_path) == [] and res.counts["taken_down"] == 1
    again = _Straight(WEB)
    run_job([SHORT], reader=again, store=store)
    assert again.calls == []  # not read again the next time either


@pytest.mark.parametrize("optout", PAGE_OPTOUTS)
def test_an_opted_out_search_result_is_not_opened(run_job, web, tmp_path, optout):
    store = FakeStore(optouts=[optout])
    res = run_job([replace(SHORT, name="Test Rooftop Lounge Bar")], reader=web, store=store)
    assert len(web.calls) == 1 and "/maps/search/" in web.calls[0]
    assert store.written == [] and _unsure(tmp_path) == [] and res.counts["taken_down"] == 1


def test_opt_out_by_the_id_in_the_link_we_keep_asks_nothing(run_job, web):
    kept = target(1, "Test Rooftop", lat=ROOFTOP.lat, lng=ROOFTOP.lng, url=ROOFTOP_PAGE)
    res = run_job([kept], reader=web, store=FakeStore(optouts=[(ROOFTOP_GID.lower(), "venue")]))
    assert web.calls == [] and res.counts["taken_down"] == 1


def test_takedown_rule():
    b = [Block(place_id="p1", google_place_id="G1", name_key="Test Bar", lat=-1.0, lng=36.0)]
    assert blocked_id("G1", None, b) and blocked_id(None, "p1", b)
    assert not blocked_id("G2", "p2", b)
    assert blocked("G2", "p2", "TEST  bar", -1.0005, 36.0005, b)  # about 80 m away, new ID
    assert not blocked("G2", "p2", "Test Bar", -1.01, 36.0, b)  # about 1.1 km away
    assert not blocked("G2", "p2", "Other Bar", -1.0, 36.0, b)
    assert 1100 < distance_m(-1.0, 36.0, -1.01, 36.0) < 1120


# Command line -------------------------------------------------------------------------------------

def test_cli_dry_run_of_saved_pages(capsys, monkeypatch, write_clearance, tmp_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("GMAPS_STATE_DIR", str(tmp_path / "untouched"))
    monkeypatch.setattr(job.time, "sleep", lambda s: None)
    unsure = tmp_path / "unsure.jsonl"
    code = cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--fixtures", str(WEB), "--unsure", str(unsure),
                     "--clearance", str(write_clearance()), "--today", "2026-12-23"])
    out = capsys.readouterr().out
    assert code == 0
    assert "would write 'Test Rooftop Lounge'" in out
    assert "Counts: pages asked 5, pages read 5, matched 2, with hours 2, with rating 1." in out
    assert "Test Twin Cafe" in unsure.read_text(encoding="utf-8")
    assert not (tmp_path / "untouched").exists()


def test_cli_a_live_run_without_a_database_is_a_trial_of_ten_pages(capsys, monkeypatch, write_clearance, tmp_path):
    seen = {}

    def fake_run(targets, **kw):
        seen.update(kw)
        return job.Result("done", ["ok"])

    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(job, "run", fake_run)
    cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--state", str(tmp_path / "s")])
    assert seen["settings"].page_cap == 10 and seen["dry_run"] and seen["store_factory"] is None
    assert seen["reader"].name == "google_maps_live"


def test_cli_exit_code_when_the_site_pushes_back(capsys, monkeypatch, write_clearance, tmp_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(job, "run", lambda targets, **kw: job.Result("stopped_by_site", ["STOP"]))
    assert cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--state", str(tmp_path)]) == 3


@pytest.mark.parametrize("args", [["--today", "2026-12-23"], ["--fixtures", str(WEB)]])
def test_cli_test_only_switches_are_refused_in_a_real_run(args):
    assert cli.main(["run", "--targets", str(TARGETS), *args]) == 2


def test_cli_check(capsys):
    assert cli.main(["check", "--today", "2026-12-23"]) == 0
    out = capsys.readouterr().out
    assert "are allowed (robots: allows, terms: forbids" in out and "DECISIONS #46" in out


def test_a_bad_targets_line_is_named(tmp_path):
    p = tmp_path / "t.jsonl"
    p.write_text('{"name": "Test"}\n', encoding="utf-8")
    with pytest.raises(SystemExit, match="line 1"):
        cli.read_targets(str(p))
