"""One test per problem found in review round 1, so they stay fixed."""

import json
from datetime import timedelta

from discovery.dedupe import dedupe
from discovery.fetch import Blocked, PoliteFetcher, Response, SourceBlocked
from discovery.freshness import run_rechecks
from discovery.models import Event, ItemKind, RawItem, SourceType
from discovery.normalise import normalise
from discovery.optout import OptOutList
from discovery.store import Store

import pytest

from helpers import FIXTURES, fixture_ctx
from test_store_freshness_takedown import full_run


def _row(report, title, kind=None):
    return [r for r in report.rows if r.title == title and (kind is None or r.kind == kind)][0]


def test_purged_source_does_not_come_back_on_the_next_run(make_store, now):
    store = make_store()
    first = full_run(now, store)
    jiko = _row(first, "Jiko Collective Kitchen", "place")
    store.purge_source("vendor:apify", now, "switch off")
    again = full_run(now + timedelta(hours=1), store)
    payload = json.loads(store.get(jiko.id)["payload"])
    assert [s["source"] for s in payload["sources"]] == ["jsonld:seeds"] and payload["rating"] is None
    assert all("vendor:apify" not in r.sources for r in again.rows)
    assert any("purged" in e for e in again.errors)


class Pages:
    def __init__(self, pages):
        self.pages = pages

    def __call__(self, url, headers, timeout):
        st, text = self.pages.get(url, (404, ""))
        return Response(url=url, status=st, text=text, content_type="text/html", final_url=url)


def _recheck(store, now, page_text):
    party_url = "https://tickets.fx.test/fx002"
    t = Pages({"https://tickets.fx.test/robots.txt": (200, ""), party_url: (200, page_text)})
    for it in store.items(["live", "pending"]):
        if isinstance(it, Event) and it.title == "Amapiano Rooftop Party":
            store.db.execute("update discovery_items set next_check_at=? where id=?", ("2000-01-01T00:00:00+00:00", it.id))
            if it.ticket_url != party_url:
                it.ticket_url = party_url
                store.update_item(it, now)
    store.db.commit()
    return run_rechecks(store, PoliteFetcher(transport=t, min_interval=0, sleep=lambda s: None), OptOutList(), now)


def test_recheck_cancellation_survives_the_next_run(make_store, now):
    store = make_store()
    first = full_run(now, store)
    party = _row(first, "Amapiano Rooftop Party")
    store.resolve(party.id, "approved", "ops-1", now)  # its Luma link is never read, so a person approves it
    res = _recheck(store, now, "<p>This event has been cancelled.</p>")
    assert any(r.item_id == party.id and r.action == "cancelled" for r in res)
    full_run(now + timedelta(hours=1), store)
    row = store.get(party.id)
    assert store.item(party.id).status.value == "cancelled"
    assert row["visibility"] == "live" and row["page_until"] is not None  # page kept, feeds hide it
    store.sweep(now + timedelta(days=8))
    assert store.get(party.id)["visibility"] == "off"


def test_recheck_moved_stays_with_a_person_after_the_next_run(make_store, now):
    store = make_store()
    first = full_run(now, store)
    party = _row(first, "Amapiano Rooftop Party")
    _recheck(store, now, "<p>Moved to a new venue</p>")
    assert store.get(party.id)["visibility"] == "pending"
    full_run(now + timedelta(hours=1), store)
    assert store.get(party.id)["visibility"] == "pending"
    assert store.has_open_queue(party.id)


def test_undo_merge_splits_and_stays_split(make_store, now):
    store = make_store()
    first = full_run(now, store)
    party = _row(first, "Amapiano Rooftop Party")
    ids = store.undo_merge(party.id, now, "ops-1")
    assert len(ids) == 3
    assert store.db.execute("select count(*) from discovery_merges where undone_at is not null").fetchone()[0] >= 1
    again = full_run(now + timedelta(hours=1), store)
    assert len([r for r in again.rows if "Amapiano" in r.title]) == 3


def test_resolution_merged_joins_two_records(make_store, now):
    store = make_store()
    first = full_run(now, store)
    a, b = [r for r in first.rows if r.title.startswith("Mtaa Social") and r.kind == "place"]
    store.resolve(a.id, "merged", "ops-1", now, same_as=b.id)
    again = full_run(now + timedelta(hours=1), store)
    mtaa = [r for r in again.rows if r.title.startswith("Mtaa Social") and r.kind == "place"]
    assert len(mtaa) == 1 and len(store.member_records(mtaa[0].id)) == 2


