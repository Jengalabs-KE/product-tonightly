"""Wikipedia pageviews job without a database or network. All places, events and counts are made up."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta

import pytest

from tonightly_ingest import wikiviews as wv
from tonightly_ingest.areas import AREAS
from tonightly_ingest.wikiviews_client import (
    CapReached,
    Client,
    GaveUp,
    ItemError,
    Refused,
    Response,
    RobotsDisallowed,
    contact_ok,
    geosearch_url,
    pageviews_url,
    user_agent,
)
from tonightly_ingest.wikiviews_link import (
    LINK_MAX_M,
    Article,
    Item,
    Link,
    article_kind,
    article_url,
    link,
    parse_article_url,
    parse_geosearch,
    reconcile,
    tiles,
    url_optout_ids,
)
from tonightly_ingest.wikiviews_views import BACKFILL_DAYS, OVERLAP_DAYS, Window, shape, window

NAIROBI = AREAS["nairobi"]
CONTACT = "https://example.org/plansy-bot"
ENV = {"INGEST_CONTACT": CONTACT}

# Made-up robots.txt files shaped like the real ones (WIKIVIEWS.md quotes the real lines).
WIKI_ROBOTS = b"User-agent: *\nAllow: /w/api.php?action=mobileview&\nDisallow: /w/\nDisallow: /api/\n"
OPEN_ROBOTS = b"User-agent: *\nDisallow:\n"
JSON = {"content-type": "application/json; charset=utf-8"}


def _ok(data) -> Response:
    return Response(200, JSON, json.dumps(data).encode())


class FakeTransport:
    """Answers by URL prefix; records every call."""

    def __init__(self, routes: dict[str, list[Response] | Response]) -> None:
        self.routes = routes
        self.calls: list[tuple[str, dict]] = []

    def __call__(self, url: str, headers: dict) -> Response:
        self.calls.append((url, headers))
        for prefix in sorted(self.routes, key=len, reverse=True):
            if url.startswith(prefix):
                r = self.routes[prefix]
                if isinstance(r, list):
                    return r.pop(0) if len(r) > 1 else r[0]
                return r
        raise AssertionError(f"unexpected request {url}")


def no_network(url: str, headers: dict) -> Response:
    raise AssertionError(f"no request may be made, got {url}")


def client(transport, **kw) -> Client:
    kw.setdefault("sleep", lambda s: None)
    return Client(transport=transport, contact=CONTACT, **kw)


# --- the contact and the User-Agent ---------------------------------------------------------------

def test_contact_rules():
    assert contact_ok("https://example.org/bot")
    assert contact_ok("ops@example.org")
    assert contact_ok("User:ExampleOps")
    for bad in (None, "", "   ", "example", "http://example.org", "a@b", "x (y)", "a;b@example.org"):
        assert not contact_ok(bad)


def test_user_agent_names_the_job_and_contact():
    ua = user_agent(CONTACT)
    assert ua.startswith("PlansyWikiViewsBot/0.1 (https://example.org/plansy-bot) Python-urllib/")
    assert "bot" in ua.lower()


def test_client_without_contact_cannot_be_built():
    with pytest.raises(ValueError):
        Client(transport=no_network, contact="")


# --- request building --------------------------------------------------------------------------------

def test_pageviews_url_asks_for_people_only_and_daily():
    url = pageviews_url("en", "Made Up Grill (restaurant)", "20261101", "20261130")
    assert url == ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/"
                   "Made_Up_Grill_%28restaurant%29/daily/20261101/20261130")
    assert "/user/" in url and "all-agents" not in url and "spider" not in url and "automated" not in url


def test_pageviews_url_rejects_other_languages_and_bad_dates():
    with pytest.raises(ValueError):
        pageviews_url("fr", "X", "20261101", "20261130")
    with pytest.raises(ValueError):
        pageviews_url("en", "X", "2026-11-01", "20261130")


def test_geosearch_url_shape():
    url = geosearch_url("sw", -1.28, 36.82, 50_000, 900)
    assert url.startswith("https://sw.wikipedia.org/w/api.php?action=query")
    assert "gsradius=10000" in url and "gslimit=500" in url and "gsprop=type" in url and "maxlag=5" in url


# --- the client: robots.txt, refusals, back-off, cap ----------------------------------------------------

def test_robots_disallow_stops_before_the_api_is_called():
    t = FakeTransport({"https://en.wikipedia.org/robots.txt": Response(200, {}, WIKI_ROBOTS)})
    c = client(t)
    with pytest.raises(RobotsDisallowed):
        c.get_json(geosearch_url("en", -1.28, 36.82, 5000))
    assert [u for u, _ in t.calls] == ["https://en.wikipedia.org/robots.txt"]


def test_robots_404_allows_and_is_read_once():
    t = FakeTransport({
        "https://wikimedia.org/robots.txt": Response(404, {"content-type": "text/html"}, b"not found"),
        "https://wikimedia.org/api/": _ok({"items": []}),
    })
    c = client(t)
    c.get_json(pageviews_url("en", "A", "20261101", "20261102"))
    c.get_json(pageviews_url("en", "B", "20261101", "20261102"))
    assert sum(u.endswith("/robots.txt") for u, _ in t.calls) == 1
    assert all(h["User-Agent"].startswith("PlansyWikiViewsBot/") for _, h in t.calls)


@pytest.mark.parametrize("status", [401, 403, 429, 500])
def test_robots_refused_or_broken_means_disallow(status):
    t = FakeTransport({"https://wikimedia.org/robots.txt": Response(status, {}, b"")})
    with pytest.raises(RobotsDisallowed):
        client(t).get_json(pageviews_url("en", "A", "20261101", "20261102"))
    assert len(t.calls) == 1


def _pv_transport(answers) -> FakeTransport:
    return FakeTransport({"https://wikimedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                          "https://wikimedia.org/api/": answers})


@pytest.mark.parametrize("status", [401, 403])
def test_401_and_403_stop_the_run(status):
    t = _pv_transport(Response(status, JSON, b"{}"))
    with pytest.raises(Refused):
        client(t).get_json(pageviews_url("en", "A", "20261101", "20261102"))
    assert len(t.calls) == 2  # robots.txt and one try: no retry


def test_block_page_stops_the_run():
    t = _pv_transport(Response(200, {"content-type": "text/html"}, b"<!DOCTYPE html><html>Please verify</html>"))
    with pytest.raises(Refused):
        client(t).get_json(pageviews_url("en", "A", "20261101", "20261102"))


def test_404_is_no_data_not_an_error():
    t = _pv_transport(Response(404, {"content-type": "application/problem+json"}, b'{"type":"not_found"}'))
    assert client(t).get_json(pageviews_url("en", "A", "20261101", "20261102")) is None


def test_429_backs_off_with_retry_after_then_succeeds():
    slept: list[float] = []
    t = _pv_transport([Response(429, {"retry-after": "7"}, b""), Response(503, {}, b""), _ok({"items": []})])
    c = Client(transport=t, contact=CONTACT, sleep=slept.append, pause_s=1.0)
    assert c.get_json(pageviews_url("en", "A", "20261101", "20261102")) == {"items": []}
    # pause, Retry-After 7, pause, back-off 10 (5 doubled), pause
    assert slept == [1.0, 7.0, 1.0, 10.0, 1.0]


def test_429_forever_gives_up():
    t = _pv_transport(Response(429, {}, b""))
    c = client(t, max_retries=2)
    with pytest.raises(GaveUp):
        c.get_json(pageviews_url("en", "A", "20261101", "20261102"))
    assert c.requests_made == 4  # robots.txt + 3 tries


def test_request_cap_holds():
    t = _pv_transport(_ok({"items": []}))
    c = client(t, max_requests=3)
    c.get_json(pageviews_url("en", "A", "20261101", "20261102"))
    c.get_json(pageviews_url("en", "B", "20261101", "20261102"))
    with pytest.raises(CapReached):
        c.get_json(pageviews_url("en", "C", "20261101", "20261102"))
    assert len(t.calls) == 3


def test_fixed_pause_between_requests():
    slept: list[float] = []
    t = _pv_transport(_ok({"items": []}))
    c = Client(transport=t, contact=CONTACT, sleep=slept.append, pause_s=1.5)
    c.get_json(pageviews_url("en", "A", "20261101", "20261102"))
    c.get_json(pageviews_url("en", "B", "20261101", "20261102"))
    assert slept == [1.5, 1.5]  # none before the first request


def test_400_is_an_item_error():
    t = _pv_transport(Response(400, JSON, b"{}"))
    with pytest.raises(ItemError):
        client(t).get_json(pageviews_url("en", "A", "20261101", "20261102"))


# --- linking ------------------------------------------------------------------------------------------

LAT, LNG = -1.2700, 36.8100
NEAR = 0.0005  # about 55 m
FAR = 0.004  # about 445 m


def place(id_, name, lat=LAT, lng=LNG, category="food", blocked=False) -> Item:
    return Item("place", id_, name, lat, lng, category, None, blocked)


def art(title, lat=LAT + NEAR, lng=LNG, page_id=1, lang="en", coord_type="landmark") -> Article:
    return Article(lang, title, lat, lng, page_id, coord_type)


def test_links_a_named_and_geotagged_article():
    r = link([place("p1", "Kifaru Grill")], [art("Kifaru Grill (restaurant)")], NAIROBI)
    assert [(lk.item_id, lk.title, lk.how) for lk in r.links] == [("p1", "Kifaru Grill (restaurant)", "geo+name")]
    assert r.coverage()["items_checked"] == 1 and r.coverage()["items_linked"] == 1


def test_far_article_is_not_linked():
    r = link([place("p1", "Kifaru Grill")], [art("Kifaru Grill", lat=LAT + FAR)], NAIROBI)
    assert not r.links and r.skipped["far"] == 1
    assert LINK_MAX_M < 445


def test_differently_named_article_is_not_linked():
    r = link([place("p1", "Kifaru Grill")], [art("Mbuni Gardens")], NAIROBI)
    assert not r.links and not r.skipped


def test_doubtful_name_is_skipped_and_counted():
    r = link([place("p1", "Mbuni Lounge")], [art("Mbuni Gardens Lounge")], NAIROBI)  # name score 0.8
    assert not r.links and r.skipped["doubtful_name"] == 1


@pytest.mark.parametrize("title,ctype,reason", [
    ("Kifaru Grill (musician)", "landmark", "person"),
    ("Kifaru Grill (born 1980)", None, "person"),
    ("Kifaru Grill (restaurant chain)", "landmark", "chain"),
    ("Kifaru Grill", "adm3rd", "area_or_feature"),
    ("Kifaru Grill", "city", "area_or_feature"),
    ("Kifaru Grill Road", "landmark", "road"),
    ("Kifaru Grill Estate", "landmark", "area"),
    ("Kifaru Grill, Nairobi", None, "area"),
    ("Kifaru Grill (disambiguation)", None, "disambiguation"),
])
def test_people_areas_roads_and_chains_are_never_linked(title, ctype, reason):
    a = art(title, coord_type=ctype)
    assert article_kind(a) == reason
    r = link([place("p1", "Kifaru Grill")], [a], NAIROBI)
    assert not r.links


def test_a_chain_name_is_never_linked():
    items = [place("p1", "Kifaru Grill"), place("p2", "Kifaru Grill", lat=LAT + 0.02)]
    r = link(items, [art("Kifaru Grill")], NAIROBI)
    assert not r.links and r.skipped["chain"] == 1


def test_removed_held_or_opted_out_items_are_never_considered():
    items = [place("p1", "Kifaru Grill", blocked=True)]
    r = link(items, [art("Kifaru Grill")], NAIROBI)
    assert not r.links and r.coverage()["items_checked"] == 0 and r.coverage()["items_excluded"] == 1


def test_not_going_out_or_outside_the_box_is_not_considered():
    items = [place("p1", "Kifaru Grill", category="business"), place("p2", "Kifaru Grill", lat=-3.9, lng=39.6)]
    r = link(items, [art("Kifaru Grill")], NAIROBI)
    assert not r.links and r.coverage()["items_excluded"] == 2


def test_tiles_only_around_eligible_items_so_blocked_ones_are_never_looked_up():
    blocked = place("p1", "Kifaru Grill", blocked=True)
    ok = place("p2", "Mbuni Lounge", lat=-1.40, lng=37.05)
    from tonightly_ingest.wikiviews_link import eligible

    keep, _ = eligible([blocked, ok], NAIROBI)
    centres = tiles(((it.lat, it.lng) for it in keep), NAIROBI)
    assert len(centres) == 1
    lat, lng = centres[0]
    assert abs(lat - ok.lat) < 0.03 and abs(lng - ok.lng) < 0.03


def test_two_articles_for_one_item_are_skipped():
    r = link([place("p1", "Kifaru Grill")], [art("Kifaru Grill", page_id=1), art("Kifaru Grill (bar)", page_id=2)],
             NAIROBI)
    assert not r.links and r.skipped["two_articles"] == 1


def test_one_article_claimed_by_two_items_is_skipped():
    items = [place("p1", "Kifaru Grill"), place("p2", "Kifaru Grill Bar", lng=LNG + 0.0004)]
    r = link(items, [art("Kifaru Grill")], NAIROBI)
    assert not r.links and r.skipped["article_shared"] == 2


def test_events_need_an_exact_event_or_series_name():
    ev = Item("event", "e1", "Mwangaza Music Festival 2026", LAT, LNG, "events", "Mwangaza Music Festival")
    ok = link([ev], [art("Mwangaza Music Festival", coord_type="event")], NAIROBI)
    assert [(lk.item_id, lk.how) for lk in ok.links] == [("e1", "geo+exact_name")]
    near_name = link([ev], [art("Mwangaza Festival", coord_type="event")], NAIROBI)
    assert not near_name.links


def test_one_link_per_language():
    r = link([place("p1", "Kifaru Grill")],
             [art("Kifaru Grill", page_id=1, lang="en"), art("Kifaru Grill", page_id=9, lang="sw")], NAIROBI)
    assert sorted(lk.lang for lk in r.links) == ["en", "sw"]


def test_parse_geosearch_keeps_main_namespace_only():
    data = {"query": {"geosearch": [
        {"pageid": 5, "ns": 0, "title": "Kifaru Grill", "lat": -1.27, "lon": 36.81, "type": "landmark"},
        {"pageid": 6, "ns": 2, "title": "User:Someone", "lat": -1.27, "lon": 36.81},
        {"pageid": "x", "ns": 0, "title": "Broken", "lat": -1.27, "lon": 36.81},
    ]}}
    assert parse_geosearch("en", data) == [Article("en", "Kifaru Grill", -1.27, 36.81, 5, "landmark")]


def _lk(item="p1", title="Kifaru Grill", page=1, lang="en") -> Link:
    return Link("place", item, lang, title, page, "geo+name", 10.0, 1.0)


def test_reconcile_drops_renamed_and_deleted_articles():
    old = [_lk(page=1, title="Kifaru Grill"), _lk(item="p2", page=2, title="Mbuni Lounge")]
    fresh = [_lk(page=1, title="Kifaru Grill (restaurant)")]  # renamed; page 2 gone
    rec = reconcile(old, fresh, ["en"])
    assert rec.drop == [("place", "p2", 2)]  # page 2 is gone
    assert [lk.title for lk in rec.rename] == ["Kifaru Grill (restaurant)"] and rec.add == []  # same page: renamed


def test_reconcile_keeps_links_of_a_language_not_searched_in_full():
    old = [_lk(lang="sw")]
    rec = reconcile(old, [], ["en"])
    assert rec.drop == [] and rec.keep == old


def test_reconcile_rerun_adds_nothing_twice():
    old = [_lk()]
    rec = reconcile(old, [_lk()], ["en"])
    assert rec.add == [] and rec.drop == [] and rec.keep == old


def test_article_url_round_trip():
    assert parse_article_url("https://en.wikipedia.org/wiki/Kifaru_Grill_(restaurant)") == (
        "en", "Kifaru Grill (restaurant)")
    assert parse_article_url("https://sw.m.wikipedia.org/wiki/Kifaru") == ("sw", "Kifaru")
    with pytest.raises(ValueError):
        parse_article_url("https://example.org/wiki/Kifaru")


# --- views: windows and rows --------------------------------------------------------------------------

def test_first_window_backfills_thirty_days_then_only_new_days():
    last = date(2026, 12, 7)
    w = window(None, last)
    assert (w.end - w.start).days == BACKFILL_DAYS - 1
    # Later runs re-ask the trailing overlap (OVERLAP_DAYS, counted back from checked_through, inclusive).
    assert window(date(2026, 12, 5), last) == Window(date(2026, 12, 5) - timedelta(days=OVERLAP_DAYS - 1), last)
    assert window(last, last) == Window(last - timedelta(days=OVERLAP_DAYS - 1), last)  # never "up to date"
    assert window(date(2026, 1, 1), last).start == w.start  # never more than the backfill
    assert window(last + timedelta(days=1), last).start == last - timedelta(days=OVERLAP_DAYS - 2)


def test_overlap_is_three_to_seven_days():
    assert 3 <= OVERLAP_DAYS <= 7


def _item(day, views, agent="user", article="Kifaru_Grill"):
    return {"project": "en.wikipedia", "article": article, "granularity": "daily", "timestamp": f"{day}00",
            "access": "all-access", "agent": agent, "views": views}


def test_rows_carry_source_article_url_and_time_and_skip_bots():
    w = Window(date(2026, 12, 1), date(2026, 12, 3))
    url = pageviews_url("en", "Kifaru Grill", w.start_s, w.end_s)
    t = datetime(2026, 12, 8, 1, 0, tzinfo=UTC)
    data = {"items": [_item("20261201", 12), _item("20261202", 900, agent="spider"),
                      _item("20261202", 7, agent="automated"), _item("20261203", 4), _item("20261203", 5),
                      _item("20261130", 3), _item("20261202", 1, article="Other")]}
    rows, dropped = shape(data, link_id="L1", lang="en", title="Kifaru Grill", w=w, api_url=url,
                          source_id="S1", fetched_at=t)
    assert [(r.day.day, r.views) for r in rows] == [(1, 12), (3, 5)]  # one row per day; the last count wins
    assert dropped == 4
    assert all(r.link_id == "L1" and r.source_id == "S1" and r.api_url == url and r.fetched_at == t for r in rows)


def test_404_gives_no_rows():
    w = Window(date(2026, 12, 1), date(2026, 12, 3))
    assert shape(None, link_id="L", lang="en", title="X", w=w, api_url="u", source_id="s",
                 fetched_at=datetime.now(UTC)) == ([], 0)


# --- the job: switch, contact, writes -----------------------------------------------------------------

class FakeStore:
    def __init__(self, paused=True, opted_out=False, exists=True, domain_out=False):
        self.src = wv.SourceState("S1", paused, opted_out) if exists else None
        self.domain_out = domain_out
        self.writes: list[str] = []
        self.stored: list[wv.StoredLink] = []
        self.views: dict[tuple[str, date], int] = {}
        self.items_list: list[Item] = []
        self.url_optouts: list[str] = []  # public.source_optouts, scope url (stored lower-cased)
        self.gone: set[tuple[str, str]] = set()  # (kind, item_id) of items ended, closed or removed

    def ensure_source(self):
        if self.src is None:
            self.src = wv.SourceState("S1", True, False)
            self.writes.append("source_created_paused")
        return self.src

    def get_source(self):
        return self.src

    def domain_opted_out(self):
        return self.domain_out

    def items(self, bbox):
        return list(self.items_list)

    def links(self):
        return list(self.stored)

    def ineligible_items(self):
        return set(self.gone)

    def apply_links(self, add, drop, src, fetched_at):
        assert not (src.paused or src.opted_out)
        self.writes.append("links")
        for kind, item_id, page_id in drop:  # inactive, never deleted: the views stay
            self.stored = [wv.StoredLink(s.id, s.link, s.checked_through, s.blocked,
                                         s.active and not (s.link.kind, s.link.item_id, s.link.page_id)
                                         == (kind, item_id, page_id)) for s in self.stored]
        for lk in add:
            same = [s for s in self.stored if (s.link.kind, s.link.item_id, s.link.lang, s.link.page_id)
                    == (lk.kind, lk.item_id, lk.lang, lk.page_id)]
            if same:  # found again: active again
                self.stored = [wv.StoredLink(s.id, lk, s.checked_through, s.blocked, True) if s in same else s
                               for s in self.stored]
            else:
                self.stored.append(wv.StoredLink(f"L{len(self.stored) + 1}", lk, None))
        return {"links_added": len(add), "links_dropped": len(drop)}

    def refresh_blocked(self):
        self.writes.append("refresh_blocked")
        ids = set(url_optout_ids(((s.id, s.link.lang, s.link.title) for s in self.stored), self.url_optouts))
        self.stored = [wv.StoredLink(s.id, s.link, s.checked_through, s.blocked or s.id in ids, s.active)
                       for s in self.stored]
        return len(ids)

    def links_due(self, src, limit):
        due = [s for s in self.stored if not s.blocked and s.active]
        return due[:limit] if limit else due

    def write_views(self, link_id, rows, through, fetched_at):
        self.writes.append("views")
        for r in rows:
            self.views[(link_id, r.day)] = r.views
        # as PgStore: checked_through only moves forward, and not at all when nothing was returned
        self.stored = [wv.StoredLink(s.id, s.link, max(filter(None, [s.checked_through, through]), default=None)
                                     if s.id == link_id else s.checked_through, s.blocked, s.active)
                       for s in self.stored]
        return len(rows)

    def takedown(self, kind, item_id, lang, title, request_id):
        self.writes.append(f"takedown:{kind}")
        return {}

    def start_run(self, command, area, dry_run):
        self.writes.append(f"run:{command}")
        return 1

    def finish_run(self, run_id, state, counts, note=None):
        self.last_state, self.last_counts, self.last_note = state, counts, note

    def status(self):
        return {}


def failing_factory(contact):
    return Client(transport=no_network, contact=contact, sleep=lambda s: None)


@pytest.mark.parametrize("cmd", ["link", "run"])
def test_no_contact_means_no_request_and_no_write(cmd, capsys):
    store = FakeStore(paused=False)
    code = wv.main([cmd, "--area", "nairobi"], store=store, env={}, make_client=failing_factory)
    assert code == 0 and store.writes == []
    assert "D11" in capsys.readouterr().out


@pytest.mark.parametrize("cmd", ["link", "run"])
@pytest.mark.parametrize("paused,opted_out", [(True, False), (False, True)])
def test_paused_or_opted_out_means_no_request_and_no_write(cmd, paused, opted_out, capsys):
    store = FakeStore(paused=paused, opted_out=opted_out)
    store.stored = [wv.StoredLink("L1", _lk(), None)]
    code = wv.main([cmd, "--area", "nairobi"], store=store, env=ENV, make_client=failing_factory)
    assert code == 0 and store.writes == []
    assert "Nothing was fetched or written" in capsys.readouterr().out


def test_first_use_creates_the_source_paused_and_stops():
    store = FakeStore(exists=False)
    out = wv.cmd_run(store, "nairobi", ENV, make_client=failing_factory)
    assert out.code == 0 and store.writes == ["source_created_paused"] and store.src.paused


def test_domain_opt_out_means_no_request():
    store = FakeStore(paused=False, domain_out=True)
    out = wv.cmd_link(store, "nairobi", ENV, make_client=failing_factory)
    assert out.code == 0 and store.writes == []


def test_dry_run_makes_no_request_and_no_write():
    store = FakeStore(paused=True)
    store.stored = [wv.StoredLink("L1", _lk(), None)]
    out = wv.cmd_run(store, "nairobi", {}, dry_run=True, make_client=failing_factory,
                     now=datetime(2026, 12, 8, tzinfo=UTC))
    assert store.writes == [] and "per-article/en.wikipedia.org/all-access/user/Kifaru_Grill/daily/" in out.message


def test_link_stops_on_robots_and_writes_no_link_it_did_not_see():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    store.stored = [wv.StoredLink("L1", _lk(lang="en"), None)]
    t = FakeTransport({"https://en.wikipedia.org/robots.txt": Response(200, {}, WIKI_ROBOTS)})
    out = wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    assert out.code == 3 and store.last_state == "stopped" and "robots.txt" in store.last_note
    assert [u for u, _ in t.calls] == ["https://en.wikipedia.org/robots.txt"]
    assert store.last_counts["links_dropped"] == 0  # nothing searched in full, so nothing dropped


def test_link_adds_links_when_allowed():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill"), place("p2", "Gone Place", blocked=True, lng=LNG + 0.01)]
    geo = {"query": {"geosearch": [{"pageid": 5, "ns": 0, "title": "Kifaru Grill", "lat": LAT, "lon": LNG,
                                    "type": "landmark"}]}}
    t = FakeTransport({"https://en.wikipedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                       "https://sw.wikipedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                       "https://en.wikipedia.org/w/api.php": _ok(geo),
                       "https://sw.wikipedia.org/w/api.php": _ok({"query": {"geosearch": []}})})
    out = wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    assert out.code == 0 and store.last_state == "finished"
    assert [(s.link.item_id, s.link.title) for s in store.stored] == [("p1", "Kifaru Grill")]
    assert store.last_counts["items_checked"] == 1 and store.last_counts["items_linked"] == 1
    assert "1 items checked, 1 linked" in out.message


def test_run_fetches_views_and_a_rerun_adds_nothing_twice():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), None)]
    now = datetime(2026, 12, 8, 2, 0, tzinfo=UTC)
    data = {"items": [_item("20261205", 10), _item("20261206", 11), _item("20261207", 12, agent="spider")]}
    t = _pv_transport(_ok(data))
    out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t), now=now)
    assert out.code == 0 and store.last_counts["rows"] == 2
    assert store.views == {("L1", date(2026, 12, 5)): 10, ("L1", date(2026, 12, 6)): 11}
    assert store.stored[0].checked_through == date(2026, 12, 6)  # the newest day returned, not the window end
    first_calls = len(t.calls)
    out2 = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t), now=now)
    # Every run re-asks the trailing overlap; the same answer replaces the same two rows, adds none.
    assert out2.code == 0 and store.last_counts["fetched"] == 1 and len(t.calls) > first_calls
    assert len(store.views) == 2


def test_run_stops_on_403_and_keeps_what_it_wrote():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), None), wv.StoredLink("L2", _lk(item="p2", page=2, title="B"), None)]
    t = _pv_transport([_ok({"items": [_item("20261205", 3)]}), Response(403, JSON, b"{}")])
    out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t), now=datetime(2026, 12, 8, tzinfo=UTC))
    assert out.code == 3 and store.last_state == "stopped"
    assert store.views == {("L1", date(2026, 12, 5)): 3}


def test_run_limit_and_cap_end_quietly():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink(f"L{i}", _lk(item=f"p{i}", page=i, title=f"T{i}"), None) for i in range(1, 6)]
    t = _pv_transport(_ok({"items": []}))
    out = wv.cmd_run(store, "nairobi", ENV, limit=2, make_client=lambda c: client(t),
                     now=datetime(2026, 12, 8, tzinfo=UTC))
    assert out.code == 0 and store.last_counts["links_due"] == 2
    out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t, max_requests=3),
                     now=datetime(2026, 12, 8, tzinfo=UTC))
    assert out.code == 0 and "cap" in (store.last_note or "")


def test_takedown_needs_exactly_one_target():
    store = FakeStore()
    with pytest.raises(SystemExit):
        wv.cmd_takedown(store)
    out = wv.cmd_takedown(store, article="https://en.wikipedia.org/wiki/Kifaru_Grill", request="r1")
    assert out.code == 0 and store.writes == ["takedown:article"]
    wv.cmd_takedown(store, place="00000000-0000-0000-0000-000000000001")
    assert store.writes[-1] == "takedown:place"


# --- fix1 blocker: a day the API has not loaded yet is not "checked" ---------------------------------------

def _pv_calls(t):
    return [c[0] for c in t.calls if "/metrics/pageviews/" in c[0]]


def _run(store, answers, now):
    t = _pv_transport(answers)
    out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t), now=now)
    return out, t


def test_a_day_not_loaded_yet_is_asked_for_again_on_the_next_run():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), None)]
    # 00:30 UTC on 8 Dec: yesterday (7 Dec) is not loaded, the API returns up to 6 Dec.
    early = {"items": [_item("20261205", 10), _item("20261206", 11)]}
    _run(store, _ok(early), datetime(2026, 12, 8, 0, 30, tzinfo=UTC))
    assert store.stored[0].checked_through == date(2026, 12, 6)  # not 7 Dec, the window end
    # A later run the same day: 7 Dec is loaded now and is picked up; the old days are replaced, not added.
    later = {"items": [_item("20261205", 10), _item("20261206", 12), _item("20261207", 13)]}
    out, t = _run(store, _ok(later), datetime(2026, 12, 8, 12, 30, tzinfo=UTC))
    assert out.code == 0
    assert store.views == {("L1", date(2026, 12, 5)): 10, ("L1", date(2026, 12, 6)): 12,
                           ("L1", date(2026, 12, 7)): 13}
    assert store.stored[0].checked_through == date(2026, 12, 7)
    asked = _pv_calls(t)[0]
    assert "/20261202/20261207" in asked  # checked_through (6 Dec) minus the overlap, up to the newest day


def test_late_arrival_is_asked_for_by_a_run_the_next_day():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), date(2026, 12, 5))]
    _, t = _run(store, _ok({"items": [_item("20261206", 4), _item("20261207", 5)]}),
                datetime(2026, 12, 9, 0, 30, tzinfo=UTC))
    assert store.views[("L1", date(2026, 12, 6))] == 4 and store.stored[0].checked_through == date(2026, 12, 7)


def test_a_404_or_empty_answer_leaves_checked_through_where_it_was():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), date(2026, 12, 4))]
    now = datetime(2026, 12, 8, 0, 30, tzinfo=UTC)
    out, _ = _run(store, Response(404, JSON, b"{}"), now)
    assert out.code == 0 and store.stored[0].checked_through == date(2026, 12, 4)
    assert store.last_counts["no_data"] == 1 and store.views == {}
    _run(store, _ok({"items": []}), now)
    assert store.stored[0].checked_through == date(2026, 12, 4)
    # and the next run still asks for the days after it
    _, t = _run(store, _ok({"items": [_item("20261207", 9)]}), now)
    assert store.stored[0].checked_through == date(2026, 12, 7)
    assert any("/20261130/20261207" in c for c in _pv_calls(t))


def test_a_link_whose_article_never_returns_data_does_not_grow_the_window():
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(), None), wv.StoredLink("L2", _lk(item="p2", page=2, title="B"), None)]
    t = FakeTransport({"https://wikimedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                       "https://wikimedia.org/api/": [Response(404, JSON, b"{}"),
                                                        _ok({"items": [_item("20261207", 2, article="B")]})]
                       + [Response(404, JSON, b"{}")] * 20})
    for day in range(8, 14):
        out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t),
                         now=datetime(2026, 12, day, 0, 30, tzinfo=UTC))
        assert out.code == 0
    assert store.stored[0].checked_through is None  # never moved, never broke the run
    for c in _pv_calls(t):
        start, end = c.rstrip("/").split("/")[-2:]
        assert (datetime.strptime(end[:8], "%Y%m%d") - datetime.strptime(start[:8], "%Y%m%d")).days < BACKFILL_DAYS


# --- fix1 major 2: a cut-off geosearch never drops links or their views --------------------------------------

def _geo_answer(n, first_id=1000):
    return {"query": {"geosearch": [{"pageid": first_id + i, "ns": 0, "title": f"Far Thing {i}",
                                     "lat": LAT + 0.02, "lon": LNG, "type": "landmark"} for i in range(n)]}}


def _link_transport(en, sw):
    return FakeTransport({"https://en.wikipedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                          "https://sw.wikipedia.org/robots.txt": Response(200, {}, OPEN_ROBOTS),
                          "https://en.wikipedia.org/w/api.php": _ok(en),
                          "https://sw.wikipedia.org/w/api.php": _ok(sw)})


def test_a_full_tile_means_the_language_is_not_searched_in_full_and_nothing_is_dropped():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    en_old = wv.StoredLink("L1", _lk(item="p1", page=5, title="Kifaru Grill", lang="en"), date(2026, 12, 6))
    sw_old = wv.StoredLink("L2", _lk(item="p1", page=6, title="Kifaru", lang="sw"), date(2026, 12, 6))
    store.stored = [en_old, sw_old]
    store.views[("L1", date(2026, 12, 6))] = 40
    t = _link_transport(_geo_answer(500), {"query": {"geosearch": []}})  # en full at every size; sw answered in full
    out = wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    assert out.code == 0
    assert store.last_counts["full_tiles"] == 1 and store.last_counts["languages_cut_off"] == ["en"]
    assert store.last_counts["languages_searched"] == ["en", "sw"]  # en is protected only near its full circles
    by_id = {s.id: s for s in store.stored}
    assert by_id["L1"].active  # the cut-off answer does not list it, but it is kept
    assert not by_id["L2"].active  # sw was searched in full and no longer lists it
    assert store.views == {("L1", date(2026, 12, 6)): 40}  # no views deleted


def test_a_normal_drop_marks_inactive_keeps_views_and_a_later_search_makes_it_active_again():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    store.stored = [wv.StoredLink("L1", _lk(item="p1", page=5, title="Kifaru Grill"), date(2026, 12, 6))]
    store.views[("L1", date(2026, 12, 6))] = 40
    empty = {"query": {"geosearch": []}}
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(_link_transport(empty, empty)))
    assert [s.active for s in store.stored] == [False]
    assert store.views == {("L1", date(2026, 12, 6)): 40}  # kept
    assert store.links_due(wv.SourceState("S1", False, False), None) == []  # inactive: not fetched
    # a later good search finds the article again
    geo = {"query": {"geosearch": [{"pageid": 5, "ns": 0, "title": "Kifaru Grill", "lat": LAT, "lon": LNG,
                                    "type": "landmark"}]}}
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(_link_transport(geo, empty)))
    assert [(s.id, s.active) for s in store.stored] == [("L1", True)]
    assert store.views == {("L1", date(2026, 12, 6)): 40}


def test_reconcile_still_reports_drops_for_searched_languages_only():
    old = [_lk(lang="en"), _lk(item="p2", page=2, lang="sw")]
    rec = reconcile(old, [], ["en"])
    assert rec.drop == [("place", "p1", 1)] and [lk.lang for lk in rec.keep] == ["sw"]


# --- fix1 major 3: a URL opt-out added after linking stops the fetch ------------------------------------------

def test_url_optout_matches_plain_and_encoded_titles_and_hosts():
    links = [("A", "en", "Kifaru Grill"), ("B", "en", "Café Mbuni"), ("C", "sw", "Café Mbuni"),
             ("D", "en", "O'Neil's Bar (Nairobi)")]
    # source_optouts keeps lower(btrim(pattern)): lower-case, plain or percent-encoded
    assert url_optout_ids(links, ["https://en.wikipedia.org/wiki/kifaru_grill"]) == ["A"]
    assert url_optout_ids(links, ["https://en.wikipedia.org/wiki/café_mbuni"]) == ["B"]  # canonical form
    assert url_optout_ids(links, ["https://en.wikipedia.org/wiki/caf%c3%a9_mbuni"]) == ["B"]  # encoded form
    assert url_optout_ids(links, [article_url("en", "Café Mbuni").lower()]) == ["B"]  # what article_url() writes
    assert url_optout_ids(links, ["https://sw.m.wikipedia.org/wiki/caf%c3%a9_mbuni"]) == ["C"]  # mobile host
    assert url_optout_ids(links, [article_url("en", "O'Neil's Bar (Nairobi)").lower()]) == ["D"]
    assert url_optout_ids(links, ["https://example.org/wiki/kifaru_grill", "not a url", ""]) == []


@pytest.mark.parametrize("title,pattern", [
    ("Kifaru Grill", "https://en.wikipedia.org/wiki/kifaru_grill"),
    ("Café Mbuni", "https://en.wikipedia.org/wiki/caf%c3%a9_mbuni"),
    ("Café Mbuni", "https://en.wikipedia.org/wiki/café_mbuni"),
])
def test_run_does_not_fetch_a_link_whose_url_was_opted_out_after_linking(title, pattern):
    store = FakeStore(paused=False)
    store.stored = [wv.StoredLink("L1", _lk(title=title), None),
                    wv.StoredLink("L2", _lk(item="p2", page=2, title="Other Place"), None)]
    store.url_optouts = [pattern]  # added later, e.g. private.admin_add_optout(url, 'url', ...)
    t = _pv_transport(_ok({"items": [_item("20261207", 3, article="Other_Place")]}))
    out = wv.cmd_run(store, "nairobi", ENV, make_client=lambda c: client(t), now=datetime(2026, 12, 8, tzinfo=UTC))
    assert out.code == 0 and store.last_counts["links_due"] == 1
    asked = _pv_calls(t)
    assert len(asked) == 1 and "Other_Place" in asked[0]  # the opted-out article was never requested


def test_takedown_and_purge_still_delete_links_and_views():
    # The only delete paths are the takedown and the purge; neither is changed to "inactive".
    import inspect

    src = inspect.getsource(wv.PgStore.takedown)
    assert "delete from ranking.wikipedia_article_links" in src
    assert "active = false" not in src
    # and `link` (drop, rename, reactivate) never deletes a link or its views
    assert "delete from" not in inspect.getsource(wv.PgStore.apply_links)


# --- fix2: a full tile is split; ended items are dropped; renames always apply -------------------------------

M_PER_DEG = 111_320


class WorldTransport:
    """A made-up Wikipedia: geosearch answers with the articles (lat, lng, page_id, title) inside the circle
    asked for, nearest first, at most 500. Robots.txt is open. Records every call."""

    def __init__(self, world, sw=()):
        self.world, self.sw = list(world), list(sw)
        self.calls: list[tuple[str, dict]] = []

    def geo_calls(self, lang="en"):
        return [u for u, _ in self.calls if u.startswith(f"https://{lang}.wikipedia.org/w/api.php")]

    def __call__(self, url, headers):
        import re
        from urllib.parse import unquote

        self.calls.append((url, headers))
        if url.endswith("/robots.txt"):
            return Response(200, {}, OPEN_ROBOTS)
        m = re.search(r"gscoord=([-\d.]+)\|([-\d.]+)&gsradius=(\d+)&gslimit=(\d+)", unquote(url))
        lat, lng, radius, limit = float(m[1]), float(m[2]), int(m[3]), int(m[4])
        world = self.world if url.startswith("https://en.") else self.sw
        from tonightly_ingest.wikiviews_link import distance_m

        hits = sorted((distance_m(lat, lng, a, b), pid, t, a, b) for a, b, pid, t in world
                      if distance_m(lat, lng, a, b) <= radius)[:limit]
        return _ok({"query": {"geosearch": [{"pageid": pid, "ns": 0, "title": t, "lat": a, "lon": b,
                                             "type": "landmark"} for _, pid, t, a, b in hits]}})


def _line(n, north_m, span_m, first_id=1000):
    """n made-up articles on a north-south line, `span_m` long, centred `north_m` north of the test place."""
    return [(LAT + (north_m - span_m / 2 + span_m * i / n) / M_PER_DEG, LNG, first_id + i, f"Far Thing {i}")
            for i in range(n)]


def _stored_link(store, item="p1", page=5, title="Kifaru Grill", lang="en", views=40):
    store.stored.append(wv.StoredLink(f"L{len(store.stored) + 1}", _lk(item=item, page=page, title=title, lang=lang),
                                      date(2026, 12, 6)))
    store.views[(store.stored[-1].id, date(2026, 12, 6))] = views


def test_split_circle_gives_four_smaller_circles_that_cover_the_parent():
    from tonightly_ingest.wikiviews_link import distance_m as dm
    from tonightly_ingest.wikiviews_link import split_circle

    parent = (LAT, LNG, 5000.0)
    kids = split_circle(parent)
    assert len(kids) == 4 and all(k[2] < parent[2] for k in kids)
    import math

    for deg in range(0, 360, 5):  # points on and inside the parent's edge are in some child
        for frac in (0.5, 1.0):
            lat = LAT + frac * 5000 * math.cos(math.radians(deg)) / M_PER_DEG
            lng = LNG + frac * 5000 * math.sin(math.radians(deg)) / (M_PER_DEG * math.cos(math.radians(LAT)))
            assert any(dm(lat, lng, k[0], k[1]) <= k[2] for k in kids), (deg, frac)


def test_a_full_tile_is_split_and_a_link_that_no_longer_passes_is_dropped():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    _stored_link(store)  # its article is not in the made-up world any more
    t = WorldTransport(_line(520, 500, 4400))  # 520 articles in the tile: full at 5 km, under the cap once split
    out = wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    c = store.last_counts
    assert out.code == 0 and c["full_tiles"] == 1 and c["split_requests"] > 0
    assert c["circles_still_full"] == 0 and c["languages_cut_off"] == [] and c["languages_searched"] == ["en", "sw"]
    assert [s.active for s in store.stored] == [False] and c["links_dropped"] == 1  # dropped, as in a full search
    assert store.views == {("L1", date(2026, 12, 6)): 40}  # views kept


def test_a_tile_still_full_at_the_limit_protects_only_the_items_near_it():
    store = FakeStore(paused=False)
    north = 3500  # a pile of 600 articles at one point: no circle can ever get under the cap
    store.items_list = [place("p1", "Kifaru Grill"),
                        place("p2", "Mbuni Lounge", lat=LAT + north / M_PER_DEG, lng=LNG)]
    _stored_link(store, "p1", 5, "Kifaru Grill")  # item far from the pile
    _stored_link(store, "p2", 6, "Mbuni Lounge")  # item at the pile
    pile = [(LAT + north / M_PER_DEG, LNG, 2000 + i, f"Pile {i}") for i in range(600)]
    t = WorldTransport(pile)
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    c = store.last_counts
    assert c["circles_still_full"] >= 1 and c["languages_cut_off"] == ["en"]
    by_id = {s.id: s.active for s in store.stored}
    assert by_id == {"L1": False, "L2": True}  # p1's link is dropped, p2's is kept: it may be in the cut-off part


def test_splitting_stops_at_the_limit_when_every_answer_is_full():
    from tonightly_ingest.wikiviews_link import SPLIT_MAX_DEPTH, SPLIT_MAX_REQUESTS

    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    t = _link_transport(_geo_answer(500), {"query": {"geosearch": []}})  # every English answer is full
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    en = [u for u, _ in t.calls if u.startswith("https://en.wikipedia.org/w/api.php")]
    sw = [u for u, _ in t.calls if u.startswith("https://sw.wikipedia.org/w/api.php")]
    assert len(en) == 1 + SPLIT_MAX_REQUESTS  # one tile, then only the budgeted splits
    assert store.last_counts["split_requests"] == SPLIT_MAX_REQUESTS
    assert SPLIT_MAX_DEPTH == 4 and store.last_counts["circles_still_full"] > 0
    assert len(sw) == 1  # sw answers under the cap: asked once, never split


def test_the_depth_limit_alone_also_stops_splitting():
    from tonightly_ingest.wikiviews import SplitBudget, search_circle
    from tonightly_ingest.wikiviews_link import SPLIT_MAX_DEPTH

    t = WorldTransport([(LAT, LNG, 3000 + i, f"Crowd {i}") for i in range(600)])  # one pile: always full
    budget = SplitBudget(10_000)  # plenty of requests: only the depth can stop it
    full, first_full = search_circle(client(t), "en", (LAT, LNG, 5000.0), {}, budget)
    assert first_full and len(full) == 4  # at the pile's own point all four children of the last level are full
    assert len(t.geo_calls()) <= sum(4 ** d for d in range(SPLIT_MAX_DEPTH + 1))


def test_an_ended_or_closed_item_is_dropped_even_when_the_search_is_cut_short():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    _stored_link(store, "p1", 5, "Kifaru Grill")  # the place is still open
    _stored_link(store, "e9", 7, "Old Festival")  # its event ended: ITEMS_SQL no longer lists it
    store.stored[-1] = wv.StoredLink("L2", Link("event", "e9", "en", "Old Festival", 7, "geo+exact_name", 10.0, 1.0),
                                     date(2026, 12, 6))
    store.gone = {("event", "e9")}
    t = FakeTransport({"https://en.wikipedia.org/robots.txt": Response(200, {}, WIKI_ROBOTS)})  # the run stops at once
    out = wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    assert out.code == 3 and store.last_state == "stopped" and store.last_counts["languages_searched"] == []
    assert {s.id: s.active for s in store.stored} == {"L1": True, "L2": False}  # only the ended event is dropped
    assert store.views[("L2", date(2026, 12, 6))] == 40  # views kept


def test_an_item_only_outside_the_area_searched_is_left_alone():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    _stored_link(store, "p1", 5, "Kifaru Grill")
    _stored_link(store, "pfar", 8, "Mombasa Grill")  # a live place the Nairobi box does not list
    t = WorldTransport([(LAT, LNG, 5, "Kifaru Grill")])
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    assert {s.id: s.active for s in store.stored} == {"L1": True, "L2": True}  # not searched, not ineligible
    # a gone item is dropped wherever it is
    store.gone = {("place", "pfar")}
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(WorldTransport([(LAT, LNG, 5, "Kifaru Grill")])))
    assert {s.id: s.active for s in store.stored} == {"L1": True, "L2": False}


def test_a_renamed_article_takes_its_new_title_from_a_cut_off_answer_and_keeps_its_views():
    store = FakeStore(paused=False)
    store.items_list = [place("p1", "Kifaru Grill")]
    _stored_link(store, "p1", 5, "Kifaru Grill")
    pile = [(LAT + 3500 / M_PER_DEG, LNG, 4000 + i, f"P{i}") for i in range(600)]  # always full
    t = WorldTransport(pile + [(LAT + NEAR, LNG, 5, "Kifaru Grill (restaurant)")])
    wv.cmd_link(store, "nairobi", ENV, make_client=lambda c: client(t))
    c = store.last_counts
    assert c["circles_still_full"] >= 1 and c["links_renamed"] == 1
    assert [(s.link.title, s.active) for s in store.stored] == [("Kifaru Grill (restaurant)", True)]
    assert store.views == {("L1", date(2026, 12, 6)): 40}  # the views stay with the renamed row


def test_reconcile_rules_in_order():
    old = [_lk(item="p1", page=1), _lk(item="p2", page=2), _lk(item="p3", page=3, title="Old Name")]
    fresh = [_lk(item="p3", page=3, title="New Name")]
    # p1 gone: dropped whatever the search found; p3 renamed with no language searched in full
    rec = reconcile(old, fresh, [], ineligible={("place", "p1")})
    assert rec.drop == [("place", "p1", 1)]
    assert [lk.title for lk in rec.rename] == ["New Name"] and rec.add == []
    assert [lk.item_id for lk in rec.keep] == ["p2"]  # language not searched: p2 stays
    # a gone item with a fresh link is not re-added
    rec = reconcile([_lk(item="p1", page=1)], [_lk(item="p1", page=1, title="Other")], ["en"],
                    ineligible={("place", "p1")})
    assert rec.drop == [("place", "p1", 1)] and rec.add == [] and rec.rename == []
