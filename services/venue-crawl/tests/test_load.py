"""Loading with a fake connection: provenance, the switch, empty reads, takedowns, chains, venue menus."""

from __future__ import annotations

import json
from contextlib import contextmanager
from datetime import UTC, datetime

import pytest
from conftest import SITES, FakeWeb, NoWeb

from venue_crawl import load, sites
from venue_crawl.facts import Facts, MenuItem
from venue_crawl.fetching import PageMemory, make_fetcher
from venue_crawl.job import run
from venue_crawl.text import EXTRACT_VERSION

NOW = datetime(2026, 12, 9, 6, 0, tzinfo=UTC)
SRC = "00000000-0000-4000-8000-00000000000a"
PLACE = "00000000-0000-4000-8000-000000000001"


class FakeCursor:
    def __init__(self, db):
        self.db = db
        self._rows: list = []
        self.rowcount = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.db.sql.append((" ".join(sql.split()), params))
        self._rows = self.db.answer(" ".join(sql.split()), params)
        self.rowcount = len(self._rows)

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeDb:
    def __init__(self, *, source=(SRC, False, False), places=None, venue_menu=False, last_hash=None):
        self.source = source
        self.places = places if places is not None else [(PLACE, "Jiko Fixture Kitchen", "https://jiko.example/", "live", None)]
        self.venue_menu = venue_menu
        self.last_hash = last_hash
        self.sql: list[tuple[str, object]] = []
        self.commits = 0

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        self.commits += 1

    def answer(self, sql, params):
        if sql.startswith("SELECT id::text, paused, opted_out FROM public.sources"):
            return [self.source] if self.source else []
        if "FROM public.places p WHERE p.website ILIKE" in sql:
            return self.places
        if "source = 'venue_upload' OR confirmed_by_venue_at" in sql:
            return [(1,)] if self.venue_menu else []
        if sql.startswith("SELECT page_hash FROM public.menus"):
            return [(self.last_hash,)] if self.last_hash else []
        if sql.startswith("INSERT INTO public.menus"):
            return [("menu-1",)]
        if sql.startswith("INSERT INTO public.candidates"):
            return [("cand-1",)]
        if sql.startswith("SELECT private.purge_source"):
            return [({"place_field_values": 0},)]
        return []

    def writes(self):
        return [s for s, _ in self.sql if s.split()[0] in ("INSERT", "UPDATE", "DELETE")]


SITE = sites.load(SITES).sites[0]
MENU_PAGE = SITE.pages[0]
FULL = Facts(hours={"0": ["11:00-22:00"]}, menu_url="https://jiko.example/menu",
             items=[MenuItem("Kachumbari", "Grill", 25050, "KES")], price_band=2)


def test_every_record_carries_provenance_and_the_source_tag():
    db = FakeDb()
    w = load.write(db, SITE, MENU_PAGE, FULL, "hash-1", NOW)
    assert (w.outcome, w.hours, w.menu_items) == ("written", True, 1)
    src_row = next(p for s, p in db.sql if s.startswith("INSERT INTO public.place_sources"))
    assert "'venue_site'" in next(s for s, _ in db.sql if s.startswith("INSERT INTO public.place_sources"))
    assert src_row["url"] == "https://jiko.example/menu" and src_row["version"] == EXTRACT_VERSION
    assert src_row["credit"] == "Jiko Fixture Kitchen (https://jiko.example)" and src_row["at"] == NOW
    raw = json.loads(src_row["facts"])
    assert raw["licence_class"] == "public_page" and raw["page_hash"] == "hash-1" and raw["menu_url"]
    values = [p for s, p in db.sql if s.startswith("INSERT INTO public.place_field_values")]
    assert {v["field"] for v in values} == {"hours", "price_band"}
    assert all(v["src"] == SRC and v["at"] == NOW for v in values)
    assert "'public_page'" in next(s for s, _ in db.sql if s.startswith("INSERT INTO public.place_field_values"))
    menu = next(p for s, p in db.sql if s.startswith("INSERT INTO public.menus"))
    assert menu["hash"] == "hash-1"
    assert any("recompute_place_fields" in s for s, _ in db.sql)
    assert any(p == ("venue_site",) for s, p in db.sql if "set_config('tonightly.source'" in s)


@pytest.mark.parametrize("source", [None, (SRC, True, False), (SRC, False, True)])
def test_a_paused_opted_out_or_missing_source_writes_nothing(source):
    db = FakeDb(source=source)
    with pytest.raises(load.SourceOff):
        load.write(db, SITE, MENU_PAGE, FULL, "h", NOW)
    assert db.writes() == []


