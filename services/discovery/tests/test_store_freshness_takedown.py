import json
from datetime import datetime, timedelta

from discovery.dedupe import dedupe
from discovery.fetch import PoliteFetcher, Response
from discovery.freshness import detect_event_status, is_stale, next_check_at, run_rechecks, weekend_prewarm_due
from discovery.models import Decision, Event, EventStatus, ItemKind, Place, RawItem, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.pipeline import load_state, run
from discovery.scoring import Verdict

from conftest import checked_websites
from helpers import FIXTURES, fixture_ctx


def full_run(now, store, source="all", dry_run=False, optout=None):
    c = fixture_ctx(now, optout=optout)
    venues, checks = load_state(FIXTURES / "state.json")
    store.seed_source_checks(checks, now)
    return run(c.city, source, store=store, fetcher=c.fetcher, optout=c.optout, now=now, data_dir=FIXTURES,
               dry_run=dry_run, known_venues=venues)


def test_dry_run_writes_nothing(make_store, now):
    store = make_store()
    report = full_run(now, store, dry_run=True)
    assert report.counts()["publish"] >= 1
    assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == 0


def test_saved_run_fills_queue_history_merges_and_is_repeatable(make_store, now):
    store = make_store()
    first = full_run(now, store)
    n_items = store.db.execute("select count(*) from discovery_items").fetchone()[0]
    assert n_items == len(first.rows)
    assert store.queue() and all(q["due_by"] for q in store.queue())
    party = [r for r in first.rows if r.title == "Amapiano Rooftop Party"][0]
    assert party.decision == "queue"  # its ticket page is on Luma, which is never read: the link is not checked
    assert len(store.member_records(party.id)) == 3
    assert store.db.execute("select count(*) from discovery_merges").fetchone()[0] >= 1
    assert store.history_for(party.id)[0]["action"] == "discovered"
    # every saved item has last_checked
    assert store.db.execute("select count(*) from discovery_items where last_checked is null").fetchone()[0] == 0
    # second run: same IDs, no duplicates, no second open queue row per item
    second = full_run(now + timedelta(hours=1), store)
    assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == n_items
    open_rows = store.db.execute("select item_id, count(*) c from discovery_queue where resolved_at is null group by item_id having count(*) > 1").fetchall()
    assert open_rows == []
    assert {r.id for r in second.rows} == {r.id for r in first.rows}


def test_human_decision_stands_on_rerun_and_trains_source(make_store, now):
    store = make_store()
    first = full_run(now, store)
    jazz = [r for r in first.rows if r.decision == "queue" and r.title == "Jazz Thursdays"][0]
    before = store.source_history()["luma:nairobi"].checks
    store.resolve(jazz.id, "approved", "ops-1", now)
    assert store.get(jazz.id)["visibility"] == "live"
    assert store.source_history()["luma:nairobi"].checks == before + 1
    full_run(now + timedelta(hours=2), store)
    assert store.get(jazz.id)["visibility"] == "live" and store.get(jazz.id)["human_resolved"] == 1


def test_takedown_by_item_hides_item_and_sources_and_stays_down(make_store, now, tmp_path):
    store = make_store()
    optout = OptOutList.load(FIXTURES / "optout.json")
    optout.path = tmp_path / "optout.json"
    first = full_run(now, store, optout=optout)
    party = [r for r in first.rows if r.title == "Amapiano Rooftop Party"][0]
    t0 = now
    res = store.takedown(optout, t0, reason="promoter asked", requested_by="organiser", item_id=party.id)
    assert res.items_hidden == 1 and res.sources_hidden == 3
    assert (res.completed_at - res.requested_at) < timedelta(minutes=5)
    assert store.get(party.id)["visibility"] == "taken_down"
    saved = json.loads(optout.path.read_text())
    assert any("amapiano" in u or "fx002" in u for u in saved["urls"])
    again = full_run(now + timedelta(hours=1), store, optout=optout)
    assert all(r.title != "Amapiano Rooftop Party" for r in again.rows)


