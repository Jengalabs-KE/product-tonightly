"""pxread1, the last repair: the mark of a page sees every data block that the reader sees, and a click in the console is
no read. Made-up pages only. The Postgres tests press the console's own buttons (`private.admin_queue_decide`).
"""

from __future__ import annotations

import inspect
import random
from collections import Counter

import pytest

from discovery import datablocks, pages
from discovery.adapters import jsonld
from discovery.adapters.jsonld import extract_jsonld
from discovery.fetch import Response
from discovery.pages import content_hash, page_mark

from conftest import NOW
from test_page_reads import PAGE, START, World, recheck
from test_page_reads_round2 import A, DAY, HOUR, SATURDAY, STEPS, Way, dates, pg, walk, when

BLOCK = '{"@type": "Event", "name": "Marula Night", "offers": {"price": %d}}'
# How a page may write the block, and our reader takes it. The two parts stand before and after the JSON.
TAKEN = {
    "usual": ('<script type="application/ld+json">', "</script>"),
    "one quote": ("<script type='application/ld+json'>", "</script>"),
    "no quotes": ("<script type=application/ld+json>", "</script>"),
    "no quotes, more behind": ("<script type=application/ld+json id=x>", "</script>"),
    "character set": ('<script type="application/ld+json; charset=utf-8">', "</script>"),
    "character set, no space": ('<script type="application/ld+json;charset=UTF-8">', "</script>"),
    "spaces around the =": ('<script type = "application/ld+json">', "</script>"),
    "spaces and no quotes": ("<script type = application/ld+json >", "</script>"),
    "new lines in the tag": ('<script\n  type="application/ld+json"\n>', "</script>"),
    "a slash before the type": ('<script/type="application/ld+json">', "</script>"),
    "capitals": ('<SCRIPT TYPE="Application/LD+JSON">', "</SCRIPT>"),
    "a sign as a code": ('<script type="application/ld&#43;json">', "</script>"),
    "others before": ('<script async class="yoast" data-x="1" type="application/ld+json">', "</script>"),
    "a > in another": ('<script data-x="a > b" type="application/ld+json">', "</script>"),
    "a longer type": ('<script type="application/ld+json-x">', "</script>"),
    "space in the end tag": ('<script type="application/ld+json">', "</script >"),
    "in a comment sign": ('<script type="application/ld+json"><!--', "--></script>"),
    "in CDATA": ('<script type="application/ld+json"><![CDATA[', "]]></script>"),
}
# And what it does not take: no fact comes from there, so the mark need not look at it.
NOT_TAKEN = {
    "no type": ("<script>", "</script>"),
    "plain JSON": ('<script type="application/json">', "</script>"),
    "a script": ('<script type="text/javascript">', "</script>"),
    "a space before the type": ('<script type=" application/ld+json">', "</script>"),
    "another name": ('<script data-type="application/ld+json">', "</script>"),
    "taken out by a comment": ('<!-- <script type="application/ld+json">', "</script> -->"),
}


def page(spelling: tuple[str, str], price: int, text="Music in the garden.") -> str:
    return f"<html><head>{spelling[0]}{BLOCK % price}{spelling[1]}</head><main><h1>Marula Night</h1><p>{text}</p></main></html>"


def of(html: str) -> Response:
    return Response(PAGE, 200, html)


# ------------------------------------------------------------------ major 1: one place says what a data block is


@pytest.mark.parametrize("how", TAKEN)
def test_a_changed_price_is_seen_however_the_block_is_written(tmp_path, how):
    before, after = page(TAKEN[how], 1000), page(TAKEN[how], 2500)
    assert [n["offers"]["price"] for n in extract_jsonld(before)] == [1000]  # the reader takes it
    assert page_mark(of(before)) != page_mark(of(after)) and content_hash(of(before)) != content_hash(of(after))
    for says, moves in ((after, False), (before, True)):
        w = World(tmp_path / str(moves), {PAGE: (200, says)}) if (tmp_path / str(moves)).mkdir() is None else None
        w.event("a", SATURDAY)
        w.facts_from(before)
        recheck(w)
        assert dates(w, "evt_a") == (START if moves else NOW, START)


@pytest.mark.parametrize("how", NOT_TAKEN)
def test_what_the_reader_leaves_is_no_part_of_the_mark(how):
    before, after = page(NOT_TAKEN[how], 1000), page(NOT_TAKEN[how], 2500)
    assert extract_jsonld(before) == [] == datablocks.data_blocks(before)
    assert page_mark(of(before)) == page_mark(of(after)) and content_hash(of(before)) == content_hash(of(after))


