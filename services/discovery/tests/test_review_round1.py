"""Regression tests for the B26 review round 1 findings (three Opus reviewers, 30 Nov 2026).

Each test names the finding it pins: S = schedule and model path, W = live writer and schema,
F = fetching, rules and privacy.
"""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timedelta, timezone

import pytest

from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.extract import Extractor, StubProvider, validate
from discovery.fetch import Blocked, PoliteFetcher, Response, SourceBlocked, fixture_transport, is_private_host
from discovery.models import EventStatus
from discovery.optout import OptOutList
from discovery.page_reads import PageReads
from discovery.pages import PageStates, url_key
from discovery.prefilter import looks_like_event
from discovery.robots import Robots, wildcard_match
from discovery.store import Store

from conftest import NAIROBI, PG_URL
from test_cheap import NOW, TICKETING, collect, ctx_for  # noqa: F401
from test_cheap import city  # noqa: F401  (fixture)

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")
pytestmark = pytest.mark.usefixtures("fixture_links_checked")


# ------------------------------------------------------------------ fetching and robots


def test_F_B1_S1_conditional_requests_work_through_the_budgeted_fetcher():
    store = Store()
    fetcher = PoliteFetcher(transport=fixture_transport(TICKETING), min_interval=0, sleep=lambda s: None, cache=False)
    url = "https://tsasa.example/events/fx-sunset-sessions"
    for night in range(2):
        fetcher.reads = PageReads()  # another night: the hour is long over
        pages = PageStates(store)
        got = pages.read(BudgetedFetcher(fetcher, SourceBudget()), "s", url, lambda r: [], NOW)
        assert got == []
    assert pages.counts["s"]["not_modified"] == 1  # the second night sent If-None-Match and got a 304


def test_F_M1_M2_robots_byte_order_mark_and_empty_agent():
    r = Robots()
    r.parse(["﻿User-agent: *", "Disallow: /"])
    assert not r.can_fetch("PlansyDiscoveryBot", "https://x.example/private/page")
    r.parse(["User-agent:", "Allow: /", "", "User-agent: *", "Disallow: /private/"])
    assert not r.can_fetch("PlansyDiscoveryBot", "https://x.example/private/page")
    r.parse(["User-agent: p", "Allow: /", "", "User-agent: *", "Disallow: /"])
    assert not r.can_fetch("PlansyDiscoveryBot", "https://x.example/a")  # a prefix is not our token
    r.parse(["User-agent: PlansyDiscoveryBot/0.2", "Disallow: /x", "User-agent: *", "Allow: /"])
    assert not r.can_fetch("PlansyDiscoveryBot/0.2 (public pages only)", "https://x.example/x")
    r.parse(["User-agent: *", "Disallow: admin"])
    assert not r.can_fetch("PlansyDiscoveryBot", "https://x.example/admin")


def test_F_minor_wildcards_are_linear_and_encoding_is_compared_alike():
    t = time.monotonic()
    assert not wildcard_match("/" + "*a" * 12 + "b", "/" + "a" * 60)
    assert time.monotonic() - t < 0.1
    r = Robots()
    r.parse(["User-agent: *", "Disallow: /search?q=a%20b"])
    assert not r.can_fetch("PlansyDiscoveryBot", "https://x.example/search?q=a%20b")


def test_F_minor_shared_address_space_is_private():
    assert is_private_host("100.64.1.1") and is_private_host("0.0.0.0") and not is_private_host("8.8.8.8")


def test_F_M3_pages_with_different_queries_keep_their_own_state():
    assert url_key("https://x.example/event?id=1") != url_key("https://x.example/event?id=2")
    assert url_key("https://X.example/event?id=1#t") == url_key("https://x.example/event?id=1")


def test_F_M4_feeds_are_read_again_with_todays_date():
    """A feed's dates and repeat rules depend on today. pxread1 round 1: its text is no longer kept, so it is asked for
    in full every time, never with "has this changed?"."""
    ics = ("BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a@x\nDTSTART:20270220T180000Z\nSUMMARY:Concert\nEND:VEVENT\n"
           "END:VCALENDAR\n")
    calls, asked_with = [], []

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="")
        asked_with.append(headers.get("If-None-Match"))
        if headers.get("If-None-Match") == '"v"':
            return Response(url=url, status=304, text="", headers={"etag": '"v"'})
        return Response(url=url, status=200, text=ics, headers={"etag": '"v"'}, final_url=url)

    store, at = Store(), [NOW]
    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False, reads=PageReads(clock=lambda: at[0]))
    for when in (NOW, NOW + timedelta(days=70)):
        at[0] = when
        PageStates(store).read(f, "s", "https://x.example/feed.ics", lambda r, w=when: calls.append((w, r.text)) or [], when)
    assert [c[0] for c in calls] == [NOW, NOW + timedelta(days=70)] and calls[1][1] == ics
    assert asked_with == [None, None]


