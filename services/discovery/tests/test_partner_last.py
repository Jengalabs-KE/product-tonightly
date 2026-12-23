"""The three majors of the check of pexm p1 fix1 (pexm-last): "same event" shows the new time when both
times were in the feed for one read, a new time never takes the wrong one of two older events, and Merge
on a moved-time card never hides an event a person approved.

Made-up data only. The store tests run on SQLite and Postgres; the writer tests need Postgres.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from test_partner_answers import (  # noqa: F401 (live is a fixture)
    NOW, at, console, items, live, local, moves, pg, read, tick,
)


def starts(store) -> list[tuple[str, str]]:
    return sorted((local(i["start_at"]), i["visibility"]) for i in items(store))


def by_start(store) -> list[str]:
    return [i["id"] for i in sorted(items(store), key=lambda i: str(i["start_at"]))]


# ---------------------------------------------------------------- 1. both times listed for one read


def both_for_one_read(tmp_path, store, go) -> tuple[str, str]:
    """19:00 approved; one read lists 19:00 and 20:30, the next only 20:30. Returns (old id, new id)."""
    go([at("19:00")], 0)
    (old,) = by_start(store)
    store.resolve(old, "approved", "ops-1", NOW)
    go([at("19:00"), at("20:30")], 1)
    go([at("20:30")], 2)
    (other,) = [i for i in by_start(store) if i != old]
    return old, other


def test_same_event_shows_the_time_the_feed_has_now(tmp_path, make_store):
    store = make_store()

    def go(rows, n):
        read(tmp_path, store, rows, n)

    old, other = both_for_one_read(tmp_path, store, go)
    store.resolve(other, "merged", "ops-1", NOW + timedelta(hours=2, minutes=30), same_as=old)
    for n in (3, 4, 5):
        go([at("20:30")], n)
        assert starts(store) == [("20:30", "live")]
    assert moves(store, old) == [("19:00", "20:30")]


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("answer", ["merged", "console"])
def test_the_listing_shows_the_time_the_feed_has_now(live, answer):
    tmp_path, store, _ = live
    old, other = both_for_one_read(tmp_path, store, lambda rows, n: tick(live, rows, n))
    lid = store.get(old)["listing_id"]
    if answer == "console":
        console(store, other, "merge", into=lid)
    else:
        store.resolve(other, "merged", "ops-1", NOW + timedelta(hours=3), same_as=old)
    for n in (3, 4, 5):
        tick(live, [at("20:30")], n)
        shown = store.db.execute("select starts_at from events where id = ? and listing_status = 'live'", (lid,)).fetchone()
        assert local(shown["starts_at"]) == "20:30"


# ---------------------------------------------------------------- 2. the nearest of two older times


@pytest.mark.parametrize("late_answer", [None, "rejected"], ids=["unanswered", "rejected"])
def test_a_new_time_takes_the_nearest_of_two_listed_together(tmp_path, make_store, late_answer):
    """17:00 approved, 20:00 not; the next read has only 21:00. The approved 17:00 stays."""
    store = make_store()
    read(tmp_path, store, [at("17:00"), at("20:00")], 0)
    early, late = by_start(store)
    store.resolve(early, "approved", "ops-1", NOW)
    if late_answer:
        store.resolve(late, late_answer, "ops-1", NOW)
    read(tmp_path, store, [at("21:00")], 1)
    (new,) = [i for i in by_start(store) if i not in (early, late)]
    assert store.moved_from(new) == [late]
    store.resolve(new, "approved", "ops-1", NOW + timedelta(hours=2))
    for n in (3, 4, 5):
        read(tmp_path, store, [at("21:00")], n)
        assert starts(store) == [("17:00", "live"), ("21:00", "live")]
    assert moves(store, early) == []


def test_a_chain_of_new_times_is_still_one_event(tmp_path, make_store):
    """19:00, then 20:30, then 21:30, never listed together, nothing answered until the end."""
    store = make_store()
    read(tmp_path, store, [at("19:00")], 0)
    (first,) = by_start(store)
    store.resolve(first, "approved", "ops-1", NOW)
    read(tmp_path, store, [at("20:30")], 1)
    read(tmp_path, store, [at("21:30")], 2)
    (last,) = [i["id"] for i in items(store) if local(i["start_at"]) == "21:30"]
    assert len(store.moved_from(last)) == 2
    store.resolve(last, "approved", "ops-1", NOW + timedelta(hours=3))
    for n in (4, 5):
        read(tmp_path, store, [at("21:30")], n)
        assert starts(store) == [("21:30", "live")]


# ---------------------------------------------------------------- 3. Merge on a moved-time card


A = {"address": "Westlands Road"}
B = {"address": "Ngong Road"}
# (first read, the read where the second one has moved, the time that stays, the time that moved, the new time)
PAIRS = {
    "two addresses": ([{**at("19:00"), **A}, {**at("19:00"), **B}], [{**at("19:00"), **A}, {**at("20:30"), **B}],
                      "19:00", "19:00", "20:30"),
    "two branch names": ([{**at("19:00"), "venue": "Java House Westlands"}, {**at("19:00"), "venue": "Java House Ngong Road"}],
                         [{**at("19:00"), "venue": "Java House Westlands"}, {**at("20:30"), "venue": "Java House Ngong Road"}],
                         "19:00", "19:00", "20:30"),
    "two times": ([at("19:00"), at("21:00")], [at("19:00"), at("20:00")], "19:00", "21:00", "20:00"),
}


def two_listed_one_moved(live, case: str) -> tuple[str, str, str, list[dict]]:
    """Both approved and live; the second moves. Returns (stays id, moved id, new id, rows now)."""
    _, store, _ = live
    first, then, stays_at, moved_at, _ = PAIRS[case]
    tick(live, first, 0)
    both = by_start(store)
    for i in both:
        store.resolve(i, "approved", "ops-1", NOW)
    tick(live, first, 1)
    second = first[1]
    (gone,) = [i for i in both if local(store.item(i).start) == moved_at
               and ("address" not in second or store.item(i).address == second["address"])
               and ("venue" not in second or store.item(i).venue_name == second["venue"])]
    (stays,) = [i for i in both if i != gone]
    tick(live, then, 2)
    (new,) = [i for i in by_start(store) if i not in both]
    return stays, gone, new, then


def live_times(store) -> list[str]:
    rows = store.db.execute("select starts_at from events where listing_status = 'live' and title = 'Quiz Night'")
    return sorted(local(r["starts_at"]) for r in rows.fetchall())


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("case", list(PAIRS))
def test_the_card_suggests_the_listing_that_moved(live, monkeypatch, case):
    _, store, writer = live
    # Whichever listing the general match would pick, here the one that did not move (ids are random).
    stays_lid: list[str] = []
    real = writer._suggested_live_match
    monkeypatch.setattr(writer, "_suggested_live_match",
                        lambda item: stays_lid[0] if stays_lid else real(item))
    first = PAIRS[case][0]
    tick(live, first, 0)
    for i in by_start(store):
        store.resolve(i, "approved", "ops-1", NOW)
    tick(live, first, 1)
    second = first[1]
    moved_at = PAIRS[case][3]
    (gone,) = [i for i in by_start(store) if local(store.item(i).start) == moved_at
               and ("address" not in second or store.item(i).address == second["address"])
               and ("venue" not in second or store.item(i).venue_name == second["venue"])]
    (stays,) = [i for i in by_start(store) if i != gone]
    stays_lid.append(str(store.get(stays)["listing_id"]))
    then = PAIRS[case][1]
    tick(live, then, 2)
    (new,) = [i for i in by_start(store) if i not in (stays, gone)]
    (row,) = store.db.execute("""select c.match_id from discovery_queue q join candidates c on c.id = q.candidate_id
                                  where q.item_id = ? and q.resolved_at is null""", (new,)).fetchall()
    assert str(row["match_id"]) == str(store.get(gone)["listing_id"])


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("case", list(PAIRS))
def test_merge_into_the_event_that_did_not_move_hides_neither(live, case):
    _, store, _ = live
    stays, gone, new, then = two_listed_one_moved(live, case)
    kept = sorted([str(store.get(stays)["listing_id"]), str(store.get(gone)["listing_id"])])
    console(store, new, "merge", into=store.get(stays)["listing_id"])
    for n in (3, 4, 5):
        tick(live, then, n)
        rows = store.db.execute(f"""select id from events where listing_status = 'live'
                                    and id::text in (?, ?)""", tuple(kept)).fetchall()
        assert sorted(str(r["id"]) for r in rows) == kept


@pytest.mark.postgres
@pg
@pytest.mark.parametrize("case", list(PAIRS))
def test_merge_on_the_suggested_listing_shows_both(live, case):
    _, store, _ = live
    stays, gone, new, then = two_listed_one_moved(live, case)
    console(store, new, "merge", into=store.get(gone)["listing_id"])
    stays_at, new_at = PAIRS[case][2], PAIRS[case][4]
    for n in (3, 4, 5):
        tick(live, then, n)
        assert live_times(store) == sorted([stays_at, new_at])


@pytest.mark.postgres
@pg
def test_the_card_never_suggests_another_time_when_the_nearest_was_never_listed(live):
    """19:00 approved, 20:00 not, then only 20:30: Merge on the card must not be offered the 19:00."""
    _, store, _ = live
    tick(live, [at("19:00"), at("20:00")], 0)
    early, late = by_start(store)
    store.resolve(early, "approved", "ops-1", NOW)
    tick(live, [at("19:00"), at("20:00")], 1)
    tick(live, [at("20:30")], 2)
    (new,) = [i for i in by_start(store) if i not in (early, late)]
    assert store.moved_from(new) == [late]
    (row,) = store.db.execute("""select c.match_id from discovery_queue q join candidates c on c.id = q.candidate_id
                                  where q.item_id = ? and q.resolved_at is null""", (new,)).fetchall()
    assert row["match_id"] is None
