"""A person's answer to a partner feed question holds on every later run (pexm p1): two events a
person approved as different are never joined again on their shared ticket link, and in a feed with no
ids every answer to a moved time stores and shows the new time, with the old one kept in the history.

Made-up data only. The store tests run on SQLite and Postgres; the writer tests need Postgres.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from conftest import PG_URL
from test_partner_feeds import IMPORTER, NOW, PID, fetcher, load, partner_toml

from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.store import Store

LINK = "https://tickets.example/e/quiz-night"
DAY = "2026-12-09T"
TITLES = ["Quiz Night", "Salsa Social", "Open Mic", "Board Games", "Trivia Evening"]


def feed(tmp_path: Path, rows: list[dict], title: str = "Quiz Night"):
    """The city with one partner importer source and a JSON feed with no id column."""
    city = load(tmp_path, partner_toml(**IMPORTER))
    (tmp_path / "partner").mkdir(exist_ok=True)
    (tmp_path / "partner" / "brewhouse.settings.json").write_text(
        '{"partner": "Brewhouse Example", "format": "json", "feed": "f.json"}')
    base = {"title": title, "venue": "Brewhouse Example", "ticket_url": LINK}
    (tmp_path / "partner" / "f.json").write_text(json.dumps([{**base, **r} for r in rows]))
    return city


def at(hm: str) -> dict:
    return {"start": f"{DAY}{hm}:00+03:00"}


def read(tmp_path: Path, store: Store, rows: list[dict], n: int, title: str = "Quiz Night", **kw):
    """The nth run of the feed, n hours after NOW (every read has its own time, as real runs do)."""
    city = feed(tmp_path, rows, title)
    now = NOW + timedelta(hours=n)
    report = run(city, "all", store=store, fetcher=fetcher(OptOutList()), optout=OptOutList(), now=now,
                 data_dir=tmp_path, dry_run=False, link_check=False, **kw)
    assert report.errors == []
    return report, now


def items(store: Store) -> list[dict]:
    return [dict(r) for r in store.db.execute("select id, start_at, visibility from discovery_items order by id").fetchall()]


def local(value) -> str:
    d = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
    return d.astimezone(NOW.tzinfo).strftime("%H:%M")


def moves(store: Store, item_id: str) -> list[tuple[str, str]]:
    out = []
    for h in store.history_for(item_id):
        if h["action"] == "time_moved":
            d = json.loads(h["detail"]) if isinstance(h["detail"], str) else h["detail"]
            out.append((local(d["from"]), local(d["to"])))
    return out


# ---------------------------------------------------------------- a moved time, no ids


def moved(tmp_path, store, title, new):
    """Listed at 19:00, approved by a person; the feed then moves it. Returns (old id, new id)."""
    read(tmp_path, store, [at("19:00")], 0, title)
    (old,) = items(store)
    store.resolve(old["id"], "approved", "ops-1", NOW)
    read(tmp_path, store, [at(new)], 1, title)
    (other,) = [i for i in items(store) if i["id"] != old["id"]]
    assert other["visibility"] == "pending"
    return old["id"], other["id"]


@pytest.mark.parametrize("answer", ["merged", "approved", "edited", "merged_the_other_way"])
@pytest.mark.parametrize("new", ["18:00", "19:30", "20:30"])
@pytest.mark.parametrize("title", TITLES)
def test_every_answer_to_a_moved_time_stores_the_new_time(tmp_path, make_store, title, new, answer):
    store = make_store()
    old, other = moved(tmp_path, store, title, new)
    when = NOW + timedelta(hours=2)
    if answer == "merged":
        store.resolve(other, "merged", "ops-1", when, same_as=old)
    elif answer == "merged_the_other_way":
        store.resolve(old, "merged", "ops-1", when, same_as=other)
    else:
        store.resolve(other, answer, "ops-1", when)
    kept = other if answer == "merged_the_other_way" else old
    for n in (3, 4, 5):  # three runs of the same feed
        read(tmp_path, store, [at(new)], n, title)
        (row,) = items(store)
        assert (row["id"], local(row["start_at"]), row["visibility"]) == (kept, new, "live")
        assert local(store.item(kept).start) == new
        assert not store.has_open_queue(kept)
    assert moves(store, kept) == [("19:00", new)]


def test_two_events_both_still_in_the_feed_are_not_taken_for_a_moved_time(tmp_path, make_store):
    """A second showing added beside the first is a new event: approving it never moves the first."""
    store = make_store()
    read(tmp_path, store, [at("19:00")], 0)
    (first,) = items(store)
    store.resolve(first["id"], "approved", "ops-1", NOW)
    read(tmp_path, store, [at("19:00"), at("20:30")], 1)
    (second,) = [i for i in items(store) if i["id"] != first["id"]]
    store.resolve(second["id"], "approved", "ops-1", NOW + timedelta(hours=1))
    for n in (2, 3, 4):
        read(tmp_path, store, [at("19:00"), at("20:30")], n)
        assert sorted((local(i["start_at"]), i["visibility"]) for i in items(store)) == [("19:00", "live"), ("20:30", "live")]
    assert moves(store, first["id"]) == []


# ---------------------------------------------------------------- two events a person told apart

BRANCHES = {
    "two addresses": [{**at("19:00"), "address": "Westlands Road"}, {**at("19:00"), "address": "Ngong Road"}],
    "two branch names": [{**at("19:00"), "venue": "Java House Westlands"}, {**at("19:00"), "venue": "Java House Ngong Road"}],
}


@pytest.mark.parametrize("rows", list(BRANCHES.values()), ids=list(BRANCHES))
def test_approving_both_is_remembered(tmp_path, make_store, rows):
    store = make_store()
    read(tmp_path, store, rows, 0)
    a, b = [i["id"] for i in items(store)]
    store.resolve(a, "approved", "ops-1", NOW)
    store.resolve(b, "approved", "ops-1", NOW)
    apart, _ = store.merge_rules()
    assert frozenset((a, b)) in apart
    for n in (1, 2, 3):
        read(tmp_path, store, rows, n)
        assert [(i["id"], i["visibility"]) for i in items(store)] == [(a, "live"), (b, "live")]


def test_a_same_answer_on_a_moved_time_nobody_approved_lists_nothing(tmp_path, make_store):
    store = make_store()
    read(tmp_path, store, [at("19:00")], 0)
    (old,) = items(store)
    read(tmp_path, store, [at("20:30")], 1)
    (other,) = [i for i in items(store) if i["id"] != old["id"]]
    store.resolve(other["id"], "merged", "ops-1", NOW + timedelta(hours=2), same_as=old["id"])
    (row,) = items(store)
    assert (local(row["start_at"]), row["visibility"]) == ("20:30", "pending")


def test_a_later_same_answer_still_wins_over_an_earlier_approval(tmp_path, make_store):
    store = make_store()
    rows = BRANCHES["two addresses"]
    read(tmp_path, store, rows, 0)
    a, b = [i["id"] for i in items(store)]
    store.resolve(a, "approved", "ops-1", NOW)
    store.resolve(b, "approved", "ops-1", NOW)
    store.resolve(b, "merged", "ops-1", NOW + timedelta(minutes=5), same_as=a)
    for n in (1, 2, 3):
        read(tmp_path, store, rows, n)
        assert [i["id"] for i in items(store)] == [a]


# ---------------------------------------------------------------- the writer (Postgres)

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


@pytest.fixture
def live(tmp_path):
    from discovery.db import connect_postgres
    from discovery.writer import LiveWriter

    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    store = Store(conn=conn)
    writer = LiveWriter(store, feed(tmp_path, [at("19:00")]))
    writer.ensure_sources(NOW)
    yield tmp_path, store, writer
    conn.raw.rollback()
    conn.close()


def tick(live, rows: list[dict], n: int):
    tmp_path, store, writer = live
    _, now = read(tmp_path, store, rows, n, known_venues=writer.known_venues(), stopped=writer.stopped())
    sync = writer.sync(now)
    assert not sync.errors, sync.errors
    return sync


def listings(store) -> list[tuple[str, str]]:
    """(local start, venue) of every live listing from the made-up feed."""
    rows = store.db.execute("select starts_at, venue_text from events where listing_status = 'live' and title = 'Quiz Night'")
    return sorted((local(r["starts_at"]), r["venue_text"]) for r in rows.fetchall())


def pending(store) -> str:
    (row,) = store.db.execute("select id from discovery_items where visibility = 'pending'").fetchall()
    return row["id"]


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("rows", list(BRANCHES.values()), ids=list(BRANCHES))
def test_the_writer_never_joins_two_events_a_person_approved(live, rows):
    _, store, _ = live
    tick(live, rows, 0)
    a, b = [i["id"] for i in items(store)]
    store.resolve(a, "approved", "ops-1", NOW)
    tick(live, rows, 1)  # the first is listed
    store.resolve(b, "approved", "ops-1", NOW + timedelta(hours=1))
    want = sorted((local(r["start"]), r.get("venue", "Brewhouse Example")) for r in rows)
    for n in (2, 3, 4):
        tick(live, rows, n)
        assert listings(store) == want
        got = [store.get(i) for i in (a, b)]
        assert [g["visibility"] for g in got] == ["live", "live"]
        assert got[0]["listing_id"] != got[1]["listing_id"] and [g["listing_role"] for g in got] == ["created", "created"]


@pytest.mark.postgres
@pg
def test_the_second_events_card_leaves_off_a_ticket_link_another_listing_holds(live):
    _, store, _ = live
    rows = BRANCHES["two addresses"]
    tick(live, rows, 0)
    a, b = [i["id"] for i in items(store)]
    store.resolve(a, "approved", "ops-1", NOW)
    tick(live, rows, 1)
    (row,) = store.db.execute("""select c.fields, c.evidence from candidates c join verification_queue v
                                   on v.candidate_id = c.id where v.state = 'open'""").fetchall()
    fields, evidence = [v if isinstance(v, dict) else json.loads(v) for v in (row["fields"], row["evidence"])]
    assert "ticket_url" not in fields
    assert any("ticket link is already on another listing" in n for n in evidence["notes"])


def listed_then_moved(live, new: str) -> tuple[str, str]:
    _, store, _ = live
    tick(live, [at("19:00")], 0)
    (old,) = items(store)
    store.resolve(old["id"], "approved", "ops-1", NOW)
    tick(live, [at("19:00")], 1)
    assert listings(store) == [("19:00", "Brewhouse Example")]
    tick(live, [at(new)], 2)
    return old["id"], pending(store)


def shows(live, old: str, new: str):
    _, store, _ = live
    for n in (4, 5, 6):
        tick(live, [at(new)], n)
        assert listings(store) == [(new, "Brewhouse Example")]
    assert moves(store, old) == [("19:00", new)]


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("answer", ["merged", "approved"])
@pytest.mark.parametrize("new", ["18:00", "20:30"])
def test_the_listing_shows_the_new_time_after_a_command_line_answer(live, new, answer):
    _, store, _ = live
    old, other = listed_then_moved(live, new)
    when = NOW + timedelta(hours=3)
    store.resolve(other, answer, "ops-1", when, same_as=old if answer == "merged" else None)
    tick(live, [at(new)], 3)
    shows(live, old, new)


def console(store, item_id: str, decision: str, into: str | None = None):
    """What admin_queue_decide leaves behind for the writer to pull."""
    (row,) = store.db.execute("select candidate_id from discovery_queue where item_id = ? and resolved_at is null",
                              (item_id,)).fetchall()
    cand = row["candidate_id"]
    store.db.execute("""update verification_queue set state = 'decided', decision = ?, decided_at = now(),
                              decided_by = gen_random_uuid() where candidate_id = ?""", (decision, cand))
    if into:
        store.db.execute("update candidates set decision = 'merged', match_id = ? where id = ?", (into, cand))


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("new", ["18:00", "20:30"])
def test_the_listing_shows_the_new_time_after_merge_in_the_console(live, new):
    _, store, _ = live
    old, other = listed_then_moved(live, new)
    console(store, other, "merge", into=store.get(old)["listing_id"])
    tick(live, [at(new)], 3)
    shows(live, old, new)


@pytest.mark.postgres
@pg
def test_the_queue_card_says_why_a_person_is_asked(live):
    _, store, _ = live
    listed_then_moved(live, "20:30")
    (row,) = store.db.execute("""select c.evidence, c.match_id from candidates c join verification_queue v
                                   on v.candidate_id = c.id where v.state = 'open'""").fetchall()
    evidence = row["evidence"] if isinstance(row["evidence"], dict) else json.loads(row["evidence"])
    notes = " | ".join(evidence["notes"])
    assert "sources disagree on" in notes and "new time" in notes
    assert row["match_id"] is not None


def test_the_reason_names_what_disagrees(tmp_path):
    store = Store()
    report, _ = read(tmp_path, store, BRANCHES["two addresses"], 0)
    for r in report.rows:
        (why,) = [w for w in r.reasons if w.startswith("possible duplicate of ")]
        assert "sources disagree on" in why and "Westlands Road" in why and "Ngong Road" in why


def test_words_inside_a_duplicate_reason_add_no_reason_code():
    from discovery.writer import reason_codes

    why = "possible duplicate of x (score 0.75): sources disagree on the venue (The Closed Door or The Partnership Hall)"
    assert reason_codes([why]) == ["mid_confidence"]
    assert reason_codes(["same event as a live listing? the venue (Closed Door)"]) == ["mid_confidence"]
    assert PID  # the fixtures above are the made-up partner only
