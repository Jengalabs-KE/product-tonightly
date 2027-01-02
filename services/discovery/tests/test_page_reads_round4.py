"""pxread1, one more repair: a correction that staff save on an event's page is no read, so old facts do not look freshly
checked. With it, three small ones from the same check. Made-up pages, people and names only. The Postgres tests press the
console's own buttons (`private.admin_event_edit`, `private.admin_queue_decide`).
"""

from __future__ import annotations

import json
import random
from collections import Counter

import pytest

from discovery.pii import ScanReport, scan_value
from discovery.writer import _name_shown

from test_page_reads import START
from test_page_reads_round2 import A, DAY, MINUTE, SHOW, pg, walk, when
from test_page_reads_round3 import DESK_STEPS, STAFF, TAKEN, Desk, event_of


class Editor(Desk):
    """The same desk, and the person also saves corrections on an event's page."""

    start = 7

    def __init__(self, tmp_path, both=True):
        super().__init__(tmp_path, both)
        self.pick = random.Random(self.start)

    def save(self, eid, changes):
        self.conn.execute("reset role")
        self.conn.execute("select private.admin_event_edit(?, ?, ?::jsonb)", (STAFF, eid, json.dumps(changes)))
        self.conn.execute("set role tonightly_discovery")
        self.pressed["save"] += 1

    def corrected(self):
        """One listing of those in the app gets one thing put right. What is typed is as old as the listing was then."""
        rows = self.conn.execute("select * from events where listing_status = 'live' order by created_at, id").fetchall()
        if not rows:
            return
        row, self.n = self.pick.choice(rows), self.n + 1
        what = self.pick.choice(["title", "title", "price", "starts", "acts"])
        changes, fact = {
            "title": ({"title": f"{row['title'].rstrip('!')}!"}, None),
            "price": ({"price_from_minor": (1000 + self.n) * 100}, ("price", 1000 + self.n)),
            "starts": ({"starts_at": (SHOW - self.n * MINUTE).isoformat()}, ("starts", SHOW - self.n * MINUTE)),
            "acts": ({"performers": [f"Made Up Guest {self.n}"]}, ("acts", f"Made Up Guest {self.n}")),
        }[what]
        if fact:
            self.typed, self.true[fact] = True, when(row, "last_checked")
        self.save(row["id"], changes)
        self.pressed[what] += 1
        self.shown()  # right after the click, and after the next run
        self.sync()


@pytest.fixture
def desk(tmp_path):
    w = Editor(tmp_path, both=False)
    yield w
    w.close()


# ------------------------------------------------------------------ major 1: a correction is no read (Postgres)


@pg
@pytest.mark.parametrize("then", ["other facts", "the same facts"])
def test_a_corrected_title_does_not_make_the_price_look_freshly_read(desk, then):
    desk.nightly()
    was = desk.listing()
    desk.at += DAY
    desk.save(was["id"], {"title": "Marula Night!"})
    now = desk.listing()
    assert now["title"] == "Marula Night!" and when(now, "last_checked") == when(now, "last_seen") == START
    if then == "other facts":
        desk.change(A)
    for _ in range(3):
        desk.nightly()
        now = desk.listing()
        assert (now["title"], now["price_from_minor"]) == ("Marula Night!", was["price_from_minor"])  # it keeps what the person saw
        assert when(now, "last_checked") == (START if then == "other facts" else desk.at)
        desk.at += DAY


EDITOR_STEPS = [*DESK_STEPS, *["corrected"] * 5]


def orders(tmp_path, seeds, monkeypatch) -> tuple[Counter, Counter]:
    """Walk one order for each seed. Any fact with a newer date than its own read fails there."""
    done: Counter = Counter()
    pressed: Counter = Counter()
    close = Desk.close
    monkeypatch.setattr(Editor, "close", lambda w: (pressed.update(w.pressed), close(w)))
    for seed in seeds:
        monkeypatch.setattr(Editor, "start", seed)
        monkeypatch.setattr(Editor, "first_unsure", seed % 4 < 2)
        monkeypatch.setattr(Editor, "tag", TAKEN[list(TAKEN)[seed % 15]][0])
        walk(tmp_path, seed, done, Editor, EDITOR_STEPS)
    return done, pressed


