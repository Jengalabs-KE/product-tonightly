"""The four majors of the check of pexm p1 (pexmc fix1): a second showing is not a moved time, "these
are two events" holds after a move or an undo, a person's "same event" stores and shows the new time
whatever else changed, and Publish on a moved time keeps the ticket link.

Made-up data only. The store tests run on SQLite and Postgres; the writer tests need Postgres.
"""

from __future__ import annotations

import json
from datetime import timedelta

import pytest
from test_partner_answers import (  # noqa: F401 (live is a fixture)
    LINK, NOW, at, console, items, live, listed_then_moved, listings, local, moved, moves, pg, read, shows, tick,
)


def starts(store) -> list[tuple[str, str]]:
    return sorted((local(i["start_at"]), i["visibility"]) for i in items(store))


# ---------------------------------------------------------------- 1. a second showing


def test_a_second_showing_is_not_taken_for_a_moved_time(tmp_path, make_store):
    """19:00 and 20:30 are listed together; 19:00 sells out and leaves the feed."""
    store = make_store()
    read(tmp_path, store, [at("19:00"), at("20:30")], 0)
    first, second = [i["id"] for i in sorted(items(store), key=lambda i: str(i["start_at"]))]
    store.resolve(first, "approved", "ops-1", NOW)
    read(tmp_path, store, [at("20:30")], 1)
    assert store.moved_from(second) == []
    store.resolve(second, "approved", "ops-1", NOW + timedelta(hours=2))
    for n in (3, 4, 5):
        read(tmp_path, store, [at("20:30")], n)
        assert starts(store) == [("19:00", "live"), ("20:30", "live")]
    assert moves(store, first) == []


# ---------------------------------------------------------------- 2. two events stay two


def test_approving_both_after_an_undone_merge_keeps_two(tmp_path, make_store):
    store = make_store()
    old, other = moved(tmp_path, store, "Quiz Night", "20:30")
    store.resolve(other, "merged", "ops-1", NOW + timedelta(hours=2), same_as=old)  # by mistake
    a, b = store.undo_merge(old, NOW + timedelta(hours=2, minutes=5), "ops-1")
    store.resolve(a, "approved", "ops-1", NOW + timedelta(hours=2, minutes=6))
    store.resolve(b, "approved", "ops-1", NOW + timedelta(hours=2, minutes=7))
    assert starts(store) == [("19:00", "live"), ("20:30", "live")]
    apart, _ = store.merge_rules()
    assert frozenset((a, b)) in apart
    for n in (3, 4, 5):
        read(tmp_path, store, [at("20:30")], n)
        assert starts(store) == [("19:00", "live"), ("20:30", "live")]


def test_a_new_time_never_joins_two_approved_events(tmp_path, make_store):
    """17:00 and 20:00 are both live; the next read has only 21:00. It takes the nearest one's place."""
    store = make_store()
    read(tmp_path, store, [at("17:00"), at("20:00")], 0)
    early, late = [i["id"] for i in sorted(items(store), key=lambda i: str(i["start_at"]))]
    store.resolve(early, "approved", "ops-1", NOW)
    store.resolve(late, "approved", "ops-1", NOW)
    read(tmp_path, store, [at("21:00")], 1)
    (new,) = [i["id"] for i in items(store) if i["id"] not in (early, late)]
    assert store.moved_from(new) == [late]
    store.resolve(new, "approved", "ops-1", NOW + timedelta(hours=2))
    for n in (3, 4, 5):
        read(tmp_path, store, [at("21:00")], n)
        assert sorted((i["id"], local(i["start_at"]), i["visibility"]) for i in items(store)) == sorted(
            [(early, "17:00", "live"), (late, "21:00", "live")])


# ---------------------------------------------------------------- 3. "same event", one more word


CHANGED = {
    "title": {"title": "Quiz Night (new time)"},
    "venue": {"venue": "Brewhouse Example Gardens"},
    "address": {"address": "Westlands Road, Nairobi"},
}


