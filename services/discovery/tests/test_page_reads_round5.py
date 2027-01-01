"""pxread1, round 5: our own short text about an event names its price, so it must be as true as the date beside it. While
the text is still one that the program wrote, it follows the facts shown; a text that a person typed stays, and holds the
date. Made-up pages, people and names only. The Postgres tests press the console's own buttons.
"""

from __future__ import annotations

import json
import re
from collections import Counter

import pytest

from test_page_reads import START
from test_page_reads_round2 import A, DAY, SHOW, pg, walk, when
from test_page_reads_round3 import TAKEN, Desk
from test_page_reads_round4 import EDITOR_STEPS, Editor

NAMED = re.compile(r"From KES ([0-9,]+)\.")


def named(row) -> int | None:
    found = NAMED.search(row["description"] or "")
    return int(found[1].replace(",", "")) if found else None


@pytest.fixture
def desk(tmp_path):
    w = Editor(tmp_path, both=False)
    yield w
    w.close()


def page_facts(w) -> dict:
    p = w.pages[A]
    return {"price_from_minor": p["price"] * 100, "starts_at": p["starts"].isoformat(), "performers": [p["acts"]]}


def published(w, by: str) -> str:
    """The night is in the app, its text is ours, and a person has touched it: from then on the job keeps its facts."""
    if by == "the job":
        w.nightly()
        w.save(w.listing()["id"], {"title": "Marula Night!"})
    elif by == "the job, written again":
        w.nightly()
        w.at += DAY
        w.change(A)
        w.nightly()
        w.save(w.listing()["id"], {"title": "Marula Night!"})
    else:
        w.unsure()
        w.nightly()
        [row] = w.waiting()
        edits = json.dumps({"price_from_minor": 777700}) if by == "a person, with another price" else None
        w.press(row, "edit_publish" if edits else "publish", edits=edits)
        w.sync()
    return w.listing()["id"]


# ------------------------------------------------------------------ major 1: the text follows the facts shown (Postgres)


@pg
@pytest.mark.parametrize("by", ["the job", "the job, written again", "a person", "a person, with another price"])
def test_our_own_text_names_the_price_that_staff_put_right(desk, by):
    lid = published(desk, by)
    assert named(desk.listing()) == (desk.listing()["price_from_minor"] // 100)
    desk.at += DAY
    desk.change(A)
    desk.nightly()
    desk.save(lid, page_facts(desk))
    for _ in range(2):
        desk.at += DAY
        desk.nightly()
        now = desk.listing()
        assert named(now) == desk.pages[A]["price"] and now["price_from_minor"] == desk.pages[A]["price"] * 100
        assert now["description"].startswith("Events at Made Up Marula Hall") and when(now, "last_checked") == desk.at


@pg
@pytest.mark.parametrize("price,says", [(550000, " From KES 5,500."), (0, " Free entry."), (None, "")])
def test_our_own_text_names_what_staff_typed_and_the_date_stays(desk, price, says):
    lid = published(desk, "the job")
    head = desk.listing()["description"].split(" From ")[0]
    desk.at += DAY
    desk.save(lid, {"price_from_minor": price})
    desk.nightly()
    now = desk.listing()
    assert now["description"] == head + says and when(now, "last_checked") == START


@pg
@pytest.mark.parametrize("how", ["created", "approved", "attached"])
def test_a_text_that_a_person_typed_is_never_touched_and_holds_the_date(desk, how):
    typed = "A made-up evening under the marula tree. From KES 900."
    if how == "attached":
        desk.conn.execute(
            """insert into events (title, category, starts_at, venue_text, price_from_minor, currency, description, label, listing_status,
                                   city_id, last_seen, last_checked) values ('Marula Night', 'events', ?, 'Made Up Marula Hall', ?, 'KES', ?,
                                   'verified', 'live', ?, ?, ?)""",
            (desk.pages[A]["starts"].isoformat(), desk.pages[A]["price"] * 100, typed, desk.writer.city_uuid, START.isoformat(), START.isoformat()))
        desk.nightly()
        assert desk.main()["listing_role"] == "attached"
    else:
        lid = published(desk, "the job" if how == "created" else "a person")
        desk.conn.execute("reset role")  # the event's page has no field for the text yet
        desk.conn.execute("update events set description = ? where id = ?", (typed, lid))
        desk.conn.execute("set role tonightly_discovery")
    for changes in (False, True):
        desk.at += DAY
        if changes:
            desk.change(A)
        desk.nightly()
        now = desk.listing()
        assert now["description"] == typed and when(now, "last_checked") == START


# ------------------------------------------------------------------ the random orders, with the text among the facts


class Teller(Editor):
    """The person also puts price and start right, to what the page says now. The price in our text is a fact as well."""

    texts = 0

    def righted(self):
        row = self.listing()
        if not row:
            return
        item = self.store.item(self.main()["id"])  # the facts as last read, of one page or of two
        facts = {"price_from_minor": int(item.price_min) * 100, "starts_at": item.start.isoformat()}
        if item.performers and set(item.performers) != set(row["performers"]):
            facts["performers"] = list(item.performers)
        for f in [("price", item.price_min), ("starts", item.start), *(("acts", a) for a in item.performers)]:
            self.true.setdefault(f, when(row, "last_checked"))
        self.typed = True
        self.save(row["id"], facts)
        self.pressed["right"] += 1
        self.shown()
        self.sync()

    def shown(self):
        super().shown()
        for row in self.conn.execute("select * from events where listing_status = 'live'").fetchall():
            price = named(row)
            if price is not None:
                assert when(row, "last_checked") <= self.true["price", price], ("text", row["description"])
                self.pressed["text"] += 1


TELLER_STEPS = [*EDITOR_STEPS, *["righted"] * 6]


@pg
@pytest.mark.parametrize("part", range(7), ids=lambda p: f"part{p + 1}")
def test_in_any_order_no_price_in_our_text_and_no_fact_is_newer_than_its_own_read(tmp_path, part, monkeypatch):
    done: Counter = Counter()
    pressed: Counter = Counter()
    close = Desk.close
    monkeypatch.setattr(Teller, "close", lambda w: (pressed.update(w.pressed), close(w)))
    for seed in range(5000 + part * 40, 5040 + part * 40):
        monkeypatch.setattr(Teller, "start", seed)
        monkeypatch.setattr(Teller, "first_unsure", seed % 4 < 2)
        monkeypatch.setattr(Teller, "tag", TAKEN[list(TAKEN)[seed % 15]][0])
        walk(tmp_path, seed, done, Teller, TELLER_STEPS)
    assert pressed["right"] >= 5 and pressed["price"] >= 2 and pressed["text"] >= 100, (done, pressed)
    assert sum(n for step, n in done.items() if "moved the date" in step), done