def test_a_block_with_no_end_gives_no_fact_and_its_change_still_counts():
    before, after = (f'<main>Marula Night</main><script type="application/ld+json">{BLOCK % p}' for p in (1000, 2500))
    assert extract_jsonld(before) == [] and page_mark(of(before)) != page_mark(of(after))


def test_the_reader_and_the_marks_ask_the_same_place(monkeypatch):
    """Take the place away, and both are blind: neither has a rule of its own that could part from the other."""
    usual = page(TAKEN["usual"], 1000), page(TAKEN["usual"], 2500)
    assert jsonld.data_blocks is pages.data_blocks is datablocks.data_blocks
    for module in (jsonld, pages):
        monkeypatch.setattr(module, "data_blocks", lambda html: [])
        assert "ld+json" not in inspect.getsource(module).lower()
    assert extract_jsonld(usual[0]) == [] and page_mark(of(usual[0])) == page_mark(of(usual[1]))


def test_words_behind_an_unusual_end_tag_are_read_too():
    before, after = (f"<main><script>1</script ><p>KES {p}</p><script>2</script></main>" for p in (1000, 2500))
    assert page_mark(of(before)) != page_mark(of(after))


def test_a_page_that_cannot_be_taken_apart_counts_as_changed_by_any_change(monkeypatch):
    def broken(html):
        raise AssertionError("made up")

    monkeypatch.setattr(pages, "data_blocks", broken)
    before, after = page(TAKEN["usual"], 1000), page(TAKEN["usual"], 2500)
    assert page_mark(of(before)) == page_mark(of(before)) != page_mark(of(after))
    assert content_hash(of(before)) == content_hash(of(before)) != content_hash(of(after))


# ------------------------------------------------------------------ major 2, minor 2: the buttons of the console (Postgres)

STAFF = "00000000-0000-4000-8000-0000000000c1"


class Desk(Way):
    """The same way, and a person at the console. `unsure`: from now on our finds go to that person."""

    first_unsure = False

    def __init__(self, tmp_path, both=True):
        super().__init__(tmp_path, both)
        self.pick = random.Random(7)
        self.pressed: Counter = Counter()
        self.usual = self.city.rules.publish_at
        self.conn.execute("reset role")
        self.conn.execute("insert into auth.users (id, email) values (?, 'desk@example.test')", (STAFF,))
        self.conn.execute("insert into users (id, handle, first_name) values (?, 'made_up_desk', 'Test Desk') on conflict (id) do nothing", (STAFF,))
        self.conn.execute("insert into staff_roles (user_id, role) values (?, 'curator')", (STAFF,))
        self.conn.execute("set role tonightly_discovery")
        if self.first_unsure:
            self.unsure()

    def unsure(self):
        self.city.rules.publish_at = 1.1 if self.city.rules.publish_at == self.usual else self.usual

    def waiting(self):
        return self.conn.execute("""select v.id, q.item_id, i.listing_id from verification_queue v join discovery_queue q on q.candidate_id = v.candidate_id
                                     join discovery_items i on i.id = q.item_id
                                    where v.state <> 'decided' and q.resolved_at is null order by v.id""").fetchall()

    def press(self, row, decision, into=None, edits=None):
        self.conn.execute("reset role")
        self.conn.execute("select private.admin_queue_decide(?, ?, ?, ?::jsonb, ?)", (STAFF, row["id"], decision, edits, into))
        self.conn.execute("set role tonightly_discovery")
        self.pressed[decision] += 1

    def console(self):
        """A person takes what waits: joins it to the listing it belongs to, or publishes it. When nothing waits, page A
        changes and tonight's run is unsure of it."""
        if not self.waiting():
            if self.city.rules.publish_at == self.usual:
                self.unsure()
            self.change(A)
            self.nightly()
        for row in self.waiting():
            url = self.store.item(row["item_id"]).ticket_url  # one event per ticket link: the console refuses a second
            holds = self.conn.execute("select id from events where ticket_url = ? and listing_status <> 'removed'", (url,)).fetchone()
            others = self.conn.execute("select id from events where listing_status = 'live' order by created_at, id").fetchall()
            into = row["listing_id"] or (holds[0] if holds else others[0][0] if others and self.pick.random() < 0.5 else None)
            self.press(row, "merge" if into else "publish", into)
            self.shown()  # before the next run too
        self.sync()

    def shown(self):
        """Every listing a person sees: no fact is newer than its own read, also right after the click."""
        for row in self.conn.execute("select * from events where listing_status = 'live'").fetchall():
            facts = [("price", (row["price_from_minor"] or 0) / 100), ("starts", when(row, "starts_at")), *(("acts", a) for a in row["performers"])]
            for f in facts:
                assert f not in self.true or when(row, "last_checked") <= self.true[f], f

    def check(self, trail):
        super().check(trail)
        self.shown()