def test_contact_links_never_stored(now):
    c = fixture_ctx(now)
    raw = RawItem(source="submissions:form", source_type=SourceType.PROMOTER_SUBMISSION, url="submission:x", licence="t",
                  fetched_at=now, kind=ItemKind.EVENT,
                  fields={"title": "Party", "start": now + timedelta(days=1), "ticket_url": "https://wa.me/254712345678?text=tickets"})
    ev = normalise(raw, c.city)
    assert ev.ticket_url is None and "contact_link_removed" in ev.flags


def test_redirects_are_checked_on_every_hop():
    o = OptOutList()
    o.add("domains", "blocked.test")
    pages = {
        "https://s.test/robots.txt": (200, ""),
        "https://s.test/go": (302, ""),
    }

    def transport(url, headers, timeout):
        st, text = pages.get(url, (404, ""))
        loc = "https://blocked.test/event" if url == "https://s.test/go" else ""
        return Response(url=url, status=st, text=text, content_type="text/html", final_url=url, location=loc)

    f = PoliteFetcher(transport=transport, optout=o, min_interval=0, sleep=lambda s: None)
    with pytest.raises(Blocked):
        f.get("https://s.test/go")
    assert not any("blocked.test" in line for line in f.log)


def test_robots_429_and_redirect_to_nowhere_mean_fetch_nothing():
    def transport(url, headers, timeout):
        if url == "https://r.test/robots.txt":
            return Response(url=url, status=429, text="", final_url=url)
        if url == "https://q.test/robots.txt":
            return Response(url=url, status=301, text="", final_url=url, location="https://q.test/robots2.txt")
        if url == "https://q.test/robots2.txt":
            return Response(url=url, status=301, text="", final_url=url, location="https://q.test/robots.txt")
        return Response(url=url, status=200, text="ok", content_type="text/html", final_url=url)

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None)
    with pytest.raises(Blocked):  # robots.txt answered 429: fetch nothing ...
        f.get("https://r.test/page")
    with pytest.raises(SourceBlocked):  # ... and treat the host as pushing back for the rest of the run
        f.get("https://r.test/other")
    with pytest.raises(Blocked):
        f.get("https://q.test/page")


def test_vendor_closure_on_a_merged_place_goes_to_a_person(make_store, now, tmp_path):
    import shutil
    root = tmp_path / "fx"
    shutil.copytree(FIXTURES, root)
    data = json.loads((root / "vendor/apify-nairobi.json").read_text())
    for rec in data:
        if rec["title"] == "Jiko Collective Kitchen":
            rec["permanentlyClosed"] = True
    (root / "vendor/apify-nairobi.json").write_text(json.dumps(data))
    from discovery.pipeline import load_state, run
    c = fixture_ctx(now)
    venues, checks = load_state(FIXTURES / "state.json")
    store = make_store()
    store.seed_source_checks(checks, now)
    report = run(c.city, "all", store=store, fetcher=c.fetcher, optout=c.optout, now=now, data_dir=root, dry_run=True, known_venues=venues)
    jiko = _row(report, "Jiko Collective Kitchen", "place")
    assert jiko.decision == "queue" and any("reports this place closed" in r for r in jiko.reasons)


def test_startless_event_matches_dated_event_by_ticket_url(now):
    a = Event(id="a", title="Show", start=now + timedelta(days=1), end=None, timezone="Africa/Nairobi", category="events",
              ticket_url="https://t.test/e/77")
    b = Event(id="b", title="Show", start=None, end=None, timezone="Africa/Nairobi", category="events",
              ticket_url="https://t.test/e/77")
    from discovery.models import SourceLink
    for e in (a, b):
        e.sources = [SourceLink(e.id, SourceType.TICKETING, "https://t.test/", "t", now)]
    assert len(dedupe([b, a], now).clusters) == 1
    assert len(dedupe([a, b], now).clusters) == 1


def test_review_excerpts_are_scrubbed(now):
    from discovery.adapters.vendor import _apify_google_maps
    rec = {"title": "X", "location": {"lat": -1.28, "lng": 36.82},
           "reviews": [{"text": "Call the owner on 0712 345 678 or a@b.co", "stars": 5, "name": "Test Reviewer"}]}
    out = _apify_google_maps(rec, True, now.tzinfo)
    assert "0712" not in out["review_excerpts"][0]["text"] and "a@b.co" not in out["review_excerpts"][0]["text"]


# ---- review round 2


def test_reinstated_event_clears_cancelled_state(make_store, now):
    store = make_store()
    first = full_run(now, store)
    party = _row(first, "Amapiano Rooftop Party")
    _recheck(store, now, "<p>This event has been cancelled.</p>")
    fresh_fetch_text = "<p>Back on! See you Saturday.</p>"
    res = _recheck(store, now + timedelta(hours=1), fresh_fetch_text)
    assert any(r.item_id == party.id and r.action == "queued" for r in res)
    row = store.get(party.id)
    assert row["checked_status"] == "scheduled" and row["page_until"] is None and row["visibility"] == "pending"
    full_run(now + timedelta(hours=2), store)
    assert store.item(party.id).status.value == "scheduled"
    store.resolve(party.id, "approved", "ops-1", now + timedelta(hours=3))
    store.sweep(now + timedelta(days=9))
    assert store.get(party.id)["visibility"] == "live"


