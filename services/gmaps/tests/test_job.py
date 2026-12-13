"""Kill switch, takedowns, slow reading, pushback and the command line, with fakes only."""

from __future__ import annotations

from conftest import PAGES, TARGETS, TODAY, ExplodingReader, FakeStore

from tonightly_gmaps import cli, job
from tonightly_gmaps.reader import FixtureReader
from tonightly_gmaps.takedown import Block, blocked, blocked_id, distance_m

ALL = ["ChIJTestPlaceAAA1", "ChIJTestPlaceBBB2"]
OURS = {"ChIJTestPlaceAAA1": "place-1", "ChIJTestPlaceBBB2": "place-2"}


def _run(store, reader, clearance_path, targets=ALL, **kw):
    return job.run(targets, reader=reader, store_factory=lambda: store, clearance_path=clearance_path,
                   today=TODAY, sleep=kw.pop("sleep", lambda s: None), **kw)


# Kill switch ----------------------------------------------------------------------------------------

def test_paused_source_is_skipped_without_request_or_write(write_clearance):
    store = FakeStore(paused=True, places=OURS)
    res = _run(store, ExplodingReader(), write_clearance())
    assert res.state == "skipped" and "paused" in res.lines[0]
    assert store.written == [] and store.closed


def test_opted_out_source_is_skipped_without_request_or_write(write_clearance):
    store = FakeStore(opted_out=True, places=OURS)
    res = _run(store, ExplodingReader(), write_clearance())
    assert res.state == "skipped" and "opted out" in res.lines[0]
    assert store.written == []


def test_missing_source_row_stops(write_clearance):
    store = FakeStore(present=False)
    res = _run(store, ExplodingReader(), write_clearance())
    assert res.state == "stopped" and store.written == []


# A run with the switch on (fakes) --------------------------------------------------------------------

def test_run_writes_only_places_we_have(write_clearance):
    store = FakeStore(places={"ChIJTestPlaceAAA1": "place-1"})
    res = _run(store, FixtureReader(PAGES), write_clearance())
    assert res.state == "done"
    assert [pid for pid, _ in store.written] == ["place-1"]
    assert res.counts["not_ours"] == 1  # BBB2 is not one of ours: never created


def test_pushback_stops_the_whole_run(write_clearance):
    store = FakeStore(places=OURS)
    reader = FixtureReader(PAGES)
    res = _run(store, reader, write_clearance(), targets=["ChIJTestPlaceSTOP", *ALL])
    assert res.state == "stopped_by_site"
    assert reader.calls == ["ChIJTestPlaceSTOP"] and store.written == []


def test_pages_are_at_least_ten_seconds_apart_and_capped(write_clearance):
    gaps: list[float] = []
    store = FakeStore(places=OURS)
    reader = FixtureReader(PAGES)
    res = _run(store, reader, write_clearance(), sleep=gaps.append,
               settings=job.Settings(min_gap_s=1, page_cap=1))
    assert reader.calls == ["ChIJTestPlaceAAA1"]
    assert res.counts["left_for_next_night"] == 1
    res = _run(FakeStore(places=OURS), FixtureReader(PAGES), write_clearance(), sleep=gaps.append,
               settings=job.Settings(min_gap_s=1, page_cap=500))
    assert gaps == [10.0]
    assert job.Settings(page_cap=500).safe().page_cap == job.PAGE_CAP_CEILING


def test_unreadable_page_backs_off(write_clearance):
    gaps: list[float] = []
    store = FakeStore(places=OURS)
    _run(store, FixtureReader(PAGES), write_clearance(), targets=["ChIJTestPlaceMISS", *ALL], sleep=gaps.append)
    assert gaps[0] == job.Settings().backoff_s