@pg
@pytest.mark.parametrize("part", range(2), ids=lambda p: f"part{p + 1}")
def test_with_corrections_in_any_order_no_fact_is_newer_than_its_own_read(tmp_path, part, monkeypatch):
    done, pressed = orders(tmp_path, range(2000 + part * 20, 2020 + part * 20), monkeypatch)
    assert all(pressed[x] >= 2 for x in ("title", "price", "starts", "acts", "merge", "publish")), (done, pressed)
    assert sum(n for step, n in done.items() if "moved the date" in step), done  # and the date does move where it may


# ------------------------------------------------------------------ minor 1: a listing that we joined


@pg
@pytest.mark.parametrize("same", [True, False])
@pytest.mark.parametrize("by", ["the job", "a person"])
def test_the_date_of_a_joined_listing_moves_on_each_night_only_with_its_own_facts(desk, by, same):
    p, old = desk.pages[A], START - 5 * DAY
    lid = desk.conn.execute(
        """insert into events (title, category, starts_at, venue_text, price_from_minor, currency, label, listing_status, city_id, last_seen, last_checked)
           values ('Marula Night', 'events', ?, 'Made Up Marula Hall', ?, 'KES', 'verified', 'live', ?, ?, ?) returning id""",
        (p["starts"].isoformat(), p["price"] * 100 if same else 90000, desk.writer.city_uuid, old.isoformat(), old.isoformat())).fetchone()[0]
    if by == "a person":
        desk.unsure()
    desk.nightly()
    if by == "a person":
        [row] = desk.waiting()
        desk.press(row, "merge", lid)
        desk.sync()
    assert (str(desk.main()["listing_id"]), desk.main()["listing_role"]) == (str(lid), "attached")
    for _ in range(3):
        desk.at += DAY
        desk.nightly()
        now = event_of(desk, lid)
        assert when(now, "last_seen") == desk.at and when(now, "last_checked") == (desk.at if same else old)
    desk.change(A)  # and when the page says something else, the date stops there
    desk.at += DAY
    desk.nightly()
    assert when(event_of(desk, lid), "last_checked") == (desk.at - DAY if same else old)


# ------------------------------------------------------------------ minor 2: names that are not in Latin letters


@pytest.mark.parametrize("one,other,same", [
    ("Made Up Events Ltd", "made-up  EVENTS, Ltd.", True), ("Café Marula", "Cafe Marula", True), (None, "", True),
    ("Тестовый клуб", "ТЕСТОВЫЙ  клуб", True), ("Тестовый клуб", "Другой клуб", False), ("測試", "範例", False), ("ሙከራ", "ናሙና", False),
    ("Club 測試", "Club 範例", False), ("測試", None, False), ("★", "♥", False), ("Marula", "Baobab", False)])
def test_two_names_are_the_same_only_when_they_are_so_as_written(one, other, same):
    assert (_name_shown(one) == _name_shown(other)) is same


@pg
@pytest.mark.parametrize("fact,shown,read", [
    ("organiser_name", "Тестовый клуб", "Другой клуб"), ("performers", ["測試"], ["範例"]), ("venue_text", "ሙከራ", "ናሙና")])
def test_a_listing_with_another_name_in_another_script_keeps_its_date(desk, fact, shown, read):
    desk.nightly()
    lid = desk.listing()["id"]
    desk.save(lid, {fact: shown, **({"place_id": None} if fact == "venue_text" else {})})
    row = event_of(desk, lid)
    facts = {k: row[k] for k in ("title", "starts_at", "ends_at", "price_from_minor", "currency", "place_id", "venue_text", "ticket_url",
                                 "organiser_name", "performers", "age_limit", "description")}
    assert desk.writer._shows_what_was_read(str(lid), facts)
    assert not desk.writer._shows_what_was_read(str(lid), {**facts, fact: read})


# ------------------------------------------------------------------ low: a random id is no phone number


@pytest.mark.parametrize("text,phone", [
    ("abcdef07-1234-4567-8abc-abcdefabcdef", False), ("candidate:abcdef07-1234-4567-8abc-abcdefabcdef", False),
    ("abcdef07-1234-4567-8abc-abcdefabcdef or 0712 345 678", True), ("ref x0712345678", True), ("0712-345-678", True)])
def test_the_scan_for_personal_data_takes_no_random_id_for_a_phone(text, phone):
    rep = ScanReport()
    scan_value("candidates", "x", "fields", {"note": text}, rep)
    assert [f["kind"] for f in rep.findings] == (["phone number"] if phone else [])