def test_a_page_never_remembers_what_is_taken_down(city):
    """pf18 review, finding 5: the next read of a feed, and a feed that did not change, keep nothing of a removed event."""
    from discovery.adapters.base import AdapterContext
    from discovery.adapters.feeds import FeedAdapter
    from discovery.dedupe import Cluster
    from discovery.models import Decision
    from discovery.normalise import normalise
    from discovery.scoring import Verdict

    def event(uid: str, title: str) -> str:
        return (f"BEGIN:VEVENT\nUID:{uid}\nDTSTART:20270120T180000Z\nDTEND:20270120T210000Z\nSUMMARY:{title}\n"
                "LOCATION:Made-up Hall\nEND:VEVENT\n")

    ics = feed = "BEGIN:VCALENDAR\n" + event("gone@x", "Quillfeather Night") + event("stays@x", "Marula Night") + "END:VCALENDAR\n"
    asked_with = []

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="")
        asked_with.append(headers.get("If-None-Match"))
        if headers.get("If-None-Match") == '"v"':
            return Response(url=url, status=304, text="", headers={"etag": '"v"'})
        return Response(url=url, status=200, text=ics, headers={"etag": '"v"'}, final_url=url)

    store, url = Store(), "https://x.example/feed.ics"
    src = city.source("ticketing:mookh")
    adapter = FeedAdapter(src, AdapterContext(city, None, OptOutList(), NOW, TICKETING))
    at = [NOW]  # each read is an hour after the one before
    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False, reads=PageReads(clock=lambda: at[0]))

    def read():
        at[0] += timedelta(hours=1)
        return PageStates(store).read(f, src.id, url, lambda r: adapter.parse_feed(url, r.text), NOW, city=city)

    def kept() -> str:
        r = store.db.execute("select items, body from discovery_page_state where url = ?", (url,)).fetchone()
        return f"{r[0]} {r[1]}"

    items = {i.fields["title"]: normalise(i, city) for i in read()}
    assert set(items) == {"Quillfeather Night", "Marula Night"} and "Quillfeather" in kept()
    item = items["Quillfeather Night"]
    store.save(Cluster(item, [item]), Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, None)
    # As the database does it on a removal; the page is still remembered here, so the 304 is tested too.
    store.db.execute("update discovery_items set visibility = 'taken_down' where id = ?", (item.id,))
    for _ in range(3):  # read in full each time (pxread1 round 1: no text of a feed is kept, so nothing to ask 304 with)
        read()
        assert "Quillfeather" not in kept() and "Marula Night" in kept()
    assert asked_with == [None, None, None, None]
    assert store.db.execute("select body, etag from discovery_page_state").fetchone()[:] == (None, None)
    # A page that is not a feed is still asked "has this changed?", and its 304 keeps nothing of it either.
    page = "https://x.example/one"
    ics = "<html><main>One night</main></html>"  # what the made-up site answers now
    parse = lambda r: [i for i in adapter.parse_feed(url, feed)]  # noqa: E731
    asked_with.clear()
    for n in range(2):
        at[0] += timedelta(hours=1)
        if n:
            store.db.execute("update discovery_items set visibility = 'taken_down' where id = ?", (item.id,))
        else:
            store.db.execute("update discovery_items set visibility = 'live' where id = ?", (item.id,))
        PageStates(store).read(f, src.id, page, parse, NOW, city=city)
        text = store.db.execute("select items from discovery_page_state where url = ?", (page,)).fetchone()[0]
        assert ("Quillfeather" in text) == (n == 0) and "Marula Night" in text
    assert asked_with == [None, '"v"']


def test_F_M6_page_limit_rotates_through_the_site(city):
    store = Store()
    src = city.source("ticketing:mookh")
    src.options["max_pages"] = 1
    src.options["exclude"] = "/legal/|/api/"
    _, ctx1 = collect(city, "ticketing:mookh", pages=PageStates(store))
    _, ctx2 = collect(city, "ticketing:mookh", pages=PageStates(store))

    def pages_read(ctx):
        return [line.split()[1] for line in ctx.fetcher.log if "sitemap" not in line and "robots" not in line]

    assert len(pages_read(ctx1)) == 1 and len(pages_read(ctx2)) == 1
    assert pages_read(ctx1) != pages_read(ctx2)  # the limit rotates: night 2 reads what night 1 left


def test_F_M7_whole_country_listings_need_nairobi_evidence(city):
    from discovery.adapters.ticketing import TicketingAdapter

    ctx = ctx_for(city)
    a = TicketingAdapter(city.source("ticketing:quicket"), ctx)
    # "Mombasa CBD": CBD is also a Nairobi area, so a person checks (round 3).
    cases = {"Diani Beach, South Coast": "outside_city", "Mombasa CBD": "location_unconfirmed", "Thika, Kiambu": "outside_city",
             "Maasai Mara, Narok": "outside_city", "Somewhere Lounge": "location_unconfirmed", "Westlands, Nairobi": None}
    for where, flag in cases.items():
        html = ('<script type="application/ld+json">[{"@type":"Event","name":"X","startDate":"2026-12-20T18:00:00Z",'
                f'"location":{{"@type":"Place","name":"{where}"}},"url":"https://quicket.example/events/1-x/"}}]</script>')
        items = a.parse_page("https://quicket.example/events/kenya/", html, listing_page=True)
        got = items[0].flags & {"outside_city", "location_unconfirmed"}
        assert got == ({flag} if flag else set()), where