def test_takedown_by_item_holds_under_another_affiliate_link(make_store, now, tmp_path):
    store = make_store()
    page = "https://tickets.example/e/night-1"
    link = SourceLink("luma:nairobi", SourceType.TICKETING, "https://t.test/feed.ics", "t", now)
    store.seed_source_checks({"luma:nairobi": 0}, now)  # Postgres checks the source exists
    ev = Event(id="evt_aff", title="Test Night", start=now + timedelta(days=2), end=None, timezone="Africa/Nairobi",
               category="events", ticket_url=f"{page}?aff=oddtdtcreator", sources=[link], first_seen=now, last_checked=now)
    store.save(dedupe([ev], now).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, now)
    optout = OptOutList(path=tmp_path / "optout.json")
    store.takedown(optout, now, reason="promoter asked", requested_by="organiser", item_id="evt_aff")

    def raw(ticket_url):
        return RawItem(source="src", source_type=SourceType.TICKETING, url="https://guide.example/a", licence="test-made-up",
                       fetched_at=now, kind=ItemKind.EVENT, fields={"name": "Test Night", "ticket_url": ticket_url})

    for listed in (optout, OptOutList.load(optout.path)):
        for same in (page, f"{page}?aff=oddtdtcreator", f"{page}?aff=other", f"{page}?aff=other&utm_source=x"):
            assert listed.item_blocked(raw(same)) == "opted-out link in ticket_url", same
        assert listed.item_blocked(raw("https://tickets.example/e/night-2?aff=oddtdtcreator")) is None


def test_takedown_by_domain_and_venue(make_store, now, tmp_path):
    store = make_store()
    optout = OptOutList()
    optout.path = tmp_path / "o.json"
    full_run(now, store, optout=optout)
    res = store.takedown(optout, now, reason="venue opted out", requested_by="venue", domain="jiko.example")
    assert res.items_hidden >= 2  # the place and the chef's table event
    assert optout.url_blocked("https://jiko.example/menu")
    res = store.takedown(optout, now, reason="venue opted out", requested_by="venue", venue="Ngoma Lounge")
    assert res.items_hidden >= 1 and optout.venue_blocked("ngoma lounge")
    report = full_run(now + timedelta(hours=1), store, optout=optout)
    assert all("Ngoma" not in r.venue and "Ngoma" not in r.title for r in report.rows)
    assert any("opted-out venue" in why for _, why in report.dropped)


def test_purge_source_keeps_items_that_have_other_sources(make_store, now):
    store = make_store()
    first = full_run(now, store)
    jiko = [r for r in first.rows if r.title == "Jiko Collective Kitchen" and r.kind == "place"][0]
    res = store.purge_source("vendor:apify", now, "vendor data switched off")
    assert res.items_hidden >= 4  # vendor-only places gone
    row = store.get(jiko.id)
    assert row["visibility"] != "taken_down"
    payload = json.loads(row["payload"])
    assert [s["source"] for s in payload["sources"]] == ["jsonld:seeds"]
    assert payload["rating"] is None  # vendor-only field gone with the vendor


def test_schedule_and_stale_rule(now):
    ev = Event(id="e", title="x", start=now + timedelta(hours=4), end=None, timezone="Africa/Nairobi", category="events")
    assert next_check_at(ev, now) == now + timedelta(hours=1)
    ev.start = now + timedelta(hours=20)
    assert next_check_at(ev, now) == now + timedelta(hours=3)
    ev.start = now + timedelta(days=5)
    assert next_check_at(ev, now) == now + timedelta(days=1)
    ev.start = now + timedelta(days=30)
    assert next_check_at(ev, now) == now + timedelta(days=7)
    ev.category = "business"
    ev.start = now + timedelta(days=16)
    assert next_check_at(ev, now) == ev.start - timedelta(days=14)
    ev.start = now + timedelta(days=2)
    ev.last_checked = now - timedelta(hours=50)
    assert is_stale(ev, now)
    ev.last_checked = now - timedelta(hours=2)
    assert not is_stale(ev, now)
    # Thursday 3 Dec 2026 afternoon: a Saturday event checked this morning gets one more check
    thu = now.replace(hour=15)
    ev.start = datetime(2026, 12, 5, 20, 0, tzinfo=now.tzinfo)
    ev.last_checked = now.replace(hour=8)
    assert weekend_prewarm_due(ev, thu)