@pytest.mark.parametrize("answer", ["merged", "merged_the_other_way"])
@pytest.mark.parametrize("change", list(CHANGED.values()), ids=list(CHANGED))
def test_same_event_stores_the_new_time_when_more_than_the_time_changed(tmp_path, make_store, change, answer):
    store = make_store()
    base = {"address": "Westlands Road"}
    read(tmp_path, store, [{**at("19:00"), **base}], 0)
    (old,) = [i["id"] for i in items(store)]
    store.resolve(old, "approved", "ops-1", NOW)
    new_rows = [{**at("20:30"), **base, **change}]
    read(tmp_path, store, new_rows, 1)
    (other,) = [i["id"] for i in items(store) if i["id"] != old]
    kept, gone = (old, other) if answer == "merged" else (other, old)
    store.resolve(gone, "merged", "ops-1", NOW + timedelta(hours=2), same_as=kept)
    for n in (3, 4, 5):
        read(tmp_path, store, new_rows, n)
        (row,) = items(store)
        assert (row["id"], local(row["start_at"]), row["visibility"]) == (kept, "20:30", "live")
    assert moves(store, kept) == [("19:00", "20:30")]


def changed_listing(live, change: dict) -> tuple[str, str, list[dict]]:
    _, store, _ = live
    tick(live, [at("19:00")], 0)
    (old,) = [i["id"] for i in items(store)]
    store.resolve(old, "approved", "ops-1", NOW)
    tick(live, [at("19:00")], 1)
    rows = [{**at("20:30"), **change}]
    tick(live, rows, 2)
    (other,) = [i["id"] for i in items(store) if i["id"] != old]
    return old, other, rows


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("answer", ["merged", "console"])
@pytest.mark.parametrize("change", list(CHANGED.values()), ids=list(CHANGED))
def test_the_listing_shows_the_new_time_after_same_event(live, change, answer):
    _, store, _ = live
    old, other, rows = changed_listing(live, change)
    lid = store.get(old)["listing_id"]
    if answer == "console":
        console(store, other, "merge", into=lid)
    else:
        store.resolve(other, "merged", "ops-1", NOW + timedelta(hours=3), same_as=old)
    for n in (3, 4, 5):
        tick(live, rows, n)
        shown = store.db.execute("select starts_at from events where id = ? and listing_status = 'live'", (lid,)).fetchone()
        assert local(shown["starts_at"]) == "20:30"
    assert moves(store, old) == [("19:00", "20:30")]


# ---------------------------------------------------------------- 4. Publish on a moved time


def publish_in_console(store, item_id: str, decision: str) -> None:
    """The console's own function, as a made-up curator. Staff are not the writer's role: it is put back
    after, all inside the transaction the fixture rolls back."""
    staff = "00000000-0000-4000-8000-00000000f1a1"
    (row,) = store.db.execute("""select v.id from discovery_queue q join verification_queue v on v.candidate_id = q.candidate_id
                                  where q.item_id = ? and q.resolved_at is null""", (item_id,)).fetchall()
    (writer,) = store.db.execute("select current_user as who").fetchall()
    store.db.execute("reset role")
    store.db.execute("insert into auth.users (id, email) values (?, 'curator@example.test')", (staff,))
    store.db.execute("""insert into public.users (id, handle, first_name, city_id)
                        values (?, 'test_curator', 'Test', (select id from public.cities where slug = 'nairobi'))""", (staff,))
    store.db.execute("insert into public.staff_roles (user_id, role) values (?, 'curator')", (staff,))
    edits = json.dumps({"description": "New time"}) if decision == "edit_publish" else None
    store.db.execute("select private.admin_queue_decide(?, ?, ?, ?::jsonb)", (staff, row["id"], decision, edits))
    store.db.execute(f'set role "{writer["who"]}"')


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("decision", ["publish", "edit_publish"])
@pytest.mark.parametrize("new", ["18:00", "20:30"])
def test_publish_on_a_moved_time_keeps_the_ticket_link(live, new, decision):
    _, store, _ = live
    old, other = listed_then_moved(live, new)
    publish_in_console(store, other, decision)
    tick(live, [at(new)], 3)
    shows(live, old, new)
    rows = store.db.execute("select listing_status, ticket_url from events where title = 'Quiz Night'").fetchall()
    assert sorted((r["listing_status"], r["ticket_url"]) for r in rows) == [("hidden", None), ("live", LINK)]