def test_F_M8_remembered_pages_keep_no_text_and_no_person_organiser():
    from discovery.config import SourceConfig
    from discovery.models import ItemKind, RawItem, SourceType
    from discovery.pages import cache_form
    from helpers import fixture_ctx

    c = fixture_ctx(NOW).city
    raw = RawItem("s", SourceType.CALENDAR_FEED, "u", "l", NOW, ItemKind.EVENT,
                  {"title": "Jam", "start": NOW + timedelta(days=2), "venue_name": "Ngoma Lounge",
                   "organiser": "Jane Wanjiku", "_text": "Entry KES 500. Call 0712 345 678", "description": "long"})
    kept = cache_form(raw, c)
    assert "_text" not in kept.fields and "description" not in kept.fields
    assert kept.fields["organiser"] is None and kept.fields["price_min"] == 500
    del SourceConfig


def test_F_M9_a_host_that_pushed_back_rests_across_runs():
    store = Store()

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="")
        return Response(url=url, status=429, text="slow down", headers={"retry-after": "7200"})

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None,
                      on_block=lambda h, r, u: store.block_host(h, r, u))
    with pytest.raises(SourceBlocked):
        f.get("https://busy.example/a")
    blocks = store.host_blocks(datetime.now(timezone.utc))
    assert "busy.example" in blocks and blocks["busy.example"] > datetime.now(timezone.utc) + timedelta(hours=23)
    asked = []
    g = PoliteFetcher(transport=lambda u, h, t: asked.append(u) or Response(url=u, status=200, text="ok"),
                      min_interval=0, sleep=lambda s: None, cooldowns=blocks)
    with pytest.raises(SourceBlocked):
        g.get("https://busy.example/b")
    assert asked == []  # not even robots.txt is asked again


def test_F_minor_crawl_delay_too_long_skips_the_host():
    f = PoliteFetcher(transport=lambda u, h, t: Response(url=u, status=200, text="User-agent: *\nCrawl-delay: 86400\n")
                      if u.endswith("robots.txt") else Response(url=u, status=200, text="x"),
                      min_interval=0, sleep=lambda s: (_ for _ in ()).throw(AssertionError("slept")))
    with pytest.raises(Blocked):
        f.get("https://slow.example/a")


# ------------------------------------------------------------------ the model path


def test_S3_F_M5_pages_past_the_model_cap_stay_waiting(city):
    ex = Extractor(Store(), None, max_per_source=1)
    src = city.source("ticketing:tsasa")
    ex.read_text(src, "https://a.example/1", "Live band this Friday 8pm, entry KES 500", NOW)
    ex.read_text(src, "https://a.example/2", "DJ night this Saturday 9pm, tickets KES 800", NOW)
    assert {"https://a.example/1", "https://a.example/2"} <= ex.waiting_urls


def test_S_minor_validator_drops_bare_links_bad_schemes_and_backwards_ends():
    out = {"events": [{"title": "Party at evil-tickets.co/pay now", "start": "2026-12-12T20:00:00+03:00",
                       "end": "2026-12-12T18:00:00+03:00", "venue_name": "www.x.ke lounge",
                       "ticket_url": "httpx://tsasa.example/x", "confidence": 0.9}]}
    events, problems, _ = validate(out, "https://tsasa.example/a", NOW, NAIROBI)
    e = events[0]
    assert "evil-tickets" not in e["title"] and "www.x.ke" not in (e["venue_name"] or "")
    assert e["ticket_url"] is None and e["end"] is None


def test_S_minor_unexpected_keys_alone_do_not_buy_a_second_pass():
    from discovery.extract import needs_second_pass

    assert not needs_second_pass([{"confidence": 0.95, "venue_name": "Ngoma", "address": None}], True)


def test_S_minor_opening_hours_are_not_events():
    assert not looks_like_event("Open Monday to Sunday 10am to 11pm. Reservations recommended.")
    assert looks_like_event("Live band this Friday 8pm, entry KES 500")


def test_S_minor_model_read_items_always_go_to_a_person():
    from discovery.dedupe import Cluster
    from discovery.models import Event
    from discovery.scoring import ScoringContext, always_human
    from helpers import fixture_ctx

    c = fixture_ctx(NOW).city
    ev = Event(id="e", title="x", start=NOW + timedelta(days=1), end=None, timezone="Africa/Nairobi", category="events",
               flags={"model_read"})
    assert "read by a model, not by rules" in always_human(Cluster(ev, [ev]), ScoringContext(city=c, now=NOW))


# ------------------------------------------------------------------ store (both databases)


def test_W8_a_console_hold_stays_held_without_a_new_source(make_store):
    from test_store_freshness_takedown import full_run

    store = make_store()
    first = full_run(NOW, store)
    q = next(r for r in first.rows if r.decision == "queue")
    store.db.execute(
        "update discovery_items set visibility = 'held', hold_until = ?, hidden_reason = 'on hold in the console' where id = ?",
        ((NOW + timedelta(days=7)).astimezone(timezone.utc).isoformat(), q.id))
    full_run(NOW + timedelta(hours=1), store)
    assert store.get(q.id)["visibility"] == "held"


# ------------------------------------------------------------------ the live writer (Postgres)

from test_writer import live, live_run, one  # noqa: E402,F401  (fixture and helpers)
from test_schedule import Clock, sched  # noqa: E402,F401


def _queued(store, report, title):
    r = next(x for x in report.rows if x.title == title and x.decision == "queue")
    cand = one(store.db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (r.id,))[0]
    return r, cand


def _as_owner(db, sql, params=()):
    db.execute("reset role")
    try:
        return db.execute(sql, params)
    finally:
        db.execute("set role tonightly_discovery")


