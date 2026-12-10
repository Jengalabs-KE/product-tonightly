"""The duplicate planner and job (ps202). Pure Python: no database. Made-up places only."""

from __future__ import annotations

import contextlib

import pytest

from tonightly_ingest import dedupe
from tonightly_ingest.areas import AREAS
from tonightly_ingest.dedupe import Place, pair_key, plan
from tonightly_ingest.match import Venue

M = 1 / 111_000  # one metre in degrees of latitude
LAT, LNG = -1.2900, 36.8000


def place(key, name, north_m=0.0, *, category="drinks", status="open", phone=None, website=None,
          created="2026-06-01", overture=False, used=False, holds_merged=False, blocked=False,
          sources=None, brand=False) -> Place:
    v = Venue(key, name, LNG, LAT + north_m * M, category, status, phone, website, brand=brand, blocked=blocked)
    if sources is None:
        sources = {"overture"} if overture else set()
    return Place(v, created=created, overture=overture, used=used, holds_merged=holds_merged,
                 sources=frozenset(sources))


def merged_pairs(p):
    return {(m.kept, m.merged) for m in p.merges}


def asked(p):
    return {a.pair_key: a.reason for a in p.asks}


# Same venue: merged ------------------------------------------------------------------------------

def test_same_venue_from_two_sources_is_one_merge():
    ov = place("ov", "Test Rooftop Bar", 0, overture=True, created="2026-09-01")
    osm = place("osm", "Test Rooftop Bar", 25, created="2026-01-01")
    p = plan([ov, osm])
    # The Overture-keyed record is kept even though the other is older: its reloads refresh it.
    assert merged_pairs(p) == {("ov", "osm")}
    assert p.asks == []
    assert p.merges[0].score == 1.0
    assert p.merges[0].evidence["reason"] == "same_venue"


def test_same_venue_twice_from_one_source_is_one_merge_keeping_the_oldest():
    a = place("a", "Test Kahawa Corner", 0, category="food", overture=True, created="2026-03-01")
    b = place("b", "Test Kahawa Corner", 25, category="food", overture=True, created="2026-02-01")
    p = plan([a, b])
    assert merged_pairs(p) == {("b", "a")}


def test_spelling_variant_with_a_shared_unique_phone_is_merged():
    # Too far apart for the name alone (score 0.89 at 200 m); the phone only these two hold proves it.
    a = place("a", "Amani Gardens", 0, category="food", phone="+254 700 000 001", overture=True)
    b = place("b", "Amanni Gardenz", 200, category="food", phone="0700000001")
    assert merged_pairs(plan([a, b])) == {("a", "b")}
    # The same pair without the phone is not merged.
    bare_a, bare_b = place("a", "Amani Gardens", 0, category="food"), place("b", "Amanni Gardenz", 200, category="food")
    assert plan([bare_a, bare_b]).merges == []
    # A phone a third place also holds (a chain's call centre) proves nothing.
    c = place("c", "Test Other Venue", 3000, category="food", phone="0700000001")
    assert plan([a, b, c]).merges == []


def test_far_apart_same_name_is_left_alone():
    p = plan([place("a", "Test Dance Club", 0), place("b", "Test Dance Club", 2000)])
    assert p.merges == [] and p.asks == []


# Never merged blind ----------------------------------------------------------------------------

def test_sky_bar_and_sky_restaurant_are_never_auto_merged():
    p = plan([place("a", "Test Sky Bar", 0), place("b", "Test Sky Restaurant", 10, category="food")])
    assert p.merges == []
    assert set(asked(p)) <= {pair_key("a", "b")}  # at most a person looks


def test_numbered_branches_are_never_auto_merged():
    one, two = place("a", "Test Java House 1", 0, category="food"), place("b", "Test Java House 2", 20, category="food")
    p = plan([one, two])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "numbered_branch"}
    p = plan([place("a", "Test Java House", 0, category="food"), place("b", "Test Java House 2", 20, category="food")])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "numbered_branch"}


