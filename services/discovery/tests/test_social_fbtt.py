"""Venue-connected Facebook Page and TikTok adapters (plan/10 section 4).

No real Meta or TikTok call is made: a fake fetcher serves saved, made-up replies from
tests/fixtures/social/fbtt/. The adapters are built directly (they are registered by another part).
"""

from __future__ import annotations

import json
import logging
from datetime import datetime
from pathlib import Path

from discovery.adapters.base import AdapterContext
from discovery.adapters.social_fbtt import FbPageConnectedAdapter, TikTokConnectedAdapter
from discovery.config import SourceConfig, load_city
from discovery.fetch import FetchError, Response, SourceBlocked
from discovery.models import BASE_RELIABILITY, ItemKind, SourceType
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.store import Store

FIX = Path(__file__).parent / "fixtures"
SOCIAL = FIX / "social" / "fbtt"
TOKEN = "MADE-UP-TOKEN-VALUE-0001"
TOKEN2 = "MADE-UP-TOKEN-VALUE-0002"
GRAPH = "https://graph.facebook.com/v21.0"
TT = "https://open.tiktokapis.com/v2"


def saved(name: str) -> str:
    return (SOCIAL / name).read_text()


class FakeFetcher:
    """Serves saved replies by URL part. Records every call so tests can count calls and look at headers."""

    def __init__(self, routes: dict[str, tuple[str, int, dict[str, str]] | str | Exception], post: bool = True):
        self.routes = routes
        self.calls: list[tuple[str, str, dict[str, str], dict | None]] = []
        if not post:
            self.post = None  # type: ignore[assignment]

    def _answer(self, url: str) -> Response:
        for part, spec in self.routes.items():
            if part in url:
                if isinstance(spec, Exception):
                    raise spec
                text, status, headers = (spec, 200, {}) if isinstance(spec, str) else spec
                return Response(url=url, status=status, text=text, content_type="application/json", final_url=url,
                                headers={k.lower(): v for k, v in headers.items()})
        return Response(url=url, status=404, text="{}", final_url=url)

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        self.calls.append(("GET", url, dict(headers or {}), None))
        return self._answer(url)

    def post(self, url: str, headers: dict[str, str] | None = None, json_body: dict | None = None) -> Response:
        self.calls.append(("POST", url, dict(headers or {}), json_body))
        return self._answer(url)


def ctx_for(now: datetime, fetcher, optout: OptOutList | None = None, pages=None) -> AdapterContext:
    city = load_city("nairobi", FIX / "config")
    return AdapterContext(city=city, fetcher=fetcher, optout=optout or OptOutList(), now=now, data_dir=FIX, pages=pages)


def fb_source(venues: list[dict] | None = None, enabled: bool = True, **opts) -> SourceConfig:
    venues = [venue("kilele", "100000000000001", "PLANSY_FB_TOKEN_KILELE")] if venues is None else venues
    return SourceConfig(id="fb_page_connected:nairobi", adapter="fb_page_connected", source_type=SourceType.CLAIMED_VENUE,
                        licence="venue-connected-facebook", enabled=enabled, options={"venues": venues, **opts})


def tt_source(venues: list[dict] | None = None, enabled: bool = True, **opts) -> SourceConfig:
    venues = [venue("kilele-tt", "tt-open-id-0001", "PLANSY_TIKTOK_TOKEN_KILELE")] if venues is None else venues
    return SourceConfig(id="tiktok_connected:nairobi", adapter="tiktok_connected", source_type=SourceType.CLAIMED_VENUE,
                        licence="venue-connected-tiktok", enabled=enabled, options={"venues": venues, **opts})


def venue(vid: str, account_id: str, token_env: str, name: str = "Kilele Rooftop Lounge", **extra) -> dict:
    key = "open_id" if vid.endswith("-tt") else "page_id"
    return {"id": vid, "name": name, key: account_id, "token_env": token_env, "account_type": "business",
            "area": "Westlands", **extra}


def fb_routes(**over) -> dict:
    routes = {"?fields=posts.limit(1)": saved("fb_newest_post.json"),
              "/events?": saved("fb_events.json"), "/posts?limit=": saved("fb_posts.json")}
    routes.update(over)
    return routes


def tt_routes(**over) -> dict:
    routes = {"fields=id,create_time,title": saved("tiktok_videos.json"), "fields=id,create_time": saved("tiktok_newest.json")}
    routes.update(over)
    return routes


def by_title(items):
    return {i.fields["title"]: i for i in items}


# ------------------------------------------------------------------ fb page event