def test_detect_status():
    assert detect_event_status(404, "") == EventStatus.REMOVED
    assert detect_event_status(200, "<h1>Sold out</h1>") == EventStatus.SOLD_OUT
    assert detect_event_status(200, "<p>This event has been cancelled.</p>") == EventStatus.CANCELLED
    assert detect_event_status(200, "<p>Read our cancellation policy</p>") == EventStatus.SCHEDULED
    ld = '<script type="application/ld+json">{"@type":"MusicEvent","eventStatus":"https://schema.org/EventPostponed"}</script>'
    assert detect_event_status(200, ld) == EventStatus.POSTPONED


def test_recheck_job_cancel_sold_out_and_moved(make_store, now):
    store = make_store()
    pages = {
        "https://t.test/robots.txt": (200, "", "text/plain"),
        "https://t.test/a": (200, "<p>Sold out</p>", "text/html"),
        "https://t.test/b": (200, "<p>This event has been cancelled</p>", "text/html"),
        "https://t.test/c": (200, "<p>Moved to a new venue</p>", "text/html"),
        "https://t.test/d": (200, "<p>See you there</p>", "text/html"),
    }

    def transport(url, headers, timeout):
        st, text, ct = pages.get(url, (404, "", "text/html"))
        return Response(url=url, status=st, text=text, content_type=ct, final_url=url)

    fetcher = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None)
    link = SourceLink("luma:nairobi", SourceType.TICKETING, "https://t.test/feed.ics", "t", now - timedelta(days=1))
    store.seed_source_checks({"luma:nairobi": 0}, now)  # Postgres checks the source exists
    for k in "abcd":
        ev = Event(id=f"evt_{k}", title=f"Show {k}", start=now + timedelta(days=2), end=None, timezone="Africa/Nairobi",
                   category="events", ticket_url=f"https://t.test/{k}", sources=[link], first_seen=now, last_checked=now - timedelta(days=1))
        cl = dedupe([ev], now).clusters[0]
        store.save(cl, Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, now - timedelta(minutes=1))
    results = {r.item_id: r.action for r in run_rechecks(store, fetcher, OptOutList(), now)}
    assert results == {"evt_a": "sold_out", "evt_b": "cancelled", "evt_c": "queued", "evt_d": "unchanged"}
    assert store.get("evt_b")["page_until"] is not None and store.item("evt_b").status == EventStatus.CANCELLED
    assert store.get("evt_c")["visibility"] == "pending" and any(q["item_id"] == "evt_c" for q in store.queue())
    assert store.get("evt_d")["next_check_at"] > store.get("evt_d")["last_checked"]
    assert store.db.execute("select count(*) from discovery_rechecks").fetchone()[0] == 4


def test_place_closure_on_recheck_goes_to_a_person(make_store, now):
    store = checked_websites(make_store())

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="", final_url=url)
        return Response(url=url, status=200, text="<p>We are permanently closed. Thank you!</p>", content_type="text/html", final_url=url)

    link = SourceLink("jsonld:seeds", SourceType.STRUCTURED_MARKUP, "https://v.test/", "t", now)
    store.seed_source_checks({"jsonld:seeds": 0}, now)
    pl = Place(id="plc_v", name="Venue V", category="food", website="https://v.test/", sources=[link], first_seen=now, last_checked=now)
    store.save(dedupe([pl], now).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, now - timedelta(minutes=1))
    res = run_rechecks(store, PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None), OptOutList(), now)
    assert res[0].action == "queued"
    assert store.item("plc_v").status.value == "open"  # never auto-closed
    assert store.get("plc_v")["visibility"] == "pending"


def test_pii_scan_on_the_offline_store(make_store, now):
    from discovery.pii import scan

    store = make_store()
    full_run(now, store)
    rep = scan(store.db)
    assert rep.rows > 20 and rep.clean, rep.findings[:5]
