"""The live writer on the real schema (Postgres only; every test is rolled back).

Run with DISCOVERY_TEST_DATABASE_URL pointing at a database built from supabase/migrations
(`bash scripts/test-db.sh`).
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from datetime import datetime, timedelta, timezone

import pytest

from discovery.db import connect_postgres
from discovery.models import EventStatus
from discovery.optout import OptOutList
from discovery.pipeline import load_state, run
from discovery.store import Store
from discovery.writer import LiveWriter, SyncReport, due_by, reason_codes

from conftest import NAIROBI, PG_URL
from helpers import FIXTURES, fixture_ctx

pytestmark = [pytest.mark.postgres, pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL"), pytest.mark.usefixtures("fixture_links_checked")]

ALLOWED_CODES = {"mid_confidence", "new_venue", "opening_soon", "closure", "new_source", "payment_to_personal_number",
                 "age_18_imagery", "private_party_like", "children", "free_at_new_venue",
                 "paid_business_event_unknown_organiser", "government_or_brand_claim", "finder_write_back", "user_report"}


@pytest.fixture
def live():
    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    store = Store(conn=conn)
    ctx = fixture_ctx(datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI))
    writer = LiveWriter(store, ctx.city)
    _seed_places(conn)
    writer.ensure_sources(ctx.now)
    yield store, writer, ctx
    conn.raw.rollback()
    conn.close()


def _seed_places(conn) -> None:
    """The fixture's known venues as open-data places (B01's Overture load stands in)."""
    venues, _ = load_state(FIXTURES / "state.json")
    conn.execute("select set_config('tonightly.source', 'overture', true)")
    for v in venues:
        if v.lat is None:
            continue
        conn.execute(
            """insert into places (name, category, location, status, listing_status, source_ids, last_verified)
               values (?, 'food', ?, 'open', 'live', ?, ?)""",
            (v.name, f"SRID=4326;POINT({v.lng} {v.lat})", json.dumps({"overture": f"fx-{v.id}"}),
             "2026-11-01T00:00:00+00:00" if v.verified else None))
    conn.execute("select set_config('tonightly.source', '', true)")


def live_run(store, writer, ctx, now=None, optout=None):
    now = now or ctx.now
    optout = optout or OptOutList()
    writer.load_optouts(optout)
    _, checks = load_state(FIXTURES / "state.json")
    store.seed_source_checks(checks, now)
    report = run(ctx.city, "all", store=store, fetcher=ctx.fetcher, optout=optout, now=now, data_dir=FIXTURES,
                 dry_run=False, known_venues=writer.known_venues(), stopped=writer.stopped(),
                 human_only=writer.human_only())
    sync = writer.sync(now, optout)
    return report, sync


def one(conn, sql, params=()):
    return conn.execute(sql, params).fetchone()


def test_published_items_become_live_listings_with_one_sighting_per_source(live):
    store, writer, ctx = live
    report, sync = live_run(store, writer, ctx)
    assert not sync.errors, sync.errors
    db = store.db
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    assert party.decision == "publish"
    row = one(db, "select listing_table, listing_id, listing_role from discovery_items where id = ?", (party.id,))
    assert row["listing_table"] == "events" and row["listing_role"] == "created"
    ev = one(db, "select listing_status, label, status, place_id, last_checked, city_id from events where id = ?", (row["listing_id"],))
    assert ev["listing_status"] == "live" and ev["status"] == "scheduled"
    assert ev["label"] == "verified"  # three independent sources (plan/03 10.3)
    assert ev["place_id"] is not None and ev["last_checked"] is not None and ev["city_id"] is not None
    n = one(db, "select count(*) from event_sources where event_id = ?", (row["listing_id"],))[0]
    assert n == 3
    # Every listing came from an auto-published item, nothing else.
    live_ids = {r.id for r in report.rows if r.decision == "publish"}
    linked = {r[0] for r in db.execute("select id from discovery_items where listing_id is not null").fetchall()}
    assert linked <= live_ids


def test_every_open_queue_row_is_one_candidate_in_the_console_shape(live):
    store, writer, ctx = live
    report, sync = live_run(store, writer, ctx)
    db = store.db
    open_rows = db.execute("select item_id, candidate_id from discovery_queue where resolved_at is null").fetchall()
    assert open_rows and all(r["candidate_id"] for r in open_rows)
    assert sync.queued == len(open_rows)
    for r in db.execute(
            """select c.kind, c.fields, c.evidence, c.decision, v.reason_codes, v.urgent, v.due_by, v.state
                 from candidates c join verification_queue v on v.candidate_id = c.id""").fetchall():
        fields, evidence = json.loads(r["fields"]), json.loads(r["evidence"])
        assert r["decision"] == "queued" and r["state"] == "open"
        assert set(r["reason_codes"]) <= ALLOWED_CODES and r["reason_codes"]
        if r["kind"] == "event":
            assert {"title", "category", "starts_at"} <= set(fields)
        elif r["kind"] == "place":
            assert {"name", "category"} <= set(fields)
        assert evidence["notes"] and evidence["discovery_item_id"]
        # no person's contact in what staff see
        assert "@" not in json.dumps(fields) or "instagram" in json.dumps(fields)
    # a second run adds nothing new
    _, again = live_run(store, writer, ctx, now=ctx.now + timedelta(hours=1))
    assert again.queued == 0 and again.published == 0
    assert one(db, "select count(*) from candidates")[0] == len(open_rows)


def test_console_publish_is_linked_and_not_listed_twice(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    db = store.db
    jazz = next(r for r in report.rows if r.title == "Jazz Thursdays" and r.decision == "queue")
    cand = one(db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (jazz.id,))[0]
    c = one(db, "select fields, source_id, fetched_at from candidates where id = ?", (cand,))
    f = json.loads(c["fields"])
    # What B21's admin_publish_candidate does: a new verified event and one sighting at source_url.
    ev = one(db, """insert into events (title, category, starts_at, venue_text, label, listing_status, city_id)
                    values (?, ?, ?, ?, 'verified', 'live', ?) returning id""",
             (f["title"], f["category"], f["starts_at"], f.get("venue_text") or "x", writer.city_uuid))[0]
    db.execute("insert into event_sources (event_id, source_id, url) values (?, ?, ?)", (ev, c["source_id"], f["source_url"]))
    db.execute("update verification_queue set state = 'decided', decision = 'publish', decided_at = now(), decided_by = gen_random_uuid() where candidate_id = ?", (cand,))
    db.execute("update candidates set decision = 'auto_published' where id = ?", (cand,))
    _, sync = live_run(store, writer, ctx, now=ctx.now + timedelta(hours=2))
    assert sync.decisions == 1 and not sync.errors, sync.errors
    item = store.get(jazz.id)
    assert item["visibility"] == "live" and item["human_resolved"]
    assert str(item["listing_id"]) == str(ev)
    n = one(db, "select count(*) from events where title = ?", (f["title"],))[0]
    assert n == 1


def test_console_reject_and_hold(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    db = store.db
    queued = [r for r in report.rows if r.decision == "queue"]
    a, b = queued[0], queued[1]
    ca = one(db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (a.id,))[0]
    cb = one(db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (b.id,))[0]
    db.execute("update verification_queue set state = 'decided', decision = 'reject', decided_at = now(), decided_by = gen_random_uuid() where candidate_id = ?", (ca,))
    db.execute("update verification_queue set state = 'decided', decision = 'hold', decided_at = ?, decided_by = gen_random_uuid() where candidate_id = ?",
               ((ctx.now + timedelta(hours=1)).isoformat(), cb))
    _, sync = live_run(store, writer, ctx, now=ctx.now + timedelta(hours=1))
    assert sync.decisions == 2
    assert store.get(a.id)["visibility"] == "off"
    assert store.get(b.id)["visibility"] == "held"
    # The same sources again the next night: the held item does not come back to the queue.
    _, again = live_run(store, writer, ctx, now=ctx.now + timedelta(days=1))
    assert store.get(b.id)["visibility"] == "held"
    assert one(db, "select count(*) from discovery_queue where item_id = ? and resolved_at is null", (b.id,))[0] == 0


def test_cancelled_on_recheck_shows_on_the_listing(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    item = store.item(party.id)
    item.status = EventStatus.CANCELLED
    store.update_item(item, ctx.now + timedelta(hours=1), checked_status="cancelled")
    sync = writer.sync(ctx.now + timedelta(hours=1))
    lid = store.get(party.id)["listing_id"]
    ev = one(store.db, "select status, listing_status from events where id = ?", (lid,))
    assert ev["status"] == "cancelled" and ev["listing_status"] == "live"  # page kept, feeds hide cancelled
    assert sync.updated >= 1


def test_takedown_hides_our_listing_and_never_revives_staff_hidden(live, tmp_path):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    db = store.db
    published = [r for r in report.rows if r.decision == "publish" and r.kind == "event"]
    party = next(r for r in published if r.title == "Amapiano Rooftop Party")
    optout = OptOutList()
    optout.path = tmp_path / "o.json"
    store.takedown(optout, ctx.now, reason="promoter asked", requested_by="organiser", item_id=party.id)
    writer.sync(ctx.now)
    lid = store.get(party.id)["listing_id"]
    assert one(db, "select listing_status from events where id = ?", (lid,))[0] == "hidden"
    assert one(db, "select count(*) from event_sources where event_id = ?", (lid,))[0] == 0
    # Staff hide another listing; the writer leaves it hidden on every later run.
    others = [r for r in published if r.id != party.id]
    if others:
        other = store.get(others[0].id)
        db.execute("update events set listing_status = 'hidden' where id = ?", (other["listing_id"],))
        live_run(store, writer, ctx, now=ctx.now + timedelta(hours=3), optout=optout)
        assert one(db, "select listing_status from events where id = ?", (other["listing_id"],))[0] == "hidden"


@pytest.mark.parametrize("rejected", [False, True])
@pytest.mark.parametrize("map_point", [True, False])
def test_an_event_at_a_venue_under_a_takedown_still_gets_the_new_time_and_price(live, rejected, map_point):
    """pxdrill review 1, finding 2: tagging the event is not a staff edit, so the nightly job keeps it right."""
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    db = store.db
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party").id

    def source_says(at, **facts):
        payload = json.dumps({**json.loads(store.get(party)["payload"]), **facts})
        db.execute("update discovery_items set payload = ? where id = ?", (payload, party))
        sync = writer.sync(at)
        assert not sync.errors, sync.errors

    def as_owner(*statements):
        db.execute("reset role")
        for sql, params in statements:
            db.execute(sql, params)
        db.execute("set role tonightly_discovery")

    if not map_point:
        source_says(ctx.now + timedelta(minutes=30), lat=None, lng=None)
    lid = store.get(party)["listing_id"]
    ev = one(db, "select starts_at, place_id, venue_text, venue_location from events where id = ?", (lid,))
    assert ev["place_id"] is not None and (ev["venue_location"] is not None) == map_point
    place = str(ev["place_id"])

    as_owner(("""insert into takedown_requests (id, channel, scope, state, targets)
                 values ('00000000-0000-4000-8000-000000002291', 'email', 'venue', 'hidden',
                         jsonb_build_array(jsonb_build_object('table', 'places', 'id', ?::text)))""", (place,)),
             ("update places set listing_status = 'hidden' where id = ?", (place,)))
    if rejected:
        as_owner(("update takedown_requests set state = 'rejected', decision_reason = 'made-up reason' where id = '00000000-0000-4000-8000-000000002291'", ()),
                 ("update places set listing_status = 'live' where id = ?", (place,)))

    start = datetime.fromisoformat(ev["starts_at"]) + timedelta(hours=2)
    source_says(ctx.now + timedelta(hours=1), start=start.isoformat(), price_min=2500, is_free=False)
    now = one(db, "select starts_at, price_from_minor, venue_text, place_id, listing_status from events where id = ?", (lid,))
    assert datetime.fromisoformat(now["starts_at"]) == start and now["price_from_minor"] == 250_000
    assert now["venue_text"] == ev["venue_text"] and now["listing_status"] == "live"  # "Keep it on events"
    db.execute("reset role")
    tagged = one(db, "select count(*) from event_venue_tags where event_id = ? and place_id = ?", (lid, place))[0]
    assert tagged == (0 if rejected else 1)  # the job drops the link to a closed venue: the tag stays


def test_same_ticket_link_adds_a_sighting_to_the_existing_listing(live):
    store, writer, ctx = live
    party_id, ticket, start = _party_ticket(ctx)
    # A venue listed the party first, with the same ticket link and the same start.
    eid = one(store.db, """insert into events (title, category, starts_at, venue_text, ticket_url, listing_status, label, city_id)
                           values ('Amapiano party (venue)', 'nightlife', ?, 'Mtaa Social Rooftop', ?, 'live', 'verified', ?)
                           returning id""", (start.isoformat(), ticket, writer.city_uuid))[0]
    _, sync = live_run(store, writer, ctx)
    row = store.get(party_id)
    assert str(row["listing_id"]) == str(eid) and row["listing_role"] == "attached"
    assert one(store.db, "select title from events where id = ?", (eid,))[0] == "Amapiano party (venue)"  # not overwritten
    assert one(store.db, "select count(*) from event_sources where event_id = ?", (eid,))[0] == 3
    assert sync.attached >= 1


def _party_listing(store, writer, ctx, status="live", ticket=None, shift_minutes=0, title="Amapiano Rooftop Party"):
    """A listing at the party's start (or shifted), as another source wrote it, and a fresh sighting of the party."""
    party_id, party_ticket, start = _party_ticket(ctx)
    eid = one(store.db, """insert into events (title, category, starts_at, venue_text, ticket_url, listing_status, label, city_id)
                           values (?, 'nightlife', ?, 'Mtaa Social Rooftop', ?, ?, 'verified', ?) returning id""",
              (title, (start + timedelta(minutes=shift_minutes)).isoformat(), ticket, status, writer.city_uuid))[0]
    return party_id, party_ticket, eid