def test_two_branches_of_a_chain_in_a_row_go_to_a_person():
    # A is close to B, B is close to C, but A and C are too far apart to be one venue.
    a, b, c = (place(k, "Test Chicken Inn", n, category="food") for k, n in (("a", 0), ("b", 100), ("c", 200)))
    p = plan([a, b, c])
    assert p.merges == []
    reasons = asked(p)
    assert reasons[pair_key("a", "b")] == reasons[pair_key("b", "c")] == "two_candidates"
    assert reasons.get(pair_key("a", "c")) in (None, "weak_match")


def test_a_second_close_candidate_sends_the_pair_to_a_person():
    # Two copies of one venue, and a third record nearby that is nearly as good a match.
    a = place("a", "Test Mama Oliech", 0, category="food")
    b = place("b", "Test Mama Oliech", 20, category="food")
    c = place("c", "Test Mama Oliech", 180, category="food")  # 160 m from b: unsure, but a near tie
    p = plan([a, b, c])
    assert p.merges == []
    assert asked(p)[pair_key("a", "b")] == "two_candidates"


def test_open_and_closed_go_to_a_person():
    p = plan([place("a", "Test Lounge Nine", 0), place("b", "Test Lounge Nine", 10, status="closed_permanently")])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "status_conflict"}


# Used, claimed, split, removed -----------------------------------------------------------------

def test_a_used_record_is_kept_never_hidden():
    used = place("used", "Test Grill Corner", 0, category="food", used=True, created="2026-11-01")
    ov = place("ov", "Test Grill Corner", 10, category="food", overture=True, created="2026-01-01")
    assert merged_pairs(plan([used, ov])) == {("used", "ov")}


def test_two_used_records_go_to_a_person():
    a = place("a", "Test Grill Corner", 0, category="food", used=True, overture=True)
    b = place("b", "Test Grill Corner", 10, category="food", used=True)  # e.g. claimed, or has saves
    p = plan([a, b])
    assert p.merges == []
    ask = p.asks[0]
    assert (ask.keep, ask.hide, ask.reason) == ("a", "b", "used_record")


def test_a_pair_split_before_is_never_merged_or_asked_again():
    a, b = place("a", "Test Twin Bar", 0), place("b", "Test Twin Bar", 10)
    p = plan([a, b], split_pairs={pair_key("b", "a")})
    assert p.merges == [] and p.asks == []
    assert p.left["split_before"] == 1


def test_removed_and_held_places_are_left_alone():
    removed = place("r", "Test Gone Bar", 0, blocked=True, overture=True)
    live = place("l", "Test Gone Bar", 10)
    live2 = place("l2", "Test Gone Bar", 20)
    p = plan([removed, live, live2])
    # Nothing merges into or out of a removed or held place, and its live twins are not merged
    # with each other blind either: they may be the same venue coming back.
    assert p.merges == []
    assert all("r" not in a.pair_key.split("|") for a in p.asks)
    assert p.left["removed_or_held"] == 2


# Three or more copies --------------------------------------------------------------------------

def test_three_copies_end_with_one_kept_record_and_no_chain():
    ov = place("ov", "Test Carnivore Grill", 40, category="food", overture=True, created="2026-05-01")
    osm = place("osm", "Test Carnivore Grill", 0, category="food", created="2026-01-01")
    fsq = place("fsq", "Test Carnivore Grill", 20, category="food", created="2026-02-01")
    p = plan([osm, fsq, ov])
    assert merged_pairs(p) == {("ov", "osm"), ("ov", "fsq")}
    kept = {m.kept for m in p.merges}
    assert kept.isdisjoint({m.merged for m in p.merges})  # never A into B into C


def test_the_overture_record_is_kept_before_one_that_holds_merges():
    # The agreed order is used or claimed, then Overture, then oldest. A record that holds merges is
    # never hidden (no chains), so a person decides this pair.
    old = place("k", "Test Carnivore Grill", 0, category="food", holds_merged=True, created="2026-11-01")
    new = place("n", "Test Carnivore Grill", 15, category="food", overture=True, created="2026-01-01")
    p = plan([old, new])
    assert p.merges == []
    assert [(a.keep, a.hide, a.reason) for a in p.asks] == [("n", "k", "holds_merged")]