def test_fb_page_event(now):
    fetcher = FakeFetcher(fb_routes())
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert res.errors == []
    events = [i for i in res.items if "social_lead" not in i.flags]
    items = by_title(events)
    ev = items["Amapiano Rooftop Sessions"]
    assert ev.kind == ItemKind.EVENT
    assert ev.fields["start"] == datetime.fromisoformat("2026-12-05T20:00:00+03:00")
    assert ev.fields["end"] == datetime.fromisoformat("2026-12-06T02:00:00+03:00")
    assert ev.fields["venue_name"] == "Kilele Rooftop Lounge"
    assert ev.fields["address"] == "Example Road 1, Nairobi"
    assert ev.fields["ticket_url"] == "https://tickets.example-ke.test/e/amapiano-sessions"
    assert ev.url == "https://www.facebook.com/events/700000000000001"
    assert ev.licence == "venue-connected-facebook" and ev.source == "fb_page_connected:nairobi"
    assert ev.source_type == SourceType.CLAIMED_VENUE and BASE_RELIABILITY[ev.source_type] == 1.0
    assert ev.fetched_at == now
    # facts only: the description is used for flags, phone and email never kept
    assert "0700 000 000" not in json.dumps(ev.fields, default=str) and "desk@" not in json.dumps(ev.fields, default=str)
    # a cancelled event is marked, a past one is dropped, a recurring one is one item per upcoming date
    assert items["Comedy Open Mic"].fields["schema_status"] == "cancelled"
    assert "Last Month's Wine Night" not in items
    jazz = [i for i in events if i.fields["title"] == "Jazz Thursdays"]
    assert sorted(i.fields["start"].day for i in jazz) == [10, 17] and len({i.external_id for i in jazz}) == 2


def test_fb_posts_become_leads_and_chatter_is_dropped(now):
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, FakeFetcher(fb_routes())), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    leads = [i for i in res.items if "social_lead" in i.flags]
    assert len(leads) == 1
    lead = leads[0]
    assert lead.fields["title"] == "Live band this Friday 4 Dec from 8pm. Tickets at the door, KES 500."
    assert lead.fields["start"] is None and "date_missing" in lead.flags
    assert lead.fields["venue_name"] == "Kilele Rooftop Lounge"
    assert lead.url == "https://www.facebook.com/100000000000001/posts/9003"
    assert adapter.stats["filtered"] == 1  # the thank-you post, and the post with no message, cost nothing


# ------------------------------------------------------------------ tiktok caption


