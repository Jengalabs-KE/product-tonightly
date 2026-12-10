"""Eventbrite through its official API (DECISIONS #46): listed IDs only, off by default.

No real Eventbrite call is made anywhere: the transport answers from made-up recorded replies in
tests/fixtures/eventbrite, and the token is a fake value set only inside each test."""

from __future__ import annotations

import json
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.eventbrite import EXPAND, TOKEN_ENV, EventbriteAdapter, recheck_event
from discovery.config import load_city
from discovery.dedupe import dedupe
from discovery.fetch import Blocked, FetchError, PoliteFetcher, Response
from discovery.freshness import run_rechecks
from discovery.models import Decision, Event, EventStatus, SourceLink, SourceType, to_jsonable
from discovery.normalise import normalise
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.scoring import Verdict

from conftest import NAIROBI

FIX = Path(__file__).parent / "fixtures" / "eventbrite"
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
TOKEN = "FAKE-EB-TOKEN-do-not-leak-0987654321"
SID = "eventbrite:nairobi"
API = "https://www.eventbriteapi.com/v3"
ORG = {"kind": "organization", "id": "500000000001", "approved_by": "Fixture Ops", "approved_on": "2026-12-08"}
EVT = {"kind": "event", "id": "900000000001", "approved_by": "Fixture Ops", "approved_on": "2026-12-08"}
PLANTED = ("PLANTED", "example.com", "0712 345 678", "+254 722", "jane.fixture", "img.evbuc.com", TOKEN)


def body(name: str) -> str:
    return (FIX / name).read_text()


@pytest.fixture(autouse=True)
def quiet(monkeypatch):
    """No real sleeping; a fake clock that moves only when the adapter sleeps."""
    clock = {"t": 1000.0, "slept": []}

    def sleep(s):
        clock["slept"].append(s)
        clock["t"] += s

    monkeypatch.setattr(EventbriteAdapter, "sleep", staticmethod(sleep))
    monkeypatch.setattr(EventbriteAdapter, "clock", staticmethod(lambda: clock["t"]))
    monkeypatch.delenv(TOKEN_ENV, raising=False)
    return clock


@dataclass
class Api:
    """A fake Eventbrite API behind a real PoliteFetcher (so fetch.py's API-host rules run too)."""

    answers: list[tuple[str, int, str, dict]] = field(default_factory=list)  # (match, status, body, headers)
    calls: list[tuple[str, dict]] = field(default_factory=list)
    raise_on: dict[str, Exception] = field(default_factory=dict)

    def on(self, match: str, status: int = 200, text: str = "{}", headers: dict | None = None) -> "Api":
        self.answers.append((match, status, text, headers or {}))
        return self

    def transport(self, url, headers, timeout):
        self.calls.append((url, dict(headers)))
        for m, exc in self.raise_on.items():
            if m in url:
                raise exc
        for m, status, text, hdrs in self.answers:
            if m in url:
                return Response(url=url, status=status, text=text, content_type="application/json", final_url=url,
                                headers={k.lower(): v for k, v in hdrs.items()})
        return Response(url=url, status=404, text="{}", final_url=url)

    def fetcher(self) -> PoliteFetcher:
        return PoliteFetcher(transport=self.transport, min_interval=0, sleep=lambda s: None)


class NoCalls:
    """A fetcher that fails the test if anything is asked."""

    def get(self, url, headers=None):
        raise AssertionError(f"no request may be made, but {url} was asked")

    post = get


def city_with(enabled=True, connections=(ORG,), **opts):
    city = load_city("nairobi")
    src = city.source(SID)
    assert src is not None and src.enabled is False and src.options["connections"] == []  # shipped off and empty
    src = replace(src, enabled=enabled, options={**src.options, "connections": list(connections), **opts})
    city.sources = [src]
    return city, src


def adapter(src, city, fetcher, optout=None):
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout or OptOutList(), now=NOW, data_dir=FIX)
    return REGISTRY[src.adapter](src, ctx)


def org_api() -> Api:
    return Api().on("continuation=FAKECONT2", text=body("org_page2.json")).on(
        "/organizations/500000000001/events/", text=body("org_page1.json"))


# ---------------------------------------------------------------- no request when it must not run