@pytest.fixture
def desk(tmp_path):
    w = Desk(tmp_path, both=False)
    yield w
    w.close()


def event_of(w, eid):
    return w.conn.execute("select * from events where id = ?", (eid,)).fetchone()


@pg
@pytest.mark.parametrize("then", ["other facts", "the same facts"])
def test_joining_a_find_to_our_own_waiting_listing_leaves_its_date(desk, then):
    desk.nightly()
    was = desk.listing()
    desk.unsure()
    desk.at += DAY
    desk.change(A)
    desk.nightly()  # the find changed and goes to a person; the listing waits with its older facts
    [row] = desk.waiting()
    assert event_of(desk, was["id"])["listing_status"] == "hidden" and str(row["listing_id"]) == str(was["id"])
    desk.press(row, "merge", was["id"])
    now = event_of(desk, was["id"])
    assert now["price_from_minor"] == was["price_from_minor"] and when(now, "last_checked") == START
    assert when(now, "last_seen") == START + DAY  # that night's page did name it
    if then == "the same facts":
        desk.pages[A].update(price=was["price_from_minor"] // 100, starts=when(was, "starts_at"), acts=was["performers"][0], made=desk.at + HOUR)
        desk.at += DAY
        desk.nightly()
        assert when(desk.listing(), "last_checked") == desk.at
    else:
        for _ in range(3):
            desk.sync()
            assert desk.listing()["price_from_minor"] == was["price_from_minor"] and when(desk.listing(), "last_checked") == START
            desk.at += DAY
            desk.nightly()


@pg
@pytest.mark.parametrize("edits", [None, '{"title": "Marula Night, garden"}'])
def test_a_find_that_is_published_has_the_time_of_its_read(desk, edits):
    desk.unsure()
    desk.nightly()
    [row] = desk.waiting()
    desk.at += 20 * HOUR
    desk.press(row, "edit_publish" if edits else "publish", edits=edits)
    [made] = desk.conn.execute("select * from events where listing_status = 'live'").fetchall()
    assert when(made, "last_checked") == when(made, "last_seen") == when(made, "first_seen") == START
    desk.change(A)  # and the next read, before any run in between, finds other facts
    desk.at += 4 * HOUR
    desk.nightly()
    now = desk.listing()
    assert str(now["id"]) == str(made["id"]) and now["price_from_minor"] == made["price_from_minor"] and when(now, "last_checked") == START


@pg
def test_a_find_of_two_pages_is_published_with_the_older_read(tmp_path):
    w = Desk(tmp_path)
    try:
        w.unsure()
        w.nightly()
        w.down = True  # page A is not answered on the second night
        w.at += DAY
        w.nightly()
        [row] = w.waiting()
        assert len(w.store.item(row["item_id"]).sources) == 2
        w.press(row, "publish")
        [made] = w.conn.execute("select * from events where listing_status = 'live'").fetchall()
        assert made["performers"] and when(made, "last_checked") == START  # page A named the band, a day ago
    finally:
        w.close()


@pg
@pytest.mark.parametrize("how", ["no quotes", "character set", "spaces around the ="])
def test_an_unusual_block_the_whole_way_to_the_listing(desk, how):
    desk.tag = TAKEN[how][0]
    desk.nightly()
    was = desk.listing()
    desk.at += DAY
    desk.recheck()
    assert when(desk.listing(), "last_checked") == START + DAY
    desk.at += DAY
    desk.change(A)
    desk.recheck()
    now = desk.listing()
    assert now["price_from_minor"] == was["price_from_minor"] and when(now, "last_checked") == START + DAY


DESK_STEPS = [*STEPS, *["unsure"] * 3, *["console"] * 4]


@pg
@pytest.mark.parametrize("part", range(4), ids=lambda p: f"part{p + 1}")
def test_with_a_person_at_the_console_no_fact_is_newer_than_its_own_read(tmp_path, part, monkeypatch):
    done: Counter = Counter()
    pressed: Counter = Counter()
    close = Desk.close
    monkeypatch.setattr(Desk, "close", lambda w: (pressed.update(w.pressed), close(w)))
    for seed in range(1000 + part * 20, 1020 + part * 20):
        monkeypatch.setattr(Desk, "first_unsure", seed % 4 < 2)
        monkeypatch.setattr(Desk, "tag", TAKEN[list(TAKEN)[seed % 15]][0])
        walk(tmp_path, seed, done, Desk, DESK_STEPS)
    assert all(done[s] >= 3 for s in DESK_STEPS) and pressed["merge"] >= 3 and pressed["publish"] >= 3, (done, pressed)
    assert done["nightly moved the date"], done