def test_a_listing_with_no_ticket_link_still_takes_the_same_event_seen_with_one(live):
    # Postgres variant of the no-database test_writer_live_match.py: not run without a database.
    store, writer, ctx = live
    party_id, _, eid = _party_listing(store, writer, ctx, ticket=None)
    _, sync = live_run(store, writer, ctx)
    row = store.get(party_id)
    assert str(row["listing_id"]) == str(eid) and row["listing_role"] == "attached"
    assert sync.attached >= 1


def test_a_removed_listing_is_not_brought_back_under_a_new_id(live):
    # Not run without a database. Repo hard rule 1: a taken-down event stays down.
    store, writer, ctx = live
    party_id, _, eid = _party_listing(store, writer, ctx, status="removed", ticket=None)
    _, sync = live_run(store, writer, ctx)
    assert store.get(party_id)["listing_id"] is None
    assert one(store.db, "select count(*) from events where title ilike '%Amapiano%' and listing_status = 'live'")[0] == 0
    assert any(i == party_id for i, _ in sync.refused)


def test_a_hidden_listing_takes_the_sighting_and_stays_hidden(live):
    # Not run without a database.
    store, writer, ctx = live
    party_id, _, eid = _party_listing(store, writer, ctx, status="hidden", ticket=None)
    live_run(store, writer, ctx)
    assert str(store.get(party_id)["listing_id"]) == str(eid)
    assert one(store.db, "select listing_status from events where id = ?", (eid,))[0] == "hidden"