def test_a_record_that_holds_merges_is_kept_before_an_older_one_without():
    old = place("o", "Test Carnivore Grill", 0, category="food", created="2026-01-01")
    held = place("k", "Test Carnivore Grill", 15, category="food", holds_merged=True, created="2026-11-01")
    assert merged_pairs(plan([old, held])) == {("k", "o")}


# Runs ------------------------------------------------------------------------------------------

def test_a_second_plan_after_acting_finds_nothing_new():
    places = [
        place("ov", "Test Rooftop Bar", 0, overture=True), place("osm", "Test Rooftop Bar", 25),
        place("a", "Test Java House 1", 500, category="food"), place("b", "Test Java House 2", 520, category="food"),
    ]
    first = plan(places)
    assert len(first.merges) == 1 and len(first.asks) == 1
    hidden = {m.merged for m in first.merges}
    second = plan([p for p in places if p.key not in hidden], asked_pairs={a.pair_key for a in first.asks})
    assert second.merges == [] and second.asks == []
    assert second.left["already_asked"] == 1


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn
        self.rows: list = []

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.conn.log.append(sql)
        if "auto_merge_places" in sql and params[1] in self.conn.fail:
            raise RuntimeError("this place is already merged into another")
        if "FROM public.places p" in sql:
            self.rows = self.conn.places
        elif "RETURNING id" in sql:
            self.rows = [("cand-1",)]
        elif "FROM public.sources" in sql:
            self.rows = [("staff-src",)]
        else:
            self.rows = []

    def fetchall(self):
        return self.rows

    def fetchone(self):
        return self.rows[0] if self.rows else None


class FakeConn:
    def __init__(self, places, fail=()):
        self.places, self.fail, self.log = places, set(fail), []

    def cursor(self):
        return FakeCursor(self)

    @contextlib.contextmanager
    def transaction(self):
        yield


def row(key, name, north_m, overture=False, created="2026-06-01"):
    return (key, name, LNG, LAT + north_m * M, "drinks", "open", None, None, False, created, overture, False, False,
            ["overture"] if overture else ["osm"], False)


ROWS = [
    row("ov1", "Test Rooftop Bar", 0, overture=True), row("osm1", "Test Rooftop Bar", 25),
    row("ov2", "Test Garden Pub", 900, overture=True), row("osm2", "Test Garden Pub", 910),
    row("a", "Test Java House 1", 2000), row("b", "Test Java House 2", 2020),
]


def test_dry_run_writes_nothing_and_counts():
    conn = FakeConn(ROWS)
    report = dedupe.run(conn, AREAS["nairobi"], dry_run=True)
    assert report.planned["merge"] == 2 and report.planned["ask"] == 1
    assert report.merged == 0 and report.asked == 0
    assert all(sql.lstrip().upper().startswith("SELECT") for sql in conn.log)
    assert not any("auto_merge_places" in sql or "INSERT" in sql for sql in conn.log)


def test_one_bad_pair_does_not_stop_the_run():
    conn = FakeConn(ROWS, fail={"osm1"})
    report = dedupe.run(conn, AREAS["nairobi"])
    assert report.merged == 1 and report.asked == 1
    assert len(report.failed) == 1 and "osm1" in report.failed[0]


def test_limit_caps_what_is_acted_on():
    report = dedupe.run(FakeConn(ROWS), AREAS["nairobi"], limit=1)
    assert (report.merged, report.asked) == (1, 0)


def test_ask_rows_use_allowed_reason_codes_and_name_the_pair():
    conn = FakeConn(ROWS)
    dedupe.run(conn, AREAS["nairobi"])
    assert sum("INSERT INTO public.verification_queue" in sql for sql in conn.log) == 1
    ev = dedupe._ask_evidence(plan([place("a", "Test Java House 1", 0), place("b", "Test Java House 2", 20)]).asks[0])
    assert ev["dedupe_pair"] == "a|b" and {ev["keep_id"], ev["hide_id"]} == {"a", "b"}


