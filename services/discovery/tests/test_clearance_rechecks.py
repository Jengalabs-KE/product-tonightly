"""The re-check jobs obey the clearance list (plan/19 item 2.5, review round 1, major 2): an item only
venue-page sources vouch for is re-read only when its page is cleared, redirect hops included. Offline."""

from __future__ import annotations

from datetime import timedelta, timezone

from discovery.clearance import Clearance, VenueGate, load_clearance, parse_clearance
from discovery.dedupe import dedupe
from discovery.fetch import PoliteFetcher
from discovery.freshness import run_rechecks
from discovery.models import Decision, Event, Place, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.scoring import Verdict
from discovery.toprecheck import run_top_recheck, select_top

from conftest import NOW
from test_b26lite import _many_places
from test_clearance import CLEAR, Web

CLEAR_NO = CLEAR.replace('cleared = "yes"', 'cleared = "no"').replace('reason = "test site"', 'reason = "founder said stop"')
PAGE = "<html><main><h1>Kahawa show</h1><p>See you there.</p></main></html>"


def _fetcher(web):
    return PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)


def _gate(text):
    return VenueGate({"jsonld:seeds": parse_clearance(text)})


def _event(store, now, key, url, sources, ticket_url=None):
    store.seed_source_checks({s.source: 0 for s in sources}, now)
    ev = Event(id=f"evt_{key}", title=f"Show {key}", start=now + timedelta(days=2), end=None, timezone="Africa/Nairobi",
               category="events", ticket_url=ticket_url, sources=sources, first_seen=now,
               last_checked=now - timedelta(days=1))
    cl = dedupe([ev], now).clusters[0]
    store.save(cl, Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, now - timedelta(minutes=1))


def _venue_link(url, now):
    return SourceLink("jsonld:seeds", SourceType.STRUCTURED_MARKUP, url, "t", now - timedelta(days=1))


def _other_link(url, now):
    return SourceLink("luma:nairobi", SourceType.TICKETING, url, "t", now - timedelta(days=1))


def test_an_uncleared_site_is_not_re_read_for_its_stored_events_and_ticket_links(make_store, now):
    store = make_store()
    _event(store, now, "page", "x", [_venue_link("https://kahawa.example/events/a", now)])
    _event(store, now, "ticket", "x", [_venue_link("https://kahawa.example/events/b", now)],
           ticket_url="https://tickets.example/b")
    pages = {"https://kahawa.example/events/a": (200, PAGE), "https://tickets.example/b": (200, PAGE)}

    web = Web(pages)  # the site is cleared: the page is read, the ticket link on another host is not
    res = {r.item_id: r.action for r in run_rechecks(store, _fetcher(web), OptOutList(), now, gate=_gate(CLEAR))}
    assert res["evt_page"] == "unchanged"
    assert res["evt_ticket"].startswith("skipped: not cleared")
    assert not any("tickets.example" in u for u in web.asked)

    store.db.execute("update discovery_items set next_check_at = ?", ("2000-01-01T00:00:00+00:00",))
    store.db.commit()
    web = Web(pages)  # now the site is set to "no": no request at all
    results = run_rechecks(store, _fetcher(web), OptOutList(), now, gate=_gate(CLEAR_NO))
    assert web.asked == []
    assert results and all(r.action.startswith("skipped: not cleared") for r in results)
    assert any("founder said stop" in r.action for r in results)
    # it does not stay due on every tick: looked at again tomorrow
    assert store.get("evt_page")["next_check_at"] > now.isoformat()


def test_a_missing_or_broken_list_means_no_venue_page_is_re_read(make_store, now, tmp_path):
    store = make_store()
    _event(store, now, "page", "x", [_venue_link("https://kahawa.example/events/a", now)])
    web = Web({"https://kahawa.example/events/a": (200, PAGE)})
    for gate in (VenueGate({"jsonld:seeds": load_clearance(tmp_path / "nope.toml")}),
                 VenueGate({"jsonld:seeds": parse_clearance("this is [not toml")}),
                 VenueGate({})):  # a venue-page source with no list at all
        run_rechecks(store, _fetcher(web), OptOutList(), now, gate=gate)
    assert web.asked == []


def test_an_item_another_source_vouches_for_is_still_re_checked(make_store, now):
    store = make_store()
    _event(store, now, "both", "x", [_venue_link("https://kahawa.example/events/a", now),
                                     _other_link("https://t.test/x", now)], ticket_url="https://t.test/x")
    web = Web({"https://t.test/x": (200, PAGE)})
    res = run_rechecks(store, _fetcher(web), OptOutList(), now, gate=_gate(CLEAR_NO))
    assert [r.action for r in res] == ["unchanged"]
    assert any(u == "https://t.test/x" for u in web.asked)