def test_a_disagreeing_listing_is_asked_about_not_published(live):
    # Not run without a database. Same title and venue, the listing starts 2.5 hours later.
    store, writer, ctx = live
    party_id, _, eid = _party_listing(store, writer, ctx, ticket=None, shift_minutes=150, title="Amapiano Rooftop Party")
    _, sync = live_run(store, writer, ctx)
    assert store.get(party_id)["listing_id"] is None and sync.asked >= 1
    cand = one(store.db, """select c.match_id, c.evidence from discovery_queue q join candidates c on c.id = q.candidate_id
                             where q.item_id = ?""", (party_id,))
    assert str(cand[0]) == str(eid)
    assert any(h["action"] == "same_event_question" for h in store.history_for(party_id))


def _party_ticket(ctx):
    """The Amapiano party's id and ticket link, from an offline run of the same fixtures."""
    s = Store()
    venues, checks = load_state(FIXTURES / "state.json")
    s.seed_source_checks(checks, ctx.now)
    r = run(ctx.city, "all", store=s, fetcher=ctx.fetcher, optout=OptOutList(), now=ctx.now, data_dir=FIXTURES,
            dry_run=False, known_venues=venues)
    party = next(x for x in r.rows if x.title == "Amapiano Rooftop Party")
    item = s.item(party.id)
    return party.id, item.ticket_url, item.start