def test_an_empty_read_wipes_nothing():
    db = FakeDb()
    assert load.write(db, SITE, MENU_PAGE, Facts(left_out=3), "h", NOW).outcome == "empty"
    assert db.writes() == []


@pytest.mark.parametrize("listing, hold", [("removed", None), ("live", "open"), ("hidden", "removed")])
def test_a_removed_or_taken_down_place_is_never_updated(listing, hold):
    db = FakeDb(places=[(PLACE, "Jiko Fixture Kitchen", "https://jiko.example", listing, hold)])
    assert load.write(db, SITE, MENU_PAGE, FULL, "h", NOW).outcome == "taken_down"
    assert db.writes() == []


def test_no_matching_place_creates_nothing():
    db = FakeDb(places=[(PLACE, "Another Name", "https://jiko.example", "live", None),
                        (PLACE, "Jiko Fixture Kitchen", "https://jiko.example.evil.test", "live", None)])
    assert load.write(db, SITE, MENU_PAGE, FULL, "h", NOW).outcome == "no_match"
    assert db.writes() == []


def test_several_matches_go_to_a_person():
    two = [(PLACE, "Jiko Fixture Kitchen", "https://jiko.example/westlands", "live", None),
           ("00000000-0000-4000-8000-000000000002", "Jiko Fixture Kitchen", "https://www.jiko.example", "live", None)]
    db = FakeDb(places=two)
    assert load.write(db, SITE, MENU_PAGE, FULL, "h", NOW).outcome == "review"
    writes = db.writes()
    assert len(writes) == 2 and writes[0].startswith("INSERT INTO public.candidates")
    assert "verification_queue" in writes[1]
    fields = json.loads(next(p for s, p in db.sql if s.startswith("INSERT INTO public.candidates"))["fields"])
    assert fields["type"] == "venue_site_match" and len(fields["places"]) == 2


def test_a_menu_the_venue_gave_is_never_replaced():
    db = FakeDb(venue_menu=True)
    w = load.write(db, SITE, MENU_PAGE, Facts(items=FULL.items), "h", NOW)
    assert w.outcome == "venue_menu_kept" and not any(s.startswith("INSERT INTO public.menus") for s in db.writes())


def test_the_same_menu_page_is_not_written_twice():
    db = FakeDb(last_hash="h")
    w = load.write(db, SITE, MENU_PAGE, Facts(items=FULL.items), "h", NOW)
    assert w.outcome == "unchanged" and not any(s.startswith("INSERT INTO public.menus") for s in db.writes())


def test_takedown_of_one_host_removes_its_menus_values_and_rows():
    class TDb(FakeDb):
        def answer(self, sql, params):
            if sql.startswith("SELECT DISTINCT place_id::text FROM public.place_sources"):
                return [(PLACE,)]
            return super().answer(sql, params)

    db = TDb()
    load.takedown_host(db, "jiko.example")
    deletes = [s for s in db.writes() if s.startswith("DELETE")]
    assert any("public.menus" in s for s in deletes) and any("place_field_values" in s for s in deletes)
    assert any("place_sources" in s for s in deletes)
    assert any("recompute_place_fields(%s::uuid, ARRAY['hours', 'price_band'])" in s for s, _ in db.sql)


def test_takedown_all_uses_the_shared_purge_and_removes_menus():
    db = FakeDb()
    load.takedown_all(db)
    assert any("private.purge_source" in s for s, _ in db.sql)
    assert "DELETE FROM public.menus WHERE source = 'venue_site'" in db.writes()


def test_a_paused_source_makes_no_request_at_all():
    s = sites.load(SITES)
    report = run(s, make_fetcher(s, transport=NoWeb(), sleep=lambda x: None), PageMemory(None),
                 connect=lambda: None, source_on=lambda: False)
    assert report.state == "source_off" and report.pages == []


def test_the_run_stops_when_the_source_is_switched_off_mid_run(tmp_path):
    s = sites.load(SITES)
    web = FakeWeb({"https://jiko.example/menu": "<p>Mon 10:00-22:00</p>", "https://jiko.example/hours": "<p>x</p>"},
                  strict=False)
    db = FakeDb(source=(SRC, True, False))

    @contextmanager
    def connect():
        yield db

    report = run(s, make_fetcher(s, transport=web, sleep=lambda x: None), PageMemory(tmp_path / "m.json"),
                 connect=connect, source_on=lambda: True, data_dir=tmp_path)
    assert report.state == "stopped" and db.writes() == []
    assert len(report.pages) == 1  # nothing after the stop