def test_resolution_merged_keeps_one_item_and_no_shared_members(make_store, now):
    for order in (0, 1):
        store = make_store()
        first = full_run(now, store)
        a, b = sorted([r for r in first.rows if r.title.startswith("Mtaa Social") and r.kind == "place"], key=lambda r: r.id)
        dup, real = (a, b) if order == 0 else (b, a)
        store.resolve(dup.id, "merged", "ops-1", now, same_as=real.id)
        assert store.get(dup.id) is None and len(store.member_records(real.id)) == 2
        full_run(now + timedelta(hours=1), store)
        shared = store.db.execute(
            "select member_id, count(distinct item_id) c from discovery_item_sources group by member_id having count(distinct item_id) > 1").fetchall()
        assert shared == []
        assert store.get(real.id) is not None and store.get(dup.id) is None


def test_bad_field_types_do_not_stop_the_run(now, tmp_path):
    import shutil
    from discovery.pipeline import load_state, run
    root = tmp_path / "fx"
    shutil.copytree(FIXTURES, root)
    (root / "inbox/submissions/zz-types.json").write_text(json.dumps({
        "id": "sub-x", "kind": "event", "consent": True, "submitted_by": {"role": "promoter"},
        "fields": {"title": "Odd Night", "start": "2026-12-05T20:00:00+03:00", "venue_name": ["a"], "lat": "x",
                   "performers": "DJ Kim", "price_min": {"v": 1}}}))
    c = fixture_ctx(now)
    venues, checks = load_state(FIXTURES / "state.json")
    report = run(c.city, "all", store=Store(), fetcher=c.fetcher, optout=c.optout, now=now, data_dir=root, dry_run=True, known_venues=venues)
    odd = _row(report, "Odd Night")
    assert odd.venue == ""
    src = c.city.source("submissions:form")
    from discovery.adapters import SubmissionsAdapter
    item = SubmissionsAdapter(src, c).from_payload(json.loads((root / "inbox/submissions/zz-types.json").read_text()))
    assert item.fields["performers"] == ["DJ Kim"] and "lat" not in item.fields and "venue_name" not in item.fields


def test_robots_redirect_to_file_or_optout_is_not_followed():
    o = OptOutList()
    o.add("domains", "nope.test")

    def transport(url, headers, timeout):
        if url == "https://f.test/robots.txt":
            return Response(url=url, status=301, text="", final_url=url, location="file:///etc/hostname")
        if url == "https://g.test/robots.txt":
            return Response(url=url, status=301, text="", final_url=url, location="https://nope.test/robots.txt")
        assert url.startswith("https://") and "nope.test" not in url, url
        return Response(url=url, status=200, text="ok", content_type="text/html", final_url=url)

    f = PoliteFetcher(transport=transport, optout=o, min_interval=0, sleep=lambda s: None)
    for u in ("https://f.test/page", "https://g.test/page"):
        with pytest.raises(Blocked):
            f.get(u)
    from discovery.fetch import _OPENER
    assert not any(type(h).__name__ in ("FileHandler", "FTPHandler", "DataHandler") for h in _OPENER.handlers)


def test_hold_timer_does_not_restart_and_dropped_stays_dropped(make_store, now):
    store = make_store()
    first = full_run(now, store)
    held = [r for r in first.rows if r.decision == "reject" and "held" in " ".join(r.reasons)][0]
    h1 = store.get(held.id)["hold_until"]
    full_run(now + timedelta(days=1), store)
    assert store.get(held.id)["hold_until"] == h1
    store.sweep(now + timedelta(days=8))
    assert store.get(held.id)["visibility"] == "off"
    full_run(now + timedelta(days=8, hours=1), store)
    assert store.get(held.id)["visibility"] == "off"


# ---- review round 3 (minor)


def test_cannot_merge_into_itself_and_off_items_leave_the_queue(make_store, now):
    store = make_store()
    first = full_run(now, store)
    q = store.queue()[0]["item_id"]
    with pytest.raises(ValueError):
        store.resolve(q, "merged", "ops-1", now, same_as=q)
    assert store.get(q) is not None
    # an item that ends up off no longer sits in the queue
    from discovery.scoring import Verdict
    from discovery.models import Decision
    cl = dedupe([store.item(q)], now).clusters[0]
    store.save(cl, Verdict(Decision.REJECT, 0.1, {}, {}, ["test"]), now, None)
    assert not store.has_open_queue(q)