def test_paused_source_writes_nothing_new(live):
    store, writer, ctx = live
    db = store.db
    # Staff pause the Luma source before tonight's run (as postgres; the writer may not pause).
    ref = writer.controls["luma:nairobi"].uuid
    db.execute("reset role")
    db.execute("update sources set paused = true where id = ?", (ref,))
    db.execute("set role tonightly_discovery")
    writer.load_controls()
    report, sync = live_run(store, writer, ctx)
    luma_listed = db.execute(
        """select count(*) from event_sources where source_id = ?""", (ref,)).fetchone()[0]
    assert luma_listed == 0


def test_staff_optout_is_honoured_before_publish(live):
    store, writer, ctx = live
    db = store.db
    db.execute("reset role")
    db.execute("insert into source_optouts (pattern, scope) values ('tickets.example-ke.test', 'domain')")
    db.execute("set role tonightly_discovery")
    report, _ = live_run(store, writer, ctx)
    leaked = db.execute(
        """select e.id from events e join event_sources s on s.event_id = e.id
            where e.listing_status = 'live' and (s.url ilike '%tickets.example-ke.test%'
                                                 or e.ticket_url ilike '%tickets.example-ke.test%')""").fetchall()
    assert leaked == []
    assert one(db, "select count(*) from private.optout_violations()")[0] == 0