def test_cli_needs_a_database_url(monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert dedupe.main(["--area", "nairobi", "--dry-run"]) == 2
    with pytest.raises(SystemExit):
        dedupe.main(["--area", "atlantis"])


# Two records of one source (finding 4) ----------------------------------------------------------

def test_same_source_same_name_120m_apart_is_asked_not_merged():
    a = place("a", "Test Chicken Hut", 0, category="food", overture=True)
    b = place("b", "Test Chicken Hut", 120, category="food", overture=True)
    p = plan([a, b])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "same_source_apart"}


def test_same_source_within_30m_is_merged():
    a = place("a", "Test Chicken Hut", 0, category="food", overture=True)
    b = place("b", "Test Chicken Hut", 28, category="food", overture=True)
    assert len(plan([a, b]).merges) == 1


def test_same_source_far_apart_with_a_unique_phone_is_merged():
    a = place("a", "Test Chicken Hut", 0, category="food", overture=True, phone="0700000042")
    b = place("b", "Test Chicken Hut", 120, category="food", overture=True, phone="+254 700 000 042")
    assert len(plan([a, b]).merges) == 1


def test_a_branded_pair_phone_is_no_proof():
    kw = {"category": "food", "sources": {"osm"}, "phone": "0700000042", "brand": True}
    a = place("a", "Test Chicken Hut", 0, **kw)
    b = place("b", "Test Chicken Hut", 120, **kw)
    p = plan([a, b])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "same_source_apart"}


def test_two_sources_120m_apart_still_merge_by_name():
    a = place("a", "Test Chicken Hut", 0, category="food", overture=True)
    b = place("b", "Test Chicken Hut", 120, category="food", sources={"osm"})
    assert len(plan([a, b]).merges) == 1


def test_a_joined_overture_place_and_an_osm_only_branch_120m_apart_is_asked_branded():
    # The Overture record the OSM loader joined to branch 1 reads as both sources (fix2, finding 1).
    kw = {"category": "food", "brand": True}
    a = place("a", "Test Chicken Hut", 0, overture=True, sources={"overture", "osm"}, **kw)
    b = place("b", "Test Chicken Hut", 120, sources={"osm"}, **kw)
    p = plan([a, b])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "same_source_apart"}


def test_a_joined_overture_place_and_an_osm_only_branch_140m_apart_is_asked_unbranded():
    a = place("a", "Test Chicken Hut", 0, category="food", overture=True, sources={"overture", "osm"})
    b = place("b", "Test Chicken Hut", 140, category="food", sources={"osm"})
    p = plan([a, b])
    assert p.merges == []
    assert asked(p) == {pair_key("a", "b"): "same_source_apart"}


# The ask row (finding 1) -------------------------------------------------------------------------

def test_an_ask_row_names_both_places_with_links_and_has_a_name():
    ask = plan([place("a", "Test Java House 1", 0), place("b", "Test Java House 2", 20)]).asks[0]
    ev, fields = dedupe._ask_evidence(ask), dedupe._ask_fields(ask)
    assert "Test Java House 1" in ev["text"] and "Test Java House 2" in ev["text"]
    assert "/places/a" in ev["text"] and "/places/b" in ev["text"]
    assert ev["url"] == f"/places/{ask.keep}"
    assert "Test Java House 1" in fields["name"] and "Test Java House 2" in fields["name"]


def test_the_asked_rule_counts_open_and_rejected_items_and_a_live_hold():
    sql = " ".join(dedupe.ASKED_SQL.split())
    assert "q.state IS DISTINCT FROM 'decided'" in sql  # open
    assert "c.decision = 'rejected'" in sql
    assert "c.decision = 'held' AND q.decided_at > now() - interval '7 days'" in sql
    assert "merged" not in sql  # a merge leaves one live record; nothing to count