def test_a_redirect_out_of_the_cleared_pages_is_not_followed_by_the_re_check(make_store, now):
    store = make_store()
    _event(store, now, "moved", "x", [_venue_link("https://kahawa.example/events/a", now)])
    web = Web({"https://kahawa.example/events/a": (301, "", "https://elsewhere.example/a"),
               "https://elsewhere.example/a": (200, PAGE)})
    res = run_rechecks(store, _fetcher(web), OptOutList(), now, gate=_gate(CLEAR))
    assert [r.action for r in res][0].startswith("skipped: not cleared")
    assert not any("elsewhere.example" in u for u in web.asked)


REDIRECTING = "https://kahawa.example/events/a"


def _redirecting_web():
    return Web({REDIRECTING: (301, "", "https://elsewhere.example/a"), "https://elsewhere.example/a": (200, PAGE)})


def _asked_at(store, web, gate, begin, length):
    """Run the job every 15 minutes; the times the redirecting page was asked."""
    times, at = [], begin
    while at < begin + length:
        before = web.asked.count(REDIRECTING)
        run_rechecks(store, _fetcher(web), OptOutList(), at, gate=gate)
        times += [at] * (web.asked.count(REDIRECTING) - before)
        at += timedelta(minutes=15)
    return times


def test_a_redirect_off_the_cleared_list_is_asked_at_most_hourly_over_a_weekend(make_store, now):
    store = make_store()  # NOW is a Thursday 09:00; the event is on Saturday evening
    _event(store, now, "sat", "x", [_venue_link(REDIRECTING, now)])
    web = _redirecting_web()
    times = _asked_at(store, web, _gate(CLEAR), now, timedelta(days=2))
    assert times
    assert [b - a for a, b in zip(times, times[1:]) if b - a < timedelta(hours=1)] == []


def test_three_events_on_a_redirecting_page_bring_one_request_in_an_hour(make_store, now):
    store = make_store()
    for i, key in enumerate("abc"):
        _event(store, now, key, "x", [_venue_link(REDIRECTING, now)])
        store.db.execute("update discovery_items set next_check_at = ? where id = ?",
                         ((now + i * timedelta(minutes=15)).astimezone(timezone.utc).isoformat(), f"evt_{key}"))
    store.db.commit()
    web = _redirecting_web()
    assert len(_asked_at(store, web, _gate(CLEAR), now, timedelta(hours=1))) == 1


def _top_places(store, now):
    ranking = _many_places(store, 2)
    places = select_top(store, ranking)
    for p, link in zip(places, (_venue_link("https://p0.example/", now), _other_link("https://p1.example/", now))):
        p.sources = [link]
        store.update_item(p, now)
    return select_top(store, ranking)


def test_the_top_300_job_skips_an_uncleared_venue_site_and_names_it(make_store):
    store = make_store()
    places = _top_places(store, NOW)
    web = Web({"https://p0.example/": (200, PAGE), "https://p1.example/": (200, PAGE)})
    gate = VenueGate({"jsonld:seeds": parse_clearance(CLEAR)})  # p0.example is not on the list
    rep = run_top_recheck(store, _fetcher(web), PageStates(store), OptOutList(), NOW, places, gate=gate)
    by = {r.item_id: r for r in rep.results}
    assert by["plc_top0000"].action.startswith("skipped: not cleared")
    assert by["plc_top0001"].action in ("checked", "unchanged")  # another kind of source vouches for it
    assert not any("p0.example" in u for u in web.asked)
    assert any("p1.example" in u for u in web.asked)
    assert store.get("plc_top0000")["next_check_at"] is not None


def test_the_top_300_job_does_not_follow_a_redirect_out_of_the_cleared_pages(make_store):
    store = make_store()
    places = _top_places(store, NOW)
    cleared_p0 = CLEAR.replace("kahawa.example", "p0.example")
    web = Web({"https://p0.example/": (301, "", "https://elsewhere.example/"),
               "https://elsewhere.example/": (200, PAGE)})
    gate = VenueGate({"jsonld:seeds": parse_clearance(cleared_p0.replace('["/menu", "/events/", "/hours"]', '["/"]'))})
    rep = run_top_recheck(store, _fetcher(web), PageStates(store), OptOutList(), NOW, places[:1], gate=gate)
    assert rep.results[0].action.startswith("skipped: not cleared")
    assert not any("elsewhere.example" in u for u in web.asked)