def test_writer_role_cannot_read_people(live):
    store, _, _ = live
    import psycopg

    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with store.db.savepoint("p"):
            store.db.execute("select count(*) from users").fetchone()
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with store.db.savepoint("p"):
            store.db.execute("select count(*) from plan_members").fetchone()


def test_reason_codes_and_due_by():
    assert reason_codes(["new source luma:nairobi (0 of 20 checks)", "free event at a new venue"]) == ["new_source", "free_at_new_venue"]
    assert reason_codes(["possible duplicate of evt_x (score 0.72)"]) == ["mid_confidence"]
    assert reason_codes(["venue change: permanent_closure", "closure needs two independent signals"]) == ["closure"]
    now = datetime(2026, 12, 3, 22, 30, tzinfo=NAIROBI)
    urgent, due = due_by(now + timedelta(hours=20), now, NAIROBI)
    assert urgent and due.astimezone(NAIROBI) == datetime(2026, 12, 4, 10, 30, tzinfo=NAIROBI)  # 30 min tonight + 90 tomorrow
    urgent, due = due_by(now + timedelta(days=5), now, NAIROBI)
    assert not urgent and due.astimezone(NAIROBI) == datetime(2026, 12, 4, 23, 0, tzinfo=NAIROBI)
    morning = datetime(2026, 12, 3, 7, 0, tzinfo=NAIROBI)
    urgent, due = due_by(morning + timedelta(hours=10), morning, NAIROBI)
    assert urgent and due.astimezone(NAIROBI) == datetime(2026, 12, 3, 11, 0, tzinfo=NAIROBI)
    assert due.tzinfo == timezone.utc or due.utcoffset() == timedelta(0)


def test_forwarded_whatsapp_posters_go_to_the_console_without_the_senders_details(live):
    store, writer, ctx = live
    db = store.db
    db.execute("reset role")
    sub = one(db, """insert into event_submissions (channel, payload, poster_path, consent_reuse_poster, status)
                     values ('whatsapp', ?, 'wa/poster-1.jpg', true, 'received') returning id""",
              (json.dumps({"sha256": "ab" * 32, "submitterRef": "wa:hash", "caption": "see you there"}),))[0]
    db.execute("set role tonightly_discovery")
    sync = writer.sync(ctx.now)
    assert sync.posters == 1
    s = one(db, "select status, candidate_id from event_submissions where id = ?", (sub,))
    assert s["status"] == "reviewing" and s["candidate_id"]
    c = one(db, "select kind, fields, evidence from candidates where id = ?", (s["candidate_id"],))
    ev = json.loads(c["evidence"])
    assert c["kind"] == "event" and ev["poster_submission_id"] == str(sub)
    assert "wa:hash" not in c["evidence"] and "see you there" not in c["evidence"]
    assert writer.sync(ctx.now).posters == 0  # once only


def test_pii_scan_is_clean_after_a_live_run_and_catches_a_leak(live):
    from discovery.pii import scan

    store, writer, ctx = live
    live_run(store, writer, ctx)
    rep = scan(store.db)
    assert rep.rows > 50 and rep.clean, rep.findings[:5]
    item = store.db.execute("select id from discovery_items limit 1").fetchone()[0]
    store.db.execute("update discovery_items set reasons = ? where id = ?", (json.dumps(["call 0712 345 678"]), item))
    leak = scan(store.db)
    assert [f["kind"] for f in leak.findings] == ["phone number"] and leak.findings[0]["row"] == item
    assert "0712" not in json.dumps(leak.findings)


