"""Series and sessions (pex13). Made-up events. The pure rules need no database; the writer tests run on
the real schema (Postgres only, as the writer's role, each rolled back).
"""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from conftest import NAIROBI, PG_URL
from test_writer import live, one  # noqa: F401 (the `live` fixture)

from discovery.dedupe import Cluster
from discovery.models import Decision, Event, SourceLink
from discovery.scoring import Verdict
from discovery.series import (
    Night,
    festival_sessions,
    is_weekly,
    series_title,
    title_key,
    weekly_runs,
)

TUESDAY = datetime(2026, 12, 8, 19, 0, tzinfo=NAIROBI)
needs_pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


def night(start: datetime, eid: str = "") -> Night:
    return Night(event_id=eid or start.isoformat(), title="Quiz Tuesday", start=start, end=None, subcategories=[],
                 place_id=None, venue_text="Kilele Taproom", organiser=None, series_id=None, status="scheduled")


def test_the_date_and_edition_number_do_not_make_a_different_series():
    assert title_key("Quiz Tuesday - 8 Dec 2026") == title_key("QUIZ TUESDAY #14") == "quiz tuesday"
    assert series_title("Quiz Tuesday (Dec 15th)") == "Quiz Tuesday"
    assert title_key("Salsa 101") != title_key("Salsa 201")


def test_four_tuesdays_are_one_weekly_run():
    runs = weekly_runs([night(TUESDAY + timedelta(weeks=w)) for w in range(4)])
    assert [len(r) for r in runs] == [4] and is_weekly(runs[0])


def test_other_days_other_times_monthly_dates_and_long_breaks_are_not_one_run():
    other_day = weekly_runs([night(TUESDAY), night(TUESDAY + timedelta(days=8))])
    other_time = weekly_runs([night(TUESDAY), night((TUESDAY + timedelta(weeks=1)).replace(hour=12))])
    monthly = weekly_runs([night(TUESDAY + timedelta(weeks=4 * m)) for m in range(3)])
    for runs in (other_day, other_time, monthly):
        assert not any(is_weekly(r) for r in runs)


@pytest.mark.parametrize("title,start,end,expected", [
    # three days with opening hours; a date-only feed; the last night running past midnight
    ("Kilele Food Festival", (12, 11), (14, 22), 3),
    ("Kilele Food Festival", (12, 0), (14, 0), 3),
    ("Kilele Fest", (12, 18), (15, 2), 3),
    # one night that ends after midnight; no end; not a festival; a month-long season
    ("Kilele Fest", (12, 21), (13, 4), 0),
    ("Kilele Fest", (12, 21), None, 0),
    ("Kilele Art Exhibition", (12, 11), (14, 22), 0),
    ("Kilele Festival Season", (1, 11), (31, 22), 0),
])
def test_festival_days(title, start, end, expected):
    def at(day_hour):
        return datetime(2027, 3, day_hour[0], day_hour[1], tzinfo=NAIROBI) if day_hour else None

    got = festival_sessions(title, [], at(start), at(end))
    assert len(got) == expected
    assert [s.date().day for s, _ in got] == [start[0] + n for n in range(expected)]


# ---------------------------------------------------------------- the writer, on the real schema


def publish(store, writer, ctx, key: str, title: str, start: datetime, end: datetime | None = None) -> str:
    """One made-up sighting the pipeline would publish, saved to the store. Returns its item id."""
    source = ctx.city.sources[0]
    item = Event(id=f"ev-pex13-{key}", title=title, start=start, end=end, timezone="Africa/Nairobi", category="nightlife",
                 venue_name="Made Up Taproom", first_seen=ctx.now, last_checked=ctx.now)
    item.sources = [SourceLink(source.id, source.source_type, f"https://made-up.test/{key}", "test", ctx.now, None)]
    store.save(Cluster(item, [item]), Verdict(Decision.PUBLISH, 0.9, {}, {}, []), ctx.now, None)
    return item.id


def listing(store, item_id: str):
    return one(store.db, """select e.id, e.series_id from events e join discovery_items i on i.listing_id = e.id
                             where i.id = ?""", (item_id,))