def test_config_ships_off_with_an_empty_list():
    city = load_city("nairobi")
    src = city.source(SID)
    assert src.adapter == "eventbrite" and not src.enabled and src.options["connections"] == []
    assert src not in city.select("all")


def test_off_makes_no_request(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    city, src = city_with(enabled=False)
    a = adapter(src, city, NoCalls())
    res = a.collect()
    assert res.items == [] and any("switched off" in e for e in res.errors)


def test_no_token_makes_no_request():
    city, src = city_with()
    res = adapter(src, city, NoCalls()).collect()
    assert res.items == [] and any(f"{TOKEN_ENV} is not set" in e for e in res.errors)


def test_empty_list_makes_no_request(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    city, src = city_with(connections=())
    res = adapter(src, city, NoCalls()).collect()
    assert res.items == [] and any("no organisation, venue or event IDs" in e for e in res.errors)


def test_a_connection_without_who_and_when_is_skipped(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    city, src = city_with(connections=({"kind": "organization", "id": "1"}, {"kind": "page", "id": "x",
                                                                           "approved_by": "a", "approved_on": "2026-12-08"}))
    res = adapter(src, city, NoCalls()).collect()
    assert res.items == [] and any("approved_by" in e for e in res.errors)


def test_paused_source_makes_no_request_and_no_write(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    city, _ = city_with()
    report = run(city, "all", store=store, fetcher=NoCalls(), optout=OptOutList(), now=NOW, data_dir=FIX,
                 dry_run=False, stopped={SID})
    assert any("paused or opted out" in e for e in report.errors)
    assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == 0


def test_opted_out_or_purged_source_makes_no_request_and_no_write(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    city, _ = city_with()
    store.ensure_sources(city, NOW)
    store.purge_source(SID, NOW, "kill switch drill")
    report = run(city, "all", store=store, fetcher=NoCalls(), optout=OptOutList(), now=NOW, data_dir=FIX,
                 dry_run=False)
    assert any("purged by the kill switch" in e for e in report.errors)
    assert store.db.execute("select count(*) from discovery_items").fetchone()[0] == 0


# ---------------------------------------------------------------- a recorded reply becomes Nairobi events


def test_recorded_reply_becomes_nairobi_events_with_provenance(monkeypatch, quiet):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = org_api()
    city, src = city_with()
    a = adapter(src, city, api.fetcher())
    res = a.collect()
    ids = sorted(r.external_id for r in res.items)
    assert ids == ["900000000001", "900000000004"]  # online-only and Mombasa dropped
    assert any("online only" in n for n in a.notes) and any("outside the city" in n for n in a.notes)
    assert a.complete == {"organization:500000000001": True}
    # The calls: API host only, token in the header and never in the URL, only the expansions we need.
    assert len(api.calls) == 2
    for url, headers in api.calls:
        parts = urlsplit(url)
        assert parts.scheme == "https" and parts.hostname == "www.eventbriteapi.com"
        assert headers["Authorization"] == f"Bearer {TOKEN}" and TOKEN not in url
        q = parse_qs(parts.query)
        assert q["expand"] == [EXPAND] and q["status"] == ["live,started,canceled"]
        assert not any(w in url for w in ("description", "logo", "attendees", "orders"))
    assert quiet["slept"] == [5.0]  # at least 5 s between the two calls
    by_id = {r.external_id: r for r in res.items}
    jazz = by_id["900000000001"]
    assert jazz.source == SID and jazz.licence == "eventbrite-api-facts" and jazz.fetched_at == NOW
    assert jazz.url == "https://www.eventbrite.com/e/fixture-jazz-night-westlands-tickets-900000000001"
    f = jazz.fields
    assert f["source_tag"] == "eventbrite" and f["event_id"] == "900000000001" and f["credit"] == "Eventbrite"
    assert f["price_min"] == 1500.0 and f["price_max"] == 3000.0 and f["currency"] == "KES"
    assert f["venue_name"] == "Fixture Lounge" and f["city"] == "Nairobi" and f["lat"] == -1.265
    # The clean record keeps every provenance field.
    ev = normalise(jazz, city)
    assert isinstance(ev, Event) and ev.start == datetime(2026, 12, 12, 19, 0, tzinfo=NAIROBI)
    assert ev.ticket_url == jazz.url and ev.category in ("music", "nightlife") and ev.organiser == "Fixture Sounds Collective"
    link = ev.sources[0]
    assert (link.source, link.url, link.licence, link.fetched_at, link.external_id) == (
        SID, jazz.url, "eventbrite-api-facts", NOW, "900000000001")
    for k, v in {"source_tag": "eventbrite", "event_id": "900000000001", "credit": "Eventbrite",
                 "licence": "eventbrite-api-facts", "fetched_at": NOW.isoformat(), "source_url": jazz.url}.items():
        assert ev.evidence[k] == v
    comedy = normalise(by_id["900000000004"], city)
    assert comedy.status == EventStatus.CANCELLED and comedy.is_free is True
    assert comedy.organiser is None and "organiser_withheld" in comedy.flags  # a person's name is not kept


def test_single_event_connection(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = Api().on("/events/900000000001/", text=json.dumps(json.loads(body("org_page1.json"))["events"][0]))
    city, src = city_with(connections=(EVT,))
    res = adapter(src, city, api.fetcher()).collect()
    assert [r.external_id for r in res.items] == ["900000000001"] and len(api.calls) == 1


# ---------------------------------------------------------------- planted values never kept


def test_planted_people_descriptions_images_and_token_never_kept(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = org_api()
    city, src = city_with()
    a = adapter(src, city, api.fetcher())
    res = a.collect()
    events = [normalise(r, city) for r in res.items]
    store = make_store()
    report = run(city, "all", store=store, fetcher=api.fetcher(), optout=OptOutList(), now=NOW, data_dir=FIX,
                 dry_run=False)
    assert report.raw_count == 2
    stored = json.dumps([dict(r) for r in store.db.execute("select * from discovery_items").fetchall()], default=str)
    stored += json.dumps([dict(r) for r in store.db.execute("select * from discovery_item_sources").fetchall()], default=str)
    clean = json.dumps(to_jsonable(events))
    raw_kept = json.dumps([{k: v for k, v in r.fields.items() if k != "organiser"} for r in res.items], default=str)
    for blob in (stored, clean, raw_kept):
        for p in PLANTED:
            assert p not in blob, p
    assert "Jane Fixture" not in stored and "Jane Fixture" not in clean
    for line in a.notes + a.errors + a.ctx.fetcher.log + report.errors:
        assert TOKEN not in line


def test_token_is_cut_from_errors(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = Api()
    api.raise_on["/organizations/"] = FetchError(f"connection reset while sending Bearer {TOKEN}")
    city, src = city_with()
    a = adapter(src, city, api.fetcher())
    res = a.collect()
    assert res.items == [] and res.errors
    assert all(TOKEN not in e for e in res.errors + a.notes) and any("***" in e for e in res.errors)


# ---------------------------------------------------------------- 401, 403, 429 and partial replies


@pytest.mark.parametrize("status,words", [(401, "token was refused"), (403, "not allowed"), (429, "pushed back")])
def test_401_403_429_stop_the_run(monkeypatch, status, words):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = Api().on("/organizations/", status=status, text='{"error": "X"}', headers={"Retry-After": "3600"})
    city, src = city_with(connections=(ORG, EVT))
    a = adapter(src, city, api.fetcher())
    res = a.collect()
    assert res.items == [] and len(api.calls) == 1  # the second connection is never asked
    assert any("stopped" in e and words in e for e in res.errors)


def test_429_rests_the_host_by_retry_after(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    api = Api().on("/organizations/", status=429, text="{}", headers={"Retry-After": str(3 * 86400)})
    city, src = city_with()
    a = adapter(src, city, api.fetcher())
    a.collect()
    until = a.ctx.fetcher.cooldowns["eventbriteapi.com"]
    assert until - datetime.now(until.tzinfo) > timedelta(days=2)


def test_retry_after_or_rate_header_on_a_good_reply_stops_after_it(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    for hdr in ({"Retry-After": "60"}, {"X-RateLimit-Remaining": "0"}):
        api = Api().on("/organizations/", text=body("org_page1.json"), headers=hdr)
        city, src = city_with(connections=(ORG, EVT))
        a = adapter(src, city, api.fetcher())
        res = a.collect()
        assert len(api.calls) == 1 and [r.external_id for r in res.items] == ["900000000001"]
        assert a.complete["organization:500000000001"] is False


def test_call_cap_and_page_limit(monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    city, src = city_with(max_pages_per_list=1)
    api = org_api()
    a = adapter(src, city, api.fetcher())
    a.collect()
    assert len(api.calls) == 1 and a.complete["organization:500000000001"] is False
    city, src = city_with(connections=(ORG, EVT), max_calls_per_run=1)
    api = org_api()
    a = adapter(src, city, api.fetcher())
    res = a.collect()
    assert len(api.calls) == 1 and any("max_calls_per_run" in e for e in res.errors)


def test_partial_reply_does_not_mark_missing_events_gone(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    city, _ = city_with()
    run(city, "all", store=store, fetcher=org_api().fetcher(), optout=OptOutList(), now=NOW, data_dir=FIX, dry_run=False)
    before = {r["id"]: (r["visibility"], r["status"]) for r in store.db.execute("select id, visibility, status from discovery_items")}
    assert len(before) == 2
    partial = Api().on("continuation=FAKECONT2", status=500, text="{}").on(
        "/organizations/500000000001/events/", text=body("org_page1.json"))
    report = run(city, "all", store=store, fetcher=partial.fetcher(), optout=OptOutList(), now=NOW + timedelta(hours=1),
                 data_dir=FIX, dry_run=False)
    assert any("nothing from it is marked gone" in e for e in report.errors)
    after = {r["id"]: (r["visibility"], r["status"]) for r in store.db.execute("select id, visibility, status from discovery_items")}
    assert after == before


# ---------------------------------------------------------------- the fetcher: API host with a token only


def test_fetcher_allows_only_the_api_host_with_a_token():
    api = Api().on("/v3/events/1/", text="{}")
    f = api.fetcher()
    r = f.get(f"{API}/events/1/", headers={"Authorization": f"Bearer {TOKEN}"})
    assert r.status == 200
    assert [u for u, _ in api.calls] == [f"{API}/events/1/"]  # no robots.txt for a token call, never cached
    assert TOKEN not in " ".join(f.log)
    with pytest.raises(Blocked):  # no token: the API host is not crawled as a web page
        f.get(f"{API}/events/1/")
    for url in ("https://www.eventbrite.com/e/1", "https://www.eventbrite.co.ke/e/1", "https://api.eventbrite.com/v3/events/1/"):
        with pytest.raises(Blocked, match="eventbrite is never read"):
            f.get(url, headers={"Authorization": f"Bearer {TOKEN}"})
    with pytest.raises(Blocked):  # http, or another host, never counts as the API
        f.get("http://www.eventbriteapi.com/v3/events/1/", headers={"Authorization": f"Bearer {TOKEN}"})
    assert len(api.calls) == 1


def test_api_redirect_is_never_followed():
    api = Api().on("/v3/events/2/", status=302, headers={"Location": "https://www.eventbrite.com/e/2"})
    with pytest.raises(FetchError, match="never redirected"):
        api.fetcher().get(f"{API}/events/2/", headers={"Authorization": f"Bearer {TOKEN}"})
    assert len(api.calls) == 1


# ---------------------------------------------------------------- re-checks through the API


def _stored_event(store, start=None, eid="900000000001"):
    link = SourceLink(SID, SourceType.TICKETING, f"https://www.eventbrite.com/e/fixture-tickets-{eid}", "eventbrite-api-facts",
                      NOW - timedelta(days=1), external_id=eid)
    store.seed_source_checks({SID: 0}, NOW)
    ev = Event(id=f"evt_eb_{eid}", title="Fixture Jazz Night Westlands", start=start or datetime(2026, 12, 12, 19, tzinfo=NAIROBI),
               end=None, timezone="Africa/Nairobi", category="music", venue_name="Fixture Lounge",
               ticket_url=link.url, sources=[link], first_seen=NOW, last_checked=NOW - timedelta(days=1))
    store.save(dedupe([ev], NOW).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, NOW - timedelta(minutes=1))
    return ev


def test_recheck_uses_the_api_and_notices_a_cancelled_event(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    ev = _stored_event(store)
    api = Api().on("/v3/events/900000000001/", text=body("event_cancelled.json"))
    results = run_rechecks(store, api.fetcher(), OptOutList(), NOW)
    assert [(r.item_id, r.action) for r in results] == [(ev.id, "cancelled")]
    assert [urlsplit(u).hostname for u, _ in api.calls] == ["www.eventbriteapi.com"]  # never the event page
    assert store.item(ev.id).status == EventStatus.CANCELLED and store.get(ev.id)["page_until"] is not None


def test_recheck_notices_a_moved_time_and_a_sold_out(make_store, monkeypatch):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    moved = json.loads(body("event_cancelled.json"))
    moved.update(status="live", start={"utc": "2026-12-13T16:00:00Z"})
    sold = json.loads(body("event_cancelled.json"))
    sold.update(status="live", ticket_availability={"is_sold_out": True})
    for reply, want in ((moved, EventStatus.MOVED), (sold, EventStatus.SOLD_OUT)):
        api = Api().on("/v3/events/", text=json.dumps(reply))
        item = Event(id="e", title="t", start=datetime(2026, 12, 12, 19, tzinfo=NAIROBI), end=None, timezone="Africa/Nairobi",
                     category="music", venue_name="Fixture Lounge",
                     sources=[SourceLink(SID, SourceType.TICKETING, "https://www.eventbrite.com/e/x", "l", NOW, "900000000001")])
        assert recheck_event(item, api.fetcher()).detected == want


def test_recheck_without_a_token_or_when_purged_asks_nothing(make_store, monkeypatch):
    store = make_store()
    ev = _stored_event(store)
    results = run_rechecks(store, NoCalls(), OptOutList(), NOW)
    assert results[0].action.startswith("skipped: no Eventbrite token")
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store.purge_source(SID, NOW, "drill")
    store.db.execute("update discovery_items set visibility='live', next_check_at=? where id=?",
                     ((NOW - timedelta(minutes=1)).isoformat(), ev.id))
    for r in run_rechecks(store, NoCalls(), OptOutList(), NOW + timedelta(days=2)):
        assert r.action.startswith("skipped")


# ---------------------------------------------------------------- takedown and purge


def _first_run(store, optout):
    city, _ = city_with()
    run(city, "all", store=store, fetcher=org_api().fetcher(), optout=optout, now=NOW, data_dir=FIX, dry_run=False)
    return city


def _visible(store):
    return {r["title"] for r in store.db.execute("select title, visibility from discovery_items") if r["visibility"] != "taken_down"}


@pytest.mark.parametrize("target", [
    {"url": "https://www.eventbrite.com/e/fixture-jazz-night-westlands-tickets-900000000001"},
    {"organiser": "Fixture Sounds Collective"},
    {"venue": "Fixture Lounge"},
])
def test_takedown_hides_and_a_later_run_does_not_revive(make_store, monkeypatch, tmp_path, target):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    optout = OptOutList()
    optout.path = tmp_path / "optout.json"
    city = _first_run(store, optout)
    assert "Fixture Jazz Night Westlands" in _visible(store)
    res = store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser", **target)
    assert res.items_hidden == 1 and "Fixture Jazz Night Westlands" not in _visible(store)
    report = run(city, "all", store=store, fetcher=org_api().fetcher(), optout=optout, now=NOW + timedelta(hours=1),
                 data_dir=FIX, dry_run=False)
    assert "Fixture Jazz Night Westlands" not in _visible(store)
    assert all(r.title != "Fixture Jazz Night Westlands" for r in report.rows)


def test_purge_source_hides_everything_and_stops_later_runs(make_store, monkeypatch, tmp_path):
    monkeypatch.setenv(TOKEN_ENV, TOKEN)
    store = make_store()
    optout = OptOutList()
    city = _first_run(store, optout)
    res = store.purge_source(SID, NOW, "Eventbrite switched off")
    assert res.items_hidden == 2 and _visible(store) == set()
    api = org_api()
    report = run(city, "all", store=store, fetcher=api.fetcher(), optout=optout, now=NOW + timedelta(hours=1),
                 data_dir=FIX, dry_run=False)
    assert api.calls == [] and _visible(store) == set() and report.raw_count == 0