def test_our_own_hide_during_a_source_pause_is_not_undone_when_the_source_comes_back(live):
    """pu2 fix round 1: the switch had already hidden the listing; discovery's later hide must still stand."""
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    db = store.db
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    r = one(db, "select * from discovery_items where id = ?", (party.id,))
    lid = str(r["listing_id"])
    ids = [str(x[0]) for x in db.execute("select distinct source_id from event_sources where event_id = ?", (lid,)).fetchall()]

    def switch(paused: bool) -> None:
        db.execute("reset role")  # the console switches sources, not the writer's narrow role
        for sid in ids:
            db.execute("update sources set paused = ? where id = ?", (paused, sid))
        db.execute('set role "tonightly_discovery"')

    def status() -> str:
        return one(db, "select listing_status from events where id = ?", (lid,))[0]

    switch(True)
    assert status() == "hidden"
    writer._hide(r, SimpleNamespace(id=party.id), ctx.now, SyncReport(), taken_down=False)
    switch(False)
    assert status() == "hidden"
    assert one(db, "select listing_hidden_by_discovery from discovery_items where id = ?", (party.id,))[0]


def test_only_a_clear_match_to_a_removed_listing_is_emptied(live):
    """pf18 review, findings 1 to 3, on the real schema: everything unsure is one open question in the console."""
    from discovery.dedupe import Cluster
    from discovery.models import Decision, Event, Place, SourceLink, SourceType
    from discovery.scoring import Verdict
    from discovery.writer import TWIN_NOTE, VENUE_NOTE

    store, writer, ctx = live
    db, now = store.db, ctx.now
    lat, lng = -1.2511, 36.8811
    start = datetime(2026, 12, 9, 19, 0, tzinfo=NAIROBI)

    def seed_place(name: str, dlat: float = 0.0) -> str:
        return str(one(db, """insert into places (name, category, location, status, listing_status)
                              values (?, 'food', ?, 'open', 'live') returning id""", (name, f"SRID=4326;POINT({lng} {lat + dlat})"))[0])

    def seed_event(title: str, venue: str, dlat: float) -> str:
        return str(one(db, """insert into events (title, category, starts_at, venue_text, venue_location, listing_status, label, city_id)
                              values (?, 'nightlife', ?, ?, ?, 'live', 'verified', ?) returning id""",
                       (title, start.isoformat(), venue, f"SRID=4326;POINT({lng} {lat + dlat})", writer.city_uuid))[0])

    db.execute("reset role")
    seed_place("Marula Yard", 0.01)
    gone_events = [seed_event("Jazz Night", "Marula Yard", 0.01), seed_event("Comedy Night with Oketch", "Marula Yard", 0.01)]
    gone_places = [seed_place("Nyama Mama"), seed_place("Zebra Terrace Lounge", 0.02)]
    for table, ids in (("events", gone_events), ("places", gone_places)):
        for i in ids:
            db.execute(f"update {table} set listing_status = 'removed' where id = ?", (i,))
    db.execute("set role tonightly_discovery")

    def link(n: str) -> list[SourceLink]:
        return [SourceLink("luma:nairobi", SourceType.TICKETING, f"https://lu.ma/{n}", "public-ical-facts", now, n)]

    def event(n: str, title: str, at=start, venue="Marula Yard", dlat=0.01) -> Event:
        return Event(id=n, title=title, start=at, end=at + timedelta(hours=3), timezone="Africa/Nairobi", category="nightlife",
                     venue_name=venue, lat=lat + dlat, lng=lng, sources=link(n), first_seen=now)

    def place(n: str, name: str, at: tuple[float | None, float | None]) -> Place:
        return Place(id=n, name=name, category="food", lat=at[0], lng=at[1], sources=link(n), first_seen=now)

    finds = {
        "later": event("later", "Jazz Night", start + timedelta(hours=2)),
        "act": event("act", "Comedy Night with Wanjiru"),
        "near": place("near", "Nyama Choma Place", (lat + 0.00014, lng)),
        "nopoint": place("nopoint", "Zebra Terrace Lounge", (None, None)),
        "karaoke": event("karaoke", "Karaoke Fridays", venue="Zebra Terrace Lounge", dlat=0.02),
        "same": event("same", "Jazz Night"),
        "sameplace": place("sameplace", "Zebra Terrace Lounge", (lat + 0.02, lng)),
    }
    before = one(db, "select (select count(*) from events), (select count(*) from places)")
    for decision in (Decision.PUBLISH, Decision.QUEUE):  # found good enough to list, then found as a question
        for item in finds.values():
            store.save(Cluster(item, [item]), Verdict(decision, 0.9, {}, {}, ["new venue"]), now, None)
        rep = writer.sync(now)
        assert not rep.errors, rep.errors
        assert tuple(one(db, "select (select count(*) from events), (select count(*) from places)")) == tuple(before)
        for n, note in (("later", TWIN_NOTE), ("act", TWIN_NOTE), ("near", TWIN_NOTE), ("nopoint", TWIN_NOTE), ("karaoke", VENUE_NOTE)):
            r = one(db, """select i.visibility, i.title, c.evidence from discovery_items i
                             join discovery_queue q on q.item_id = i.id and q.resolved_at is null
                             join candidates c on c.id = q.candidate_id where i.id = ?""", (n,))
            assert r["visibility"] == "pending" and r["title"], n
            assert json.loads(r["evidence"])["notes"].count(note) == 1, (n, r["evidence"])
        for n in ("same", "sameplace"):
            r = one(db, "select visibility, title, payload from discovery_items where id = ?", (n,))
            assert r["visibility"] == "taken_down" and not r["title"] and json.loads(r["payload"]) == {}, n
            assert one(db, "select count(*) from discovery_queue where item_id = ? and candidate_id is not null", (n,))[0] == 0