@needs_pg
@pytest.mark.postgres
def test_four_weeks_of_quiz_tuesday_are_one_series_with_four_nights(live):  # noqa: F811
    store, writer, ctx = live
    ids = [publish(store, writer, ctx, f"quiz{w}", "Quiz Tuesday", TUESDAY + timedelta(weeks=w)) for w in range(4)]
    sync = writer.sync(ctx.now)
    assert not sync.errors, sync.errors
    series = {listing(store, i)["series_id"] for i in ids}
    assert len(series) == 1 and None not in series
    sid = series.pop()
    assert (sync.series_created, sync.nights_linked) == (1, 4)
    row = one(store.db, "select title, recurrence_rule from event_series where id = ?", (sid,))
    assert (row["title"], row["recurrence_rule"]) == ("Quiz Tuesday", "FREQ=WEEKLY;BYDAY=TU")
    assert one(store.db, "select count(*) from events where series_id = ?", (sid,))[0] == 4

    again = writer.sync(ctx.now + timedelta(hours=1))
    assert not again.errors and (again.series_created, again.nights_linked) == (0, 0)

    # Next week's night joins the same series; a night a person took out of it stays out.
    db = store.db
    db.execute("reset role")
    db.execute("update events set series_id = null where id = ?", (listing(store, ids[0])["id"],))
    db.execute("set role tonightly_discovery")
    fifth = publish(store, writer, ctx, "quiz4", "Quiz Tuesday", TUESDAY + timedelta(weeks=4))
    later = writer.sync(ctx.now + timedelta(hours=2))
    assert not later.errors and (later.series_created, later.nights_linked) == (0, 1)
    assert listing(store, fifth)["series_id"] == sid
    assert listing(store, ids[0])["series_id"] is None


@needs_pg
@pytest.mark.postgres
def test_a_three_day_festival_has_three_sessions_that_follow_the_listing(live):  # noqa: F811
    store, writer, ctx = live
    start = datetime(2026, 12, 11, 11, 0, tzinfo=NAIROBI)
    item = publish(store, writer, ctx, "fest", "Made Up Food Festival", start, start + timedelta(days=2, hours=11))
    sync = writer.sync(ctx.now)
    assert not sync.errors, sync.errors
    eid = listing(store, item)["id"]
    count = "select count(*) from event_sessions where event_id = ?"
    assert sync.sessions_written == 3 and one(store.db, count, (eid,))[0] == 3
    assert writer.sync(ctx.now + timedelta(hours=1)).sessions_written == 0

    # The organiser drops the last day.
    publish(store, writer, ctx, "fest", "Made Up Food Festival", start, start + timedelta(days=1, hours=11))
    after = writer.sync(ctx.now + timedelta(hours=2))
    assert not after.errors, after.errors
    assert one(store.db, count, (eid,))[0] == 2


@needs_pg
@pytest.mark.postgres
def test_a_series_the_writer_made_earns_no_trust_and_a_persons_sessions_stay(live):  # noqa: F811
    store, writer, ctx = live
    ids = [publish(store, writer, ctx, f"paid{w}", "Made Up Expo Night", TUESDAY + timedelta(weeks=w))
           for w in range(2)]
    start = datetime(2026, 12, 11, 11, 0, tzinfo=NAIROBI)
    fest = publish(store, writer, ctx, "fest2", "Made Up Food Festival", start, start + timedelta(days=2, hours=11))
    sync = writer.sync(ctx.now)
    assert not sync.errors, sync.errors
    db = store.db

    # The series is marked as the writer's, and the ranking pool does not count it.
    sid = listing(store, ids[0])["series_id"]
    assert sid and one(db, "select made_by_discovery from event_series where id = ?", (sid,))[0] is True
    db.execute("reset role")
    body = one(db, "select prosrc from pg_proc where proname = 'event_pool'")[0]
    assert "case when es.made_by_discovery then null else e.series_id end" in body

    # A person adds a session to the writer's festival: the writer leaves the programme alone from then on,
    # and its role may not delete that session.
    fid = listing(store, fest)["id"]
    count = "select count(*) from event_sessions where event_id = ?"
    assert one(db, count, (fid,))[0] == 3
    db.execute("insert into event_sessions (event_id, starts_at, title) values (?, ?, 'Opening')",
               (fid, start.isoformat()))
    db.execute("set role tonightly_discovery")
    publish(store, writer, ctx, "fest2", "Made Up Food Festival", start, start + timedelta(days=1, hours=11))
    after = writer.sync(ctx.now + timedelta(hours=1))
    assert not after.errors and after.sessions_written == 0
    assert one(db, count, (fid,))[0] == 4
    db.execute("delete from event_sessions where event_id = ?", (fid,))
    assert one(db, count, (fid,))[0] == 1
    with pytest.raises(Exception):  # noqa: B017 (row-level security refuses an unmarked series)
        with db.savepoint("unmarked"):
            db.execute("insert into event_series (title) values ('Made Up')")