def test_tiktok_caption(now):
    fetcher = FakeFetcher(tt_routes())
    adapter = TikTokConnectedAdapter(tt_source(), ctx_for(now, fetcher), env={"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert res.errors == []
    # the caption with a date, a time and a price becomes a lead; the sunset caption has none and is dropped
    assert len(res.items) == 1
    lead = res.items[0]
    assert lead.fields["title"].startswith("Karaoke night this Friday 4 Dec, 8pm")
    assert lead.fields["venue_name"] == "Kilele Rooftop Lounge" and "social_lead" in lead.flags
    assert lead.url == "https://www.tiktok.com/@kilele.rooftop/video/7000000000000000003"  # tracking query removed
    assert lead.fields["published"] == datetime.fromtimestamp(1764662400, tz=lead.fields["published"].tzinfo)
    assert lead.licence == "venue-connected-tiktok"
    assert adapter.stats["filtered"] == 1  # the sunset video; the empty one has no text at all
    # the video list is a POST, with the token only in the header
    assert [c[0] for c in fetcher.calls] == ["POST", "POST"]
    assert fetcher.calls[0][3] == {"max_count": 1} and fetcher.calls[1][3] == {"max_count": 20}


# ------------------------------------------------------------------ token expired, rate limit


def test_token_expired(now, caplog):
    """An expired token (a 400 reply, or a refusal the fetcher raised) stops that venue with a reason; the next venue is read."""
    venues = [venue("old", "100000000000009", "PLANSY_FB_TOKEN_OLD", name="Old Token Bar"),
              venue("kilele", "100000000000001", "PLANSY_FB_TOKEN_KILELE")]
    fetcher = FakeFetcher({"100000000000009": (saved("fb_error_token_expired.json"), 400, {}), **fb_routes()})
    adapter = FbPageConnectedAdapter(fb_source(venues), ctx_for(now, fetcher),
                                     env={"PLANSY_FB_TOKEN_OLD": TOKEN, "PLANSY_FB_TOKEN_KILELE": TOKEN2})
    with caplog.at_level(logging.WARNING, logger="discovery.social_fbtt"):
        res = adapter.collect()
    assert "token expired" in adapter.skipped["old"] and "must reconnect" in adapter.skipped["old"]
    assert any("token expired" in e and "old" in e for e in res.errors)
    assert any("token expired" in r.message for r in caplog.records)
    assert "kilele" not in adapter.skipped and len(res.items) > 1  # the other venue was still read
    assert sum(1 for c in fetcher.calls if "100000000000009" in c[1]) == 1  # no retry

    # the same through a fetcher that raises on a 401 (the real PoliteFetcher does)
    from discovery.fetch import PageRefused
    fetcher = FakeFetcher({"/100000000000001?": PageRefused("https://graph.facebook.com/x: HTTP 401. Source stopped; we do not work around blocks.")})
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert res.items == [] and "refused the token" in adapter.skipped["kilele"]

    # TikTok: the body says the token is invalid
    fetcher = FakeFetcher({"fields=id,create_time": (saved("tiktok_error_token.json"), 401, {})})
    adapter = TikTokConnectedAdapter(tt_source(), ctx_for(now, fetcher), env={"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert res.items == [] and "token expired" in adapter.skipped["kilele-tt"]


def test_rate_limit_stops_the_source_without_a_crash(now):
    two = [venue("a", "100000000000001", "PLANSY_FB_TOKEN_A"), venue("b", "100000000000002", "PLANSY_FB_TOKEN_B")]
    env = {"PLANSY_FB_TOKEN_A": TOKEN, "PLANSY_FB_TOKEN_B": TOKEN2}
    # the platform says no
    fetcher = FakeFetcher({"?fields=posts.limit(1)": (saved("fb_error_rate_limit.json"), 400, {"Retry-After": "600"})})
    adapter = FbPageConnectedAdapter(fb_source(two), ctx_for(now, fetcher), env=env)
    res = adapter.collect()
    assert res.items == [] and len(fetcher.calls) == 1  # venue b is not even tried
    assert "rate limit" in adapter.skipped["a"] and "Retry after 600" in adapter.skipped["a"]
    assert "not read this run" in adapter.skipped["b"]
    # the fetcher raises on a 429
    fetcher = FakeFetcher({"graph.facebook.com": SourceBlocked("https://graph.facebook.com/x: HTTP 429. Source stopped; we do not work around blocks.")})
    adapter = FbPageConnectedAdapter(fb_source(two), ctx_for(now, fetcher), env=env)
    adapter.collect()
    assert len(fetcher.calls) == 1 and "pushed back" in adapter.skipped["a"]
    # TikTok
    fetcher = FakeFetcher({"fields=id,create_time": (saved("tiktok_error_rate.json"), 429, {})})
    tt = TikTokConnectedAdapter(tt_source(), ctx_for(now, fetcher), env={"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN})
    assert tt.collect().items == [] and "rate limit" in tt.skipped["kilele-tt"]


def test_usage_headers_are_obeyed_before_the_platform_says_no(now):
    """At 80% of Meta's usage meter the run stops asking, but keeps what it already has."""
    hot = {"X-App-Usage": json.dumps({"call_count": 85, "total_cputime": 10, "total_time": 12})}
    fetcher = FakeFetcher(fb_routes(**{"?fields=posts.limit(1)": (saved("fb_newest_post.json"), 200, hot)}))
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert len(fetcher.calls) == 1  # the newest-post check only: its headers said stop
    assert "85%" in adapter.skipped["kilele"] and res.items == []
    # a calm meter does not stop anything; Page-level and business-use-case meters count too
    ok = {"X-App-Usage": json.dumps({"call_count": 10}), "X-Page-Usage": json.dumps({"call_count": 12})}
    fetcher = FakeFetcher(fb_routes(**{"/events?": (saved("fb_events.json"), 200, ok)}))
    assert FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN}).collect().items
    wait = {"X-Business-Use-Case-Usage": json.dumps({"100000000000001": [{"type": "pages", "call_count": 5, "estimated_time_to_regain_access": 12}]})}
    fetcher = FakeFetcher(fb_routes(**{"/events?": (saved("fb_events.json"), 200, wait)}))
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    adapter.collect()
    assert len(fetcher.calls) == 2 and "access returns in 12 minutes" in adapter.skipped["kilele"]


# ------------------------------------------------------------------ off by default


def test_off_by_default(now):
    """Nothing is read unless switched on, and a venue is read only when its token is in the environment."""
    fetcher = FakeFetcher(fb_routes())

    def run(source, env=None, cls=FbPageConnectedAdapter):
        adapter = cls(source, ctx_for(now, fetcher), env=env or {})
        return adapter, adapter.collect()

    a, res = run(fb_source(enabled=False), {"PLANSY_FB_TOKEN_KILELE": TOKEN})
    assert res.items == [] and "switched off" in a.skipped["source"]
    a, res = run(fb_source())  # on, but no token in the environment
    assert res.items == [] and "no token" in a.skipped["kilele"] and "PLANSY_FB_TOKEN_KILELE" in a.skipped["kilele"]
    a, res = run(fb_source([]), {"PLANSY_FB_TOKEN_KILELE": TOKEN})
    assert res.items == [] and "no venue" in a.skipped["source"]
    a, res = run(tt_source(), cls=TikTokConnectedAdapter)
    assert res.items == [] and "no token" in a.skipped["kilele-tt"]
    assert fetcher.calls == []  # not one call was made for any of them
    # a config that tries to hold the token itself is refused, and a token in the place of an env name too
    a, res = run(fb_source(access_token=TOKEN), {"PLANSY_FB_TOKEN_KILELE": TOKEN})
    assert res.items == [] and "secret in config" in a.skipped["source"]
    bad = [venue("kilele", "100000000000001", TOKEN)]
    a, res = run(fb_source(bad), {TOKEN: TOKEN})
    assert res.items == [] and "NAME of an environment variable" in a.skipped["kilele"]
    assert fetcher.calls == []
    assert TOKEN not in " ".join(res.errors)


def test_personal_accounts_are_never_read(now):
    personal = [venue("someone", "100000000000007", "PLANSY_FB_TOKEN_P", account_type="personal"),
                {k: v for k, v in venue("unmarked", "100000000000008", "PLANSY_FB_TOKEN_P").items() if k != "account_type"}]
    fetcher = FakeFetcher(fb_routes())
    adapter = FbPageConnectedAdapter(fb_source(personal), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_P": TOKEN})
    res = adapter.collect()
    assert res.items == [] and fetcher.calls == []
    assert adapter.not_reachable == ["someone", "unmarked"]
    assert all("not reachable" in adapter.skipped[v] for v in ("someone", "unmarked"))
    # and when the platform itself says the account cannot be returned
    fetcher = FakeFetcher({"?fields=posts.limit(1)": (saved("fb_error_not_reachable.json"), 400, {})})
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    assert adapter.collect().items == [] and adapter.not_reachable == ["kilele"]


def test_a_venue_meta_does_not_return_stays_flagged_across_runs(now):
    pages = PageStates(Store())
    env = {"PLANSY_FB_TOKEN_KILELE": TOKEN}
    first = FakeFetcher({"?fields=posts.limit(1)": (saved("fb_error_not_reachable.json"), 400, {})})
    a1 = FbPageConnectedAdapter(fb_source(), ctx_for(now, first, pages=pages), env=env)
    assert a1.collect().items == [] and a1.not_reachable == ["kilele"] and len(first.calls) == 1
    second = FakeFetcher(fb_routes())
    a2 = FbPageConnectedAdapter(fb_source(), ctx_for(now, second, pages=pages), env=env)
    assert a2.collect().items == [] and second.calls == []  # never called again
    assert a2.not_reachable == ["kilele"] and "not reachable" in a2.skipped["kilele"]


def test_a_secret_inside_a_venue_entry_is_refused(now):
    fetcher = FakeFetcher(fb_routes())
    for key in ("token", "access_token", "Secret"):
        bad = [venue("kilele", "100000000000001", "PLANSY_FB_TOKEN_KILELE", **{key: TOKEN})]
        a = FbPageConnectedAdapter(fb_source(bad), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
        res = a.collect()
        assert res.items == [] and "secret in config" in a.skipped["kilele"]
        assert TOKEN not in " ".join(res.errors)
    assert fetcher.calls == []


def test_tiktok_needs_a_fetcher_that_can_post(now):
    fetcher = FakeFetcher(tt_routes(), post=False)
    adapter = TikTokConnectedAdapter(tt_source(), ctx_for(now, fetcher), env={"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN})
    assert adapter.collect().items == [] and "cannot send POST" in adapter.skipped["kilele-tt"]
    assert fetcher.calls == []


# ------------------------------------------------------------------ opt-out


def test_opt_out(now):
    """collect() drops what the opt-out list covers: an opted-out venue, a place, a handle link."""
    optout = OptOutList()
    optout.add("venues", "Opted Out Bar")
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, FakeFetcher(fb_routes()), optout),
                                     env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert "Partner Night at Opted Out Bar" not in [i.fields["title"] for i in res.items]
    assert ("Partner Night at Opted Out Bar", "opted-out venue") in res.dropped
    assert any(i.fields["title"] == "Amapiano Rooftop Sessions" for i in res.items)  # the rest still comes through
    # without the opt-out the same event is in
    plain = FbPageConnectedAdapter(fb_source(), ctx_for(now, FakeFetcher(fb_routes())), env={"PLANSY_FB_TOKEN_KILELE": TOKEN}).collect()
    assert "Partner Night at Opted Out Bar" in [i.fields["title"] for i in plain.items]
    # a whole connected venue that opts out loses every item, events and leads
    optout = OptOutList()
    optout.add("venues", "Kilele Rooftop Lounge")
    gone = FbPageConnectedAdapter(fb_source(), ctx_for(now, FakeFetcher(fb_routes()), optout), env={"PLANSY_FB_TOKEN_KILELE": TOKEN}).collect()
    tt = TikTokConnectedAdapter(tt_source(), ctx_for(now, FakeFetcher(tt_routes()), optout), env={"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN}).collect()
    assert not [i for i in gone.items if i.fields["venue_name"] == "Kilele Rooftop Lounge"] and tt.items == []


# ------------------------------------------------------------------ one call when nothing is new


def test_unchanged_account_costs_one_call(now):
    pages = PageStates(Store())
    env = {"PLANSY_FB_TOKEN_KILELE": TOKEN}
    first = FakeFetcher(fb_routes())
    got1 = FbPageConnectedAdapter(fb_source(), ctx_for(now, first, pages=pages), env=env).collect()
    assert len(first.calls) == 3  # newest-post check, events, posts
    second = FakeFetcher(fb_routes())
    got2 = FbPageConnectedAdapter(fb_source(), ctx_for(now, second, pages=pages), env=env).collect()
    assert len(second.calls) == 1 and "?fields=posts.limit(1)" in second.calls[0][1]
    assert sorted(i.external_id for i in got2.items) == sorted(i.external_id for i in got1.items) and got2.items
    # a new post changes the newest id, so it is read again
    newer = json.dumps({"posts": {"data": [{"id": "100000000000001_9004"}]}, "events": {"data": []}})
    third = FakeFetcher(fb_routes(**{"?fields=posts.limit(1)": newer}))
    FbPageConnectedAdapter(fb_source(), ctx_for(now, third, pages=pages), env=env).collect()
    assert len(third.calls) == 3
    # a week later it is read in full anyway (an edited or cancelled event shows no new post)
    later = datetime.fromisoformat("2026-12-11T09:00:00+03:00")
    fourth = FakeFetcher(fb_routes(**{"?fields=posts.limit(1)": newer}))
    FbPageConnectedAdapter(fb_source(), ctx_for(later, fourth, pages=pages), env=env).collect()
    assert len(fourth.calls) == 3

    tpages = PageStates(Store())
    tenv = {"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN}
    t1 = FakeFetcher(tt_routes())
    r1 = TikTokConnectedAdapter(tt_source(), ctx_for(now, t1, pages=tpages), env=tenv).collect()
    t2 = FakeFetcher(tt_routes())
    r2 = TikTokConnectedAdapter(tt_source(), ctx_for(now, t2, pages=tpages), env=tenv).collect()
    assert len(t1.calls) == 2 and len(t2.calls) == 1 and len(r2.items) == len(r1.items) == 1


# ------------------------------------------------------------------ the token stays out of everything


def test_token_only_in_the_header(now):
    pages = PageStates(Store())
    fetcher = FakeFetcher(fb_routes())
    res = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher, pages=pages), env={"PLANSY_FB_TOKEN_KILELE": TOKEN}).collect()
    assert fetcher.calls and all(c[2]["Authorization"] == f"Bearer {TOKEN}" for c in fetcher.calls)
    assert all(TOKEN not in c[1] for c in fetcher.calls)
    blob = json.dumps([i.fields for i in res.items], default=str) + " ".join(res.errors)
    assert TOKEN not in blob
    stored = json.dumps([tuple(r) for r in pages.db.execute("select * from discovery_page_state").fetchall()], default=str)
    assert TOKEN not in stored and "graph.facebook.com" in stored


def test_a_broken_reply_does_not_crash(now):
    for body in ("not json at all", "[1, 2]", "{}"):
        adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, FakeFetcher({"graph.facebook.com": body})),
                                         env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
        res = adapter.collect()
        assert res.items == []
    fetcher = FakeFetcher({"graph.facebook.com": FetchError("https://graph.facebook.com/x?access_token=LEAK: connection reset")})
    adapter = FbPageConnectedAdapter(fb_source(), ctx_for(now, fetcher), env={"PLANSY_FB_TOKEN_KILELE": TOKEN})
    res = adapter.collect()
    assert "LEAK" not in " ".join(res.errors) and "call failed" in adapter.skipped["kilele"]