def test_a_find_waiting_with_a_curator_is_closed_when_its_listing_is_removed(live):
    """pf18 round 2, finding 2: for a place and an event, the open question is rejected and its candidate goes."""
    from discovery.dedupe import Cluster
    from discovery.models import Decision, Event, Place, SourceLink, SourceType
    from discovery.scoring import Verdict
    from discovery.writer import TWIN_NOTE

    store, writer, ctx = live
    db, now = store.db, ctx.now
    lat, lng = -1.2711, 36.8611
    start = datetime(2026, 12, 9, 19, 0, tzinfo=NAIROBI)

    def link(n: str) -> list[SourceLink]:
        return [SourceLink("luma:nairobi", SourceType.TICKETING, f"https://lu.ma/{n}", "public-ical-facts", now, n)]

    def place(n: str, name: str, metres: float = 0) -> Place:
        return Place(id=n, name=name, category="food", lat=lat + metres / 111_195, lng=lng, sources=link(n), first_seen=now)

    def event(n: str, title: str) -> Event:
        return Event(id=n, title=title, start=start, end=start + timedelta(hours=3), timezone="Africa/Nairobi", category="nightlife",
                     venue_name="Tamarind Yard", lat=lat + 0.02, lng=lng, sources=link(n), first_seen=now)

    # Each find waits, and only then the listing is added and removed. "near" has the name but is 100 m off, "later"
    # a name that is only partly alike, "taken" is with a curator already, "other" is something else.
    finds = [place("w-place", "Saffron Terrace"), event("w-event", "Oud Night"), place("w-near", "Saffron Terrace", 100),
             place("w-part", "Saffron Terrace Garden", 10), place("w-taken", "Saffron Terrace Garden", -10), place("w-other", "Blue Door", 5)]
    for item in finds:
        store.save(Cluster(item, [item]), Verdict(Decision.QUEUE, 0.7, {}, {}, ["new venue"]), now, None)
    assert not writer.sync(now).errors
    cand = {i.id: str(one(db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (i.id,))[0]) for i in finds}
    asked = {n: str(one(db, "select id from verification_queue where candidate_id = ?", (c,))[0]) for n, c in cand.items()}
    before = one(db, "select (select count(*) from events), (select count(*) from places)")

    db.execute("reset role")
    db.execute("update verification_queue set state = 'assigned' where id = ?", (asked["w-taken"],))
    pid = one(db, """insert into places (name, category, location, status, listing_status) values ('Saffron Terrace', 'food', ?, 'open', 'live')
                     returning id""", (f"SRID=4326;POINT({lng} {lat})",))[0]
    eid = one(db, """insert into events (title, category, starts_at, venue_text, venue_location, listing_status, label, city_id)
                     values ('Oud Night', 'nightlife', ?, 'Tamarind Yard', ?, 'live', 'verified', ?) returning id""",
              (start.isoformat(), f"SRID=4326;POINT({lng} {lat + 0.02})", writer.city_uuid))[0]
    for table, i in (("places", pid), ("events", eid)):
        db.execute(f"update {table} set listing_status = 'removed' where id = ?", (i,))
    db.execute("set role tonightly_discovery")

    def question(n: str) -> tuple:
        r = one(db, "select state, decision, candidate_id from verification_queue where id = ?", (asked[n],))
        return r["state"], r["decision"], r["candidate_id"] is not None

    # At once, before any run: nobody can publish a find with the same name.
    for n in ("w-place", "w-event", "w-near"):
        assert question(n) == ("decided", "reject", False), n
        assert one(db, "select count(*) from candidates where id = ?", (cand[n],))[0] == 0, n
    for n in ("w-part", "w-taken", "w-other"):
        assert question(n)[2] and question(n)[0] != "decided", n

    for _ in range(2):  # the next runs: a clear match is emptied, an unsure one asked about with the warning
        rep = writer.sync(now)
        assert not rep.errors, rep.errors
        for n in ("w-place", "w-event"):
            r = one(db, "select visibility, title, payload from discovery_items where id = ?", (n,))
            assert r["visibility"] == "taken_down" and not r["title"] and json.loads(r["payload"]) == {}, n
            q = one(db, "select reasons, resolution, resolved_at, candidate_id from discovery_queue where item_id = ?", (n,))
            assert json.loads(q["reasons"]) == [] and q["resolution"] == "rejected" and q["resolved_at"] and q["candidate_id"] is None, n
        for n, warned in (("w-near", 1), ("w-part", 1), ("w-taken", 1), ("w-other", 0)):
            r = one(db, """select c.evidence from discovery_queue q join candidates c on c.id = q.candidate_id
                            where q.item_id = ? and q.resolved_at is null""", (n,))
            assert json.loads(r["evidence"])["notes"].count(TWIN_NOTE) == warned, (n, r["evidence"])
        assert tuple(one(db, "select (select count(*) from events), (select count(*) from places)")) == (before[0] + 1, before[1] + 1)