def test_an_unreadable_page_counts_toward_the_cap(write_clearance):
    reader = FixtureReader(PAGES)
    res = _run(FakeStore(places=OURS), reader, write_clearance(), targets=["ChIJTestPlaceMISS", *ALL],
               settings=job.Settings(page_cap=1))
    assert reader.calls == ["ChIJTestPlaceMISS"]
    assert res.counts["left_for_next_night"] == len(ALL)


# Takedown ------------------------------------------------------------------------------------------

def test_taken_down_place_is_not_read_or_written(write_clearance):
    store = FakeStore(places=OURS, blocks=[Block(place_id="place-1")])
    reader = FixtureReader(PAGES)
    res = _run(store, reader, write_clearance(), targets=["ChIJTestPlaceAAA1"])
    assert reader.calls == [] and store.written == []
    assert res.counts["taken_down"] == 1


def test_taken_down_place_under_a_new_google_id_is_not_revived(write_clearance):
    """The block names the old ID; the page now has another ID but the same name and spot."""
    block = Block(google_place_id="ChIJOldIdOfTheRoof", name_key="test rooftop lounge", lat=-1.2922, lng=36.8220)
    store = FakeStore(places={"ChIJTestPlaceAAA1": "place-9"}, blocks=[block])
    res = _run(store, FixtureReader(PAGES), write_clearance(), targets=["ChIJTestPlaceAAA1"])
    assert store.written == [] and res.counts["taken_down"] == 1


def test_takedown_rule():
    b = [Block(place_id="p1", google_place_id="G1", name_key="Test Bar", lat=-1.0, lng=36.0)]
    assert blocked_id("G1", None, b) and blocked_id(None, "p1", b)
    assert not blocked_id("G2", "p2", b)
    assert blocked("G2", "p2", "TEST  bar", -1.0005, 36.0005, b)  # about 80 m away, new ID
    assert not blocked("G2", "p2", "Test Bar", -1.01, 36.0, b)  # about 1.1 km away
    assert not blocked("G2", "p2", "Other Bar", -1.0, 36.0, b)
    assert 1100 < distance_m(-1.0, 36.0, -1.01, 36.0) < 1120


# Command line -------------------------------------------------------------------------------------

def test_cli_dry_run_with_the_shipped_record_stops(capsys, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    code = cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--fixtures", str(PAGES), "--today", "2026-12-09"])
    out = capsys.readouterr().out
    print(out)
    assert code == 0
    assert "STOP: Google Maps pages are not allowed" in out and "terms: forbids" in out
    assert job.NOTHING_DONE in out


def test_cli_dry_run_with_a_clearing_record_says_what_it_would_do(capsys, monkeypatch, write_clearance):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(job.time, "sleep", lambda s: None)
    code = cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--fixtures", str(PAGES),
                     "--clearance", str(write_clearance()), "--today", "2026-12-09"])
    out = capsys.readouterr().out
    print(out)
    assert code == 0
    assert "would write ChIJTestPlaceAAA1" in out
    assert "place_field_values" not in out
    assert "facts stay in place_sources only" in out
    assert "skip ChIJTestPlaceCCC3" in out


def test_cli_live_run_has_no_reader(capsys, monkeypatch, write_clearance):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    code = cli.main(["run", "--targets", str(TARGETS), "--dry-run", "--clearance", str(write_clearance()),
                     "--today", "2026-12-09"])
    assert code == 0
    assert "no live Google Maps reader" in capsys.readouterr().out


def test_cli_today_only_in_a_dry_run(capsys, write_clearance):
    assert cli.main(["run", "--targets", str(TARGETS), "--clearance", str(write_clearance()), "--today", "2026-12-09"]) == 2


def test_cli_fixtures_only_in_a_dry_run(capsys):
    assert cli.main(["run", "--targets", str(TARGETS), "--fixtures", str(PAGES)]) == 2


def test_cli_check(capsys):
    assert cli.main(["check", "--today", "2026-12-09"]) == 0
    assert "not allowed (robots: allows, terms: forbids" in capsys.readouterr().out