@pg
def test_W2_a_decision_survives_the_pipeline_closing_the_queue_row_first(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    store.db.execute("update discovery_queue set resolved_at = now(), resolution = 'rejected', reviewer = 'pipeline' "
                     "where candidate_id = ?", (cand,))
    store.db.execute("update verification_queue set state = 'decided', decision = 'reject', decided_at = now(), "
                     "decided_by = gen_random_uuid() where candidate_id = ?", (cand,))
    sync = writer.sync(ctx.now + timedelta(hours=1))
    assert sync.decisions == 1 and store.get(r.id)["human_resolved"]


@pg
def test_W3_a_listing_under_a_takedown_is_never_revived(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    store.db.execute("update discovery_items set visibility = 'held', updated_at = now() where id = ?", (party.id,))
    writer.sync(ctx.now)
    lid = store.get(party.id)["listing_id"]
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "hidden"
    _as_owner(store.db, """insert into takedown_requests (channel, scope, targets, state, due_at)
                           values ('email', 'item', ?, 'hidden', now() + interval '24 hours')""",
              (json.dumps([{"table": "events", "id": str(lid)}]),))
    store.db.execute("update discovery_items set visibility = 'live', updated_at = now() where id = ?", (party.id,))
    writer.sync(ctx.now)
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "hidden"


@pg
def test_W4_a_weekly_series_with_one_ticket_link_lists_every_date(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    from test_writer import _party_ticket

    party_id, ticket, start = _party_ticket(ctx)
    lid = store.get(party_id)["listing_id"]
    # Next week's edition, same ticket link: a new listing without the link (the first date keeps it).
    from discovery.dedupe import dedupe
    from discovery.scoring import Verdict
    from discovery.models import Decision

    nxt = store.item(party_id)
    nxt.id, nxt.start = "evt_nextweek", start + timedelta(days=7)
    nxt.end = None
    store.save(dedupe([nxt], ctx.now).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), ctx.now, ctx.now)
    writer.sync(ctx.now)
    new = store.get("evt_nextweek")
    assert new["listing_id"] and str(new["listing_id"]) != str(lid) and new["listing_role"] == "created"
    assert one(store.db, "select ticket_url from events where id = ?", (new["listing_id"],))[0] is None


@pg
def test_W6_a_paused_source_does_not_freeze_a_cancellation(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    _as_owner(store.db, "update sources set paused = true where key = 'luma:nairobi'")
    writer.load_controls()
    item = store.item(party.id)
    item.status = EventStatus.CANCELLED
    store.update_item(item, ctx.now + timedelta(hours=1), checked_status="cancelled")
    writer.sync(ctx.now + timedelta(hours=1))
    lid = store.get(party.id)["listing_id"]
    assert one(store.db, "select status from events where id = ?", (lid,))[0] == "cancelled"


@pg
def test_W7_staff_edits_are_not_overwritten(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    store.db.execute("update events set title = 'Amapiano Rooftop Party (corrected)' where id = ?", (lid,))
    item = store.item(party.id)
    item.title = "AMAPIANO ROOFTOP PARTY!!"
    store.update_item(item, ctx.now + timedelta(hours=1))
    writer.sync(ctx.now + timedelta(hours=1))
    assert one(store.db, "select title from events where id = ?", (lid,))[0] == "Amapiano Rooftop Party (corrected)"


@pg
def test_W9_a_purged_source_leaves_open_candidates(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    src = json.loads(one(store.db, "select evidence from candidates where id = ?", (cand,))[0])["source_refs"][0]
    _as_owner(store.db, "update sources set opted_out = true where id = ?", (src,))
    writer.load_controls()
    writer.sync(ctx.now + timedelta(hours=1))
    c = one(store.db, "select fields, decision from candidates where id = ?", (cand,))
    assert json.loads(c["fields"]) == {} and c["decision"] == "rejected"
    assert one(store.db, "select state from verification_queue where candidate_id = ?", (cand,))[0] == "decided"


@pg
def test_W10_an_opt_out_after_publishing_takes_the_listing_down_on_the_next_tick(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    _as_owner(store.db, "insert into source_optouts (pattern, scope) values ('tickets.example-ke.test', 'domain')")
    optout = OptOutList()
    writer.load_optouts(optout)
    writer.sync(ctx.now, optout)
    assert one(store.db, "select count(*) from private.optout_violations()")[0] == 0


@pg
def test_W11_a_queue_row_resolved_from_the_command_line_leaves_the_console(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    store.resolve(r.id, "rejected", "ops-1", ctx.now)
    writer.sync(ctx.now)
    assert one(store.db, "select state from verification_queue where candidate_id = ?", (cand,))[0] == "decided"


@pg
def test_W5_a_merged_away_item_hands_its_listing_over(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    other = next(r for r in report.rows if r.decision == "queue" and r.kind == "event")
    lid = store.get(party.id)["listing_id"]
    assert lid and not store.get(other.id)["listing_id"]
    store.resolve(party.id, "merged", "ops-1", ctx.now, same_as=other.id)  # a person says they are the same
    assert store.get(party.id) is None and str(store.get(other.id)["listing_id"]) == str(lid)


# ------------------------------------------------------------------ the schedule (Postgres)


@pg
def test_S4_a_failed_night_keeps_its_sources_due_and_says_so(sched, monkeypatch):
    s, clock, _ = sched
    import discovery.pipeline as p

    monkeypatch.setattr(p, "dedupe", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
    out = s.tick()
    assert "night_failed:nairobi" in out["alerts"]
    assert {x.id for x in s.due_sources(date(2026, 12, 3), clock.t)} >= {"luma:nairobi"}


@pg
def test_S5_a_tripped_breaker_is_written_to_the_source_and_stays(sched):
    s, clock, _ = sched
    s.tick()
    ref = s.writer.controls["luma:nairobi"].uuid
    for i in range(20):
        s.db.execute("insert into spot_checks (item_table, item_id, source_id, sampled_at, correct) "
                     "values ('events', gen_random_uuid(), ?, ?, ?)", (ref, (clock.t - timedelta(days=1)).isoformat(), i > 0))
    clock.t += timedelta(hours=1)
    s.tick()
    assert one(s.db, "select human_only from sources where id = ?", (ref,))[0] is True
    clock.t += timedelta(days=10)  # the samples age out; the breaker does not reset itself
    s.tick()
    assert one(s.db, "select human_only from sources where id = ?", (ref,))[0] is True
    assert one(s.db, "select resolved_at from discovery_alerts where key = 'source_breaker:luma:nairobi'")[0] is None


@pg
def test_S6_yesterdays_budget_alert_resolves(sched):
    s, clock, _ = sched
    from discovery.budget import load_company_budget, record_spend

    b = load_company_budget(s.db, clock.t.date())
    record_spend(s.db, b, b.cap_micro_usd)
    s.tick()
    clock.t += timedelta(days=1)
    s.tick()
    open_keys = {r[0] for r in s.db.execute("select key from discovery_alerts where resolved_at is null").fetchall()}
    assert not any(k.startswith("company_budget:2026-12-03") for k in open_keys)


@pg
def test_S7_a_purged_source_is_not_due(sched):
    s, clock, _ = sched
    s.store.purge_source("rss:organisers", clock.t, "test")
    assert "rss:organisers" not in {x.id for x in s.due_sources(date(2026, 12, 3), clock.t)}


@pg
def test_S8_one_failing_step_does_not_stop_the_tick(sched, monkeypatch):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 14, 0, tzinfo=NAIROBI)
    monkeypatch.setattr(s, "recheck", lambda now: (_ for _ in ()).throw(RuntimeError("disk full")))
    out = s.tick()
    assert "tick_step_failed:nairobi:rechecks" in out["alerts"] and out["writer"] is not None
    monkeypatch.undo()
    clock.t += timedelta(minutes=15)
    s.tick()
    assert one(s.db, "select resolved_at from discovery_alerts where key = 'tick_step_failed:nairobi:rechecks'")[0]


@pg
def test_S2_model_cost_lands_on_the_sources_run(sched):
    s, clock, _ = sched
    s.tick()
    s.extractor.cost_by_source["luma:nairobi"] = 1234
    s._flush_model()
    got = one(s.db, "select cost_micro_usd from discovery_runs where source_key = 'luma:nairobi' order by started_at desc limit 1")[0]
    assert got == 1234


# ------------------------------------------------------------------ review round 2


@pytest.mark.parametrize("where", ["Panari Hotel, Mombasa Road, Nairobi", "Thika Road Mall (TRM)", "Garden City Mall, Thika Road",
                                   "Kiambu Road, Ridgeways", "Uganda House, Kenyatta Avenue", "Accra Road, Nairobi CBD",
                                   "Coast Bar & Grill, Kilimani"])
def test_R2_F_M1_nairobi_roads_named_after_towns_are_not_rejected(city, where):
    from discovery.adapters.ticketing import TicketingAdapter

    a = TicketingAdapter(city.source("ticketing:quicket"), ctx_for(city))
    html = ('<script type="application/ld+json">[{"@type":"Event","name":"X","startDate":"2026-12-20T18:00:00Z",'
            f'"location":{{"@type":"Place","name":"{where}"}},"url":"https://quicket.example/events/1-x/"}}]</script>')
    item = a.parse_page("https://quicket.example/events/kenya/", html, listing_page=True)[0]
    assert "outside_city" not in item.flags


def test_R2_F_M2_M3_remembered_pages_and_feed_bodies_hold_no_contacts():
    from discovery.models import ItemKind, RawItem, SourceType
    from discovery.pages import cache_form, clean_feed_body
    from helpers import fixture_ctx

    c = fixture_ctx(NOW).city
    raw = RawItem("s", SourceType.TICKETING, "u", "l", NOW, ItemKind.EVENT,
                  {"title": "Party, book on 0712 345 678", "start": NOW + timedelta(days=2),
                   "venue_name": "Ngoma Lounge jane@gmail.com", "address": "WhatsApp +254 712 345 678",
                   "ticket_url": "https://wa.me/254712345678", "performers": ["DJ X 0712345678"]})
    kept = json.dumps(cache_form(raw, c).fields, default=str)
    assert "0712" not in kept and "jane@" not in kept and "wa.me" not in kept and "254 712" not in kept
    body = clean_feed_body("BEGIN:VCALENDAR\nBEGIN:VEVENT\nORGANIZER;CN=Jane Wanjiku:mailto:jane.wanjiku@gmail.com\n"
                           "ATTENDEE;CN=Tom:mailto:t@x.com\nDESCRIPTION:Call me on 0712 345 678\nSUMMARY:Jam\nEND:VEVENT\n"
                           "END:VCALENDAR\n")
    assert "Wanjiku" not in body and "gmail" not in body and "0712" not in body and "ATTENDEE" not in body
    assert "SUMMARY:Jam" in body


def test_R2_F_M4_M5_failed_and_refused_pages_do_not_starve_the_site():
    from discovery.adapters.ticketing import TicketingAdapter  # noqa: F401
    store = Store()
    pages = PageStates(store)

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="")
        if url.endswith("/login-wall"):
            return Response(url=url, status=302, text="", location="https://s.example/auth/login")
        return Response(url=url, status=404, text="")

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False)
    with pytest.raises(SourceBlocked):
        pages.read(f, "s", "https://s.example/login-wall", lambda r: [], NOW)
    with pytest.raises(Blocked):  # remembered: not asked again for 30 days (the host rests anyway)
        pages.read(f, "s", "https://s.example/login-wall", lambda r: [], NOW + timedelta(days=2))
    g = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False)
    with pytest.raises(Exception):
        pages.read(g, "s", "https://s.example/gone", lambda r: [], NOW)
    assert pages.get("https://s.example/gone") is not None  # noted, so the rotation puts it at the back


def test_R2_F_minor_login_slugs_and_trailing_dots():
    from discovery.fetch import _login_path

    assert _login_path("/auth/login") and _login_path("/accounts/login/") and not _login_path("/login-night-live/")
    assert is_private_host("localhost.") and is_private_host("metadata.google.internal.")


def test_R2_S_M4_model_flags_survive_a_merge():
    from discovery.dedupe import STICKY_FLAGS

    assert {"model_read", "date_ambiguous", "location_unconfirmed"} <= STICKY_FLAGS


def test_R2_S_m11_ordinary_words_are_not_dates():
    assert not looks_like_event("You may enjoy the sun on our terrace. Entry is free for members.")
    assert looks_like_event("Sat 12 Dec, gates open 2pm")


def test_R2_pii_scan_no_false_alarms_on_ordinary_text():
    from discovery.pii import OBFUSCATED_EMAIL, SPACED_PHONE

    assert not OBFUSCATED_EMAIL.search("Nightlife at Alchemist. Free entry.")
    assert not SPACED_PHONE.search("07.12.2026 11:00")
    assert SPACED_PHONE.search("call 07 22 12 34 56")


@pg
def test_R2_W_M1_approved_from_the_command_line_is_published(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    store.resolve(r.id, "approved", "ops-1", ctx.now)
    writer.sync(ctx.now)
    writer.sync(ctx.now)
    assert store.get(r.id)["listing_id"] is not None
    assert one(store.db, "select decision from verification_queue where candidate_id = ?", (cand,))[0] == "publish"


@pg
def test_R2_W_M4_a_staff_status_is_not_flipped_back(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    store.db.execute("update events set status = 'cancelled', performers = '{Someone Else}' where id = ?", (lid,))
    item = store.item(party.id)
    item.title = item.title + "!"
    store.update_item(item, ctx.now + timedelta(hours=1))
    writer.sync(ctx.now + timedelta(hours=1))
    ev = one(store.db, "select status, performers from events where id = ?", (lid,))
    assert ev["status"] == "cancelled" and list(ev["performers"]) == ["Someone Else"]


@pg
def test_R2_W_M5_the_kill_switch_reaches_open_candidates(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    store.purge_source("luma:nairobi", ctx.now, "kill switch")
    writer.sync(ctx.now)
    assert one(store.db, "select state from verification_queue where candidate_id = ?", (cand,))[0] == "decided"


@pg
def test_R2_S_M5_a_staff_reset_of_the_breaker_sticks(sched):
    s, clock, _ = sched
    s.tick()
    ref = s.writer.controls["luma:nairobi"].uuid
    for i in range(20):
        s.db.execute("insert into spot_checks (item_table, item_id, source_id, sampled_at, correct) "
                     "values ('events', gen_random_uuid(), ?, ?, ?)", (ref, (clock.t - timedelta(hours=2)).isoformat(), i > 0))
    clock.t += timedelta(minutes=15)
    s.tick()
    assert one(s.db, "select human_only from sources where id = ?", (ref,))[0] is True
    _as_owner(s.db, "update sources set human_only = false where id = ?", (ref,))  # staff reset
    for _ in range(2):
        clock.t += timedelta(minutes=15)
        s.tick()
    assert one(s.db, "select human_only from sources where id = ?", (ref,))[0] is False


@pg
def test_R2_S_M1_interrupted_runs_count_as_failed_tries(sched):
    s, clock, _ = sched
    s.writer.ensure_sources(clock.t)
    for _ in range(3):
        s.db.execute("insert into discovery_runs (source_id, source_key, city, trigger, started_at) values (?, 'luma:nairobi', 'nairobi', 'nightly', ?)",
                     (s.writer.controls["luma:nairobi"].uuid, clock.t.isoformat()))
        s.db.execute("""update discovery_runs set finished_at = ?, stopped_reason = 'failed: interrupted'
                         where finished_at is null""", (clock.t.isoformat(),))
    assert "luma:nairobi" not in {x.id for x in s.due_sources(date(2026, 12, 3), clock.t)}
    assert "luma:nairobi" in s._gave_up(date(2026, 12, 3), s.cfg.window_bounds(date(2026, 12, 3), clock.t)[0])


@pg
def test_R2_W_M3_merging_into_our_own_hidden_listing_brings_it_back(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    item = store.item(party.id)
    item.status = EventStatus.MOVED  # a re-check: moved, to a person; our listing comes down while it waits
    store.update_item(item, ctx.now, visibility="pending", decision="queue", checked_status="moved")
    from discovery.models import Decision
    from discovery.scoring import Verdict

    store.enqueue(item, Verdict(Decision.QUEUE, 0.0, {}, {}, ["re-check: moved"]), ctx.now)
    writer.sync(ctx.now)
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "hidden"
    cand = one(store.db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (party.id,))[0]
    assert str(one(store.db, "select match_id from candidates where id = ?", (cand,))[0]) == str(lid)
    store.db.execute("update candidates set decision = 'merged' where id = ?", (cand,))
    store.db.execute("update verification_queue set state = 'decided', decision = 'merge', decided_at = now(), "
                     "decided_by = gen_random_uuid() where candidate_id = ?", (cand,))
    writer.sync(ctx.now + timedelta(minutes=15))
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "live"


@pg
def test_R2_W_M2_merging_two_items_on_one_listing_keeps_it_live(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    other = next(r for r in report.rows if r.decision == "queue" and r.kind == "event")
    store.db.execute("update discovery_items set listing_table = 'events', listing_id = ?, listing_role = 'attached' where id = ?",
                     (lid, other.id))
    store.resolve(party.id, "merged", "ops-1", ctx.now, same_as=other.id)
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "live"
    assert store.get(other.id)["listing_role"] == "created"


@pg
def test_R2_S_M2_a_tick_whose_start_fails_says_so(sched, monkeypatch):
    s, clock, _ = sched
    import discovery.schedule as sch

    monkeypatch.setattr(sch, "breaker_states", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("grant revoked")))
    clock.t = datetime(2026, 12, 3, 14, 0, tzinfo=NAIROBI)
    out = s.tick()
    assert "tick_step_failed:nairobi:start" in out["alerts"]


# ------------------------------------------------------------------ review round 3


def test_R3_F_B1_a_kept_feed_reads_the_same_as_the_fresh_one():
    from discovery.adapters.feeds import FeedAdapter
    from discovery.normalise import normalise
    from discovery.pages import clean_feed_body
    from helpers import FIXTURES, fixture_ctx

    ctx = fixture_ctx(NOW)
    src = ctx.city.source("luma:nairobi")
    a = FeedAdapter(src, ctx)
    raw_text = (FIXTURES / "web" / "luma-nairobi.ics").read_text()
    fresh = a.parse_feed("https://api.lu.ma/x", raw_text)
    kept = a.parse_feed("https://api.lu.ma/x", clean_feed_body(raw_text))
    assert [i.external_id for i in fresh] == [i.external_id for i in kept]
    assert len({i.external_id for i in kept}) == len(kept)

    def facts(i):
        e = normalise(i, ctx.city)
        return (e.id, e.title, e.start, e.venue_name, e.price_min, e.is_free, e.age_limit, sorted(e.flags - {"organiser_withheld"}))

    assert [facts(i) for i in fresh] == [facts(i) for i in kept]


def test_R3_F_M2_a_429_rests_the_host_but_marks_no_page_refused():
    store = Store()
    pages = PageStates(store)
    calls = {"n": 0}

    def transport(url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="")
        calls["n"] += 1
        return Response(url=url, status=429, text="", headers={"retry-after": "120"})

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False)
    with pytest.raises(SourceBlocked):
        pages.read(f, "s", "https://busy.example/feed.ics", lambda r: [], NOW)
    with pytest.raises(SourceBlocked):  # the same run: not asked, and nothing noted about this other page
        pages.read(f, "s", "https://busy.example/other", lambda r: [], NOW)
    assert not pages.refused("https://busy.example/feed.ics", NOW + timedelta(days=2))
    assert pages.get("https://busy.example/other") is None and calls["n"] == 1


@pytest.mark.parametrize("where,flag", [
    ("Garden City Mall, Thika Superhighway", "location_unconfirmed"),
    ("Moi Stadium Kasarani, Thika Super Highway", None),
    ("Great Rift Valley Lodge, Naivasha, Nairobi-Nakuru Highway", "outside_city"),
    ("Lukenya Getaway, Nairobi-Mombasa Road, Machakos", "outside_city"),
    ("Nairobi Club", None),
])
def test_R3_F_M3_M4_highways_and_routes(city, where, flag):
    from discovery.adapters.ticketing import TicketingAdapter

    a = TicketingAdapter(city.source("ticketing:quicket"), ctx_for(city))
    html = ('<script type="application/ld+json">[{"@type":"Event","name":"X","startDate":"2026-12-20T18:00:00Z",'
            f'"location":{{"@type":"Place","name":"{where}"}},"url":"https://quicket.example/events/1-x/"}}]</script>')
    item = a.parse_page("https://quicket.example/events/kenya/", html, listing_page=True)[0]
    assert item.flags & {"outside_city", "location_unconfirmed"} == ({flag} if flag else set())


def test_R3_S_M2_one_bad_link_in_a_model_answer_loses_nothing_else(city, tmp_path):
    from discovery.extract import text_key

    store = Store()
    src = city.source("ticketing:tsasa")
    texts = ["Live band this Friday 8pm, entry KES 500", "DJ night this Saturday 9pm, tickets KES 800"]
    ex = Extractor(store, StubProvider(tmp_path))
    for n, t in enumerate(texts):
        ex.read_text(src, f"https://a.example/{n}", t, NOW)
    good = {"events": [{"title": "Band", "start": "2026-12-04T20:00:00+03:00", "venue_name": "Ngoma", "confidence": 0.95}]}
    bad = {"events": [{"title": "DJ", "start": "2026-12-05T21:00:00+03:00", "venue_name": "Kiza",
                       "ticket_url": "http://[evil", "confidence": 0.95}]}
    from discovery import privacy

    for t, o in zip(texts, (good, bad)):
        (tmp_path / f"{text_key(privacy.scrub(t))}.json").write_text(json.dumps({"output": o, "tokens_in": 100, "tokens_out": 10}))
    out = ex.flush(NOW, NAIROBI)
    assert out["done"] == 2 and not out.get("poll_errors")  # the bad link is dropped, not the batch


@pg
def test_R3_W_M1_pausing_the_source_that_named_an_item_does_not_split_it(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    _as_owner(store.db, "update sources set paused = true where key = 'luma:nairobi'")
    writer.load_controls()
    live_run(store, writer, ctx, now=ctx.now + timedelta(days=1))
    parties = one(store.db, "select count(*) from events where title ilike 'amapiano%' and listing_status = 'live'")[0]
    assert parties == 1 and store.get(party.id) is not None and str(store.get(party.id)["listing_id"]) == str(lid)


@pg
def test_R3_W_M2_the_consoles_real_merge_brings_our_hidden_listing_back(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    party = next(r for r in report.rows if r.title == "Amapiano Rooftop Party")
    lid = store.get(party.id)["listing_id"]
    item = store.item(party.id)
    item.status = EventStatus.MOVED
    store.update_item(item, ctx.now, visibility="pending", decision="queue", checked_status="moved")
    from discovery.models import Decision
    from discovery.scoring import Verdict

    store.enqueue(item, Verdict(Decision.QUEUE, 0.0, {}, {}, ["re-check: moved"]), ctx.now)
    writer.sync(ctx.now)
    cand = one(store.db, "select candidate_id from discovery_queue where item_id = ? and resolved_at is null", (party.id,))[0]
    store.db.execute("update discovery_items set listing_hidden_at = listing_hidden_at - interval '1 minute' where id = ?",
                     (party.id,))  # the console's merge is a later transaction
    store.db.execute("update events set last_seen = now(), last_checked = now() where id = ?", (lid,))  # admin_merge_candidate
    store.db.execute("update candidates set decision = 'merged', match_id = ? where id = ?", (lid, cand))
    store.db.execute("update verification_queue set state = 'decided', decision = 'merge', decided_at = now(), "
                     "decided_by = gen_random_uuid() where candidate_id = ?", (cand,))
    writer.sync(ctx.now + timedelta(minutes=15))
    assert one(store.db, "select listing_status from events where id = ?", (lid,))[0] == "live"


@pg
def test_R3_W_M3_a_status_set_in_edit_and_publish_stands(live):
    store, writer, ctx = live
    report, _ = live_run(store, writer, ctx)
    r, cand = _queued(store, report, "Jazz Thursdays")
    c = one(store.db, "select fields, source_id from candidates where id = ?", (cand,))
    f = json.loads(c["fields"])
    ev = one(store.db, """insert into events (title, category, starts_at, venue_text, label, listing_status, status, city_id)
                         values (?, ?, ?, ?, 'verified', 'live', 'sold_out', ?) returning id""",
             (f["title"], f["category"], f["starts_at"], f.get("venue_text") or "x", writer.city_uuid))[0]
    store.db.execute("insert into event_sources (event_id, source_id, url) values (?, ?, ?)", (ev, c["source_id"], f["source_url"]))
    store.db.execute("update verification_queue set state = 'decided', decision = 'edit_publish', decided_at = now(), "
                     "decided_by = gen_random_uuid() where candidate_id = ?", (cand,))
    writer.sync(ctx.now)
    item = store.item(r.id)
    item.title = item.title + " "
    store.update_item(item, ctx.now + timedelta(hours=1))
    writer.sync(ctx.now + timedelta(hours=1))
    assert one(store.db, "select status from events where id = ?", (ev,))[0] == "sold_out"


@pg
def test_R3_S_M1_a_failed_start_fetches_and_publishes_nothing(sched, monkeypatch):
    s, clock, _ = sched
    monkeypatch.setattr(s.writer, "ensure_sources", lambda now: (_ for _ in ()).throw(RuntimeError("lock timeout")))
    out = s.tick()
    assert "tick_step_failed:nairobi:start" in out["alerts"] and out["sources"] == []
    assert s.db.execute("select count(*) from discovery_runs").fetchone()[0] == 0
    assert not any(k.startswith(("company_budget", "city_breaker")) for k in out["alerts"])


@pg
def test_R3_S_M3_a_hung_tick_is_noticed_by_the_next_one(sched):
    s, clock, _ = sched
    clock.t = datetime(2026, 12, 3, 12, 0, tzinfo=NAIROBI)
    s.tick()
    clock.t += timedelta(minutes=20)
    assert s.gap_check() is False
    clock.t += timedelta(hours=2)
    assert s.gap_check() is True