def test_an_open_question_about_a_removed_listing_is_closed_by_the_writer(live):
    """The writer's own path (discovery_forget_twin): the name differs in accents, so the removal did not find it."""
    from discovery.dedupe import Cluster
    from discovery.models import Decision, Place, SourceLink, SourceType
    from discovery.scoring import Verdict

    store, writer, ctx = live
    db, now = store.db, ctx.now
    lat, lng = -1.2911, 36.8411
    item = Place(id="w-accent", name="Café Zuhura", category="food", lat=lat, lng=lng, first_seen=now,
                 sources=[SourceLink("luma:nairobi", SourceType.TICKETING, "https://lu.ma/w-accent", "public-ical-facts", now, "w-accent")])
    store.save(Cluster(item, [item]), Verdict(Decision.QUEUE, 0.7, {}, {}, ["new venue"]), now, None)
    writer.sync(now)
    cid = str(one(db, "select candidate_id from discovery_queue where item_id = 'w-accent'")[0])
    vid = str(one(db, "select id from verification_queue where candidate_id = ?", (cid,))[0])
    db.execute("reset role")
    pid = one(db, """insert into places (name, category, location, status, listing_status) values ('Cafe Zuhura', 'food', ?, 'open', 'live')
                     returning id""", (f"SRID=4326;POINT({lng} {lat})",))[0]
    db.execute("update places set listing_status = 'removed' where id = ?", (pid,))
    db.execute("set role tonightly_discovery")
    assert one(db, "select count(*) from candidates where id = ?", (cid,))[0] == 1  # still open: this is the writer's to close
    assert not writer.sync(now).errors
    assert one(db, "select count(*) from candidates where id = ?", (cid,))[0] == 0
    assert tuple(one(db, "select state, decision from verification_queue where id = ?", (vid,))) == ("decided", "reject")
    assert one(db, "select visibility from discovery_items where id = 'w-accent'")[0] == "taken_down"
