"""Round 1 fixes for the Instagram, Facebook Page and TikTok sources (.review/plsocial-r1.md, findings 1 to 4).

No real Meta or TikTok call is made: PoliteFetcher gets a fake transport that answers from saved, made-up replies.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import pytest

from discovery.adapters import REGISTRY
from discovery.adapters.base import AdapterContext
from discovery.adapters.social_fbtt import FbPageConnectedAdapter, TikTokConnectedAdapter
from discovery.config import load_city
from discovery.fetch import Blocked, FetchError, PoliteFetcher, Response, SourceBlocked
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.pipeline import run as pipeline_run
from discovery.store import Store

from conftest import NAIROBI
from test_social_fbtt import (FakeFetcher, TOKEN, ctx_for, fb_routes, fb_source, saved, tt_routes, tt_source)
from test_social_ig import BD_ENV, bd_source
from test_social_ig import load as load_ig

NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
FB_ENV = {"PLANSY_FB_TOKEN_KILELE": TOKEN}
TT_ENV = {"PLANSY_TIKTOK_TOKEN_KILELE": TOKEN}


class Wire:
    """A fake network under PoliteFetcher: answers by URL part, for GET and POST, and records every request."""

    def __init__(self, routes: dict[str, tuple[str, int, dict[str, str]] | str]):
        self.routes = routes
        self.requests: list[tuple[str, str, dict[str, str], bytes | None]] = []

    def _answer(self, url: str) -> Response:
        for part, spec in self.routes.items():
            if part in url:
                text, status, headers = (spec, 200, {}) if isinstance(spec, str) else spec
                return Response(url=url, status=status, text=text, content_type="application/json", final_url=url,
                                headers={k.lower(): v for k, v in headers.items()})
        return Response(url=url, status=404, text="", final_url=url)

    def get(self, url, headers, timeout):
        self.requests.append(("GET", url, dict(headers), None))
        return self._answer(url)

    def post(self, url, headers, body, timeout):
        self.requests.append(("POST", url, dict(headers), body))
        return self._answer(url)

    def polite(self) -> PoliteFetcher:
        return PoliteFetcher(transport=self.get, post_transport=self.post, min_interval=0, sleep=lambda s: None)


def ctx_with(fetcher, pages=None) -> AdapterContext:
    return AdapterContext(city=load_city("nairobi"), fetcher=fetcher, optout=OptOutList(), now=NOW,
                          data_dir=Path("."), pages=pages)


# ------------------------------------------------------------------ finding 2: the fetcher carries the three adapters


def test_facebook_over_politefetcher_host_allowed_usage_header_seen_and_token_body_read():
    wire = Wire(fb_routes(**{"?fields=posts.limit(1)": (saved("fb_newest_post.json"), 200,
                                                         {"X-App-Usage": '{"call_count": 85}'})}))
    adapter = FbPageConnectedAdapter(fb_source(), ctx_with(wire.polite()), env=FB_ENV)
    adapter.collect()
    assert [r[0] for r in wire.requests] == ["GET"]  # host allowed; the 85% header stopped every further call
    assert "Meta usage is at 85%" in adapter.skipped["kilele"] or "Meta usage is at 85%" in " ".join(adapter.errors)
    assert wire.requests[0][2]["Authorization"] == f"Bearer {TOKEN}"
    assert not any(r[1].endswith("robots.txt") for r in wire.requests)  # no robots.txt for token-authenticated API calls
    # a 400 with code 190 comes back as a body, read as "token"
    wire = Wire({"graph.facebook.com": (saved("fb_error_token_expired.json"), 400, {})})
    adapter = FbPageConnectedAdapter(fb_source(), ctx_with(wire.polite()), env=FB_ENV)
    adapter.collect()
    assert "token expired" in adapter.skipped["kilele"]


def test_facebook_full_read_over_politefetcher_is_three_calls_to_the_api_host():
    wire = Wire(fb_routes())
    adapter = FbPageConnectedAdapter(fb_source(), ctx_with(wire.polite()), env=FB_ENV)
    res = adapter.collect()
    assert res.errors == [] and res.items
    assert len(wire.requests) == 3 and all(r[1].startswith("https://graph.facebook.com/") for r in wire.requests)


def test_tiktok_over_politefetcher_post_works_usage_header_passes_and_token_body_read():
    wire = Wire(tt_routes())
    adapter = TikTokConnectedAdapter(tt_source(), ctx_with(wire.polite()), env=TT_ENV)
    res = adapter.collect()
    assert res.errors == [] and res.items
    posts = [r for r in wire.requests if r[0] == "POST"]
    assert len(posts) == 2 and json.loads(posts[0][3]) == {"max_count": 1}
    assert posts[0][2]["Authorization"] == f"Bearer {TOKEN}" and posts[0][2]["Content-Type"] == "application/json"
    assert not any(r[1].endswith("robots.txt") for r in wire.requests)
    # the usage headers survive the fetcher
    wire = Wire({"open.tiktokapis.com": ("{}", 200, {"X-App-Usage": '{"call_count": 5}', "X-Page-Usage": "{}",
                                                      "X-Business-Use-Case-Usage": "{}"})})
    got = wire.polite().post("https://open.tiktokapis.com/v2/video/list/", headers={"Authorization": "Bearer x"},
                             json_body={"max_count": 1})
    assert {"x-app-usage", "x-page-usage", "x-business-use-case-usage"} <= set(got.headers)
    # a 401 body that says the token is invalid is read as "token"
    wire = Wire({"open.tiktokapis.com": (saved("tiktok_error_token.json"), 401, {})})
    adapter = TikTokConnectedAdapter(tt_source(), ctx_with(wire.polite()), env=TT_ENV)
    adapter.collect()
    assert "token expired" in adapter.skipped["kilele-tt"]
    # a 429 rests the host
    wire = Wire({"open.tiktokapis.com": ("{}", 429, {"Retry-After": "60"})})
    fetcher = wire.polite()
    adapter = TikTokConnectedAdapter(tt_source(), ctx_with(fetcher), env=TT_ENV)
    adapter.collect()
    assert "pushed back" in adapter.skipped["kilele-tt"] and "open.tiktokapis.com" in fetcher._blocked_hosts


def test_instagram_over_politefetcher_host_allowed_usage_header_seen_and_token_body_read(tmp_path, monkeypatch):
    for k, v in BD_ENV.items():
        monkeypatch.setenv(k, v)
    src = bd_source(["demo_rooftop_bar", "demo_jazz_lounge"], state_file=str(tmp_path / "s.json"))
    hot = {"X-Business-Use-Case-Usage": '{"1784": [{"type": "instagram", "call_count": 96, "estimated_time_to_regain_access": 0}]}'}
    wire = Wire({"graph.facebook.com": (load_ig("bd_demo_rooftop_bar.json"), 200, hot)})
    adapter = REGISTRY["ig_business_discovery"](src, ctx_with(wire.polite()))
    adapter.collect()
    assert len(wire.requests) == 1  # host allowed; the header reached the adapter and stopped the run
    assert any("stopped: rate limit" in n for n in adapter.notes)
    assert wire.requests[0][2]["Authorization"] == f"Bearer {BD_ENV['PLANSY_IG_DISCOVERY_TOKEN']}"
    wire = Wire({"graph.facebook.com": (load_ig("bd_token_expired.json"), 400, {})})
    adapter = REGISTRY["ig_business_discovery"](bd_source(["demo_rooftop_bar"], state_file=str(tmp_path / "s2.json")),
                                                ctx_with(wire.polite()))
    adapter.collect()
    assert any("token was refused" in n and "code 190" in n for n in adapter.notes)


def test_a_post_works_under_the_same_rules_as_get():
    wire = Wire({"graph.instagram.com": ("{}", 200, {})})
    fetcher = wire.polite()
    resp = fetcher.post("https://graph.instagram.com/me", headers={"Authorization": "Bearer x"}, json_body={"a": 1})
    assert resp.status == 200 and wire.requests[0][0] == "POST" and json.loads(wire.requests[0][3]) == {"a": 1}
    with pytest.raises(Blocked):  # no token: refused
        fetcher.post("https://graph.instagram.com/me", headers={}, json_body={})
    with pytest.raises(Blocked):  # not an API host: nothing is ever POSTed there
        fetcher.post("https://example-ke.test/api", headers={"Authorization": "Bearer x"}, json_body={})
    with pytest.raises(Blocked):  # a social page is not an API host
        fetcher.post("https://www.facebook.com/x", headers={"Authorization": "Bearer x"}, json_body={})
    opted = PoliteFetcher(transport=wire.get, post_transport=wire.post, min_interval=0, sleep=lambda s: None,
                          held_hosts={"open.tiktokapis.com"})
    with pytest.raises(Blocked):  # a held host stays held
        opted.post("https://open.tiktokapis.com/v2/x", headers={"Authorization": "Bearer x"}, json_body={})


def test_other_hosts_and_robots_rules_still_refused():
    robots = "User-agent: *\nDisallow: /private/\n"
    wire = Wire({"example-ke.test/robots.txt": (robots, 200, {}), "example-ke.test": ("ok", 200, {})})
    f = wire.polite()
    for url in ("https://www.facebook.com/kilele", "https://www.instagram.com/kilele/", "https://www.tiktok.com/@x",
                "https://graph.facebook.com/v21.0/me"):  # even the API host, when no token is sent
        with pytest.raises(Blocked):
            f.get(url)
        with pytest.raises(Blocked):  # a token header does not open a page host either
            f.get(url.replace("graph.facebook.com", "m.facebook.com"), headers={"Authorization": "Bearer x"})
    with pytest.raises(Blocked):
        f.get("https://example-ke.test/private/x")  # robots.txt rule still holds for every other host
    assert f.get("https://example-ke.test/public").status == 200
    assert not any("facebook" in r[1] or "instagram" in r[1] or "tiktok" in r[1] for r in wire.requests)


def test_an_api_call_is_never_redirected_and_the_token_is_not_logged():
    wire = Wire({"graph.facebook.com": ("", 302, {})})
    f = wire.polite()
    with pytest.raises(FetchError):
        f.get("https://graph.facebook.com/v21.0/1?access_token=SECRET", headers={"Authorization": "Bearer x"})
    assert len(wire.requests) == 1 and "SECRET" not in " ".join(f.log)
    wire = Wire({"graph.facebook.com": ("{}", 500, {})})
    with pytest.raises(FetchError):
        wire.polite().get("https://graph.facebook.com/v21.0/1", headers={"Authorization": "Bearer x"})
    wire = Wire({"graph.facebook.com": ("{}", 429, {})})
    with pytest.raises(SourceBlocked):
        wire.polite().get("https://graph.facebook.com/v21.0/1", headers={"Authorization": "Bearer x"})


# ------------------------------------------------------------------ finding 1 and 3: leads are queued, sources are wired


def test_the_two_new_sources_are_registered_off_by_default_with_no_venues():
    city = load_city("nairobi")
    for sid, adapter in (("fb_page_connected:nairobi", "fb_page_connected"), ("tiktok_connected:nairobi", "tiktok_connected")):
        src = city.source(sid)
        assert adapter in REGISTRY and src.adapter == adapter
        assert src.enabled is False and src.options["venues"] == []
    # every configured adapter is in REGISTRY (a missing one raised KeyError and stopped the whole night run)
    assert {s.adapter for s in city.sources} <= set(REGISTRY)
    # a night run with both sources present (switched on here, no venues yet) raises nothing and calls nothing
    f = FakeFetcher({})
    for sid in ("fb_page_connected:nairobi", "tiktok_connected:nairobi"):
        city.source(sid).enabled = True
    for sid in ("fb_page_connected:nairobi", "tiktok_connected:nairobi"):
        report = pipeline_run(city, sid, store=Store(), fetcher=f, optout=OptOutList(), now=NOW,
                              data_dir=Path("."), dry_run=True, link_check=False)
        assert report.raw_count == 0 and report.per_source[sid]["found"] == 0
    assert f.calls == []


@pytest.mark.parametrize("platform", ["facebook", "tiktok"])
def test_dateless_lead_ends_as_queue_with_a_reason_not_reject(tmp_path, monkeypatch, platform):
    city = load_city("nairobi")
    for k, v in {**FB_ENV, **TT_ENV}.items():
        monkeypatch.setenv(k, v)
    if platform == "facebook":
        sid, fetcher = "fb_page_connected:nairobi", FakeFetcher(fb_routes())
        venues = [{"id": "kilele", "name": "Kilele Rooftop Lounge", "page_id": "100000000000001",
                   "token_env": "PLANSY_FB_TOKEN_KILELE", "account_type": "business", "area": "Westlands"}]
    else:
        sid, fetcher = "tiktok_connected:nairobi", FakeFetcher(tt_routes())
        venues = [{"id": "kilele-tt", "name": "Kilele Rooftop Lounge", "open_id": "tt-open-id-0001",
                   "token_env": "PLANSY_TIKTOK_TOKEN_KILELE", "account_type": "business", "area": "Westlands"}]
    src = city.source(sid)
    src.enabled = True
    src.options["venues"] = venues
    report = pipeline_run(city, sid, store=Store(), fetcher=fetcher, optout=OptOutList(), now=NOW, data_dir=tmp_path,
                          dry_run=True, link_check=False)
    assert not report.errors, report.errors
    leads = [r for r in report.rows if r.title.startswith(("Live band", "Karaoke"))]
    assert leads, [r.title for r in report.rows]
    for r in leads:
        assert r.decision == "queue" and "social lead: a person reads the post" in r.reasons
        assert "no date" not in r.reasons


# ------------------------------------------------------------------ finding 4: a cancelled event with no new post


def test_event_cancelled_with_no_new_post_is_marked_on_the_next_run(now=NOW):
    pages = PageStates(Store())
    first = FakeFetcher(fb_routes())
    got1 = FbPageConnectedAdapter(fb_source(), ctx_for(NOW, first, pages=pages), env=FB_ENV).collect()
    ev1 = {i.external_id: i for i in got1.items if "social_lead" not in i.flags}
    amapiano = next(i for i in ev1.values() if i.fields["title"] == "Amapiano Rooftop Sessions")
    assert amapiano.fields.get("schema_status") != "cancelled"
    # the Page cancels it; the newest post is the same, only the event's updated time and flag change
    check = json.loads(saved("fb_newest_post.json"))
    for e in check["events"]["data"]:
        if e["id"] == "700000000000001":
            e["updated_time"], e["is_canceled"] = "2026-12-03T08:00:00+0000", True
    events = json.loads(saved("fb_events.json"))
    for e in events["data"]:
        if e["id"] == "700000000000001":
            e["is_canceled"] = True
    second = FakeFetcher(fb_routes(**{"?fields=posts.limit(1)": json.dumps(check), "/events?": json.dumps(events)}))
    got2 = FbPageConnectedAdapter(fb_source(), ctx_for(NOW, second, pages=pages), env=FB_ENV).collect()
    assert len(second.calls) == 3  # the check saw the change and the page was read again
    now_item = next(i for i in got2.items if i.external_id == amapiano.external_id)
    assert now_item.fields["schema_status"] == "cancelled"
    # and nothing changed on a third run: one call, replayed from memory
    third = FakeFetcher(fb_routes(**{"?fields=posts.limit(1)": json.dumps(check), "/events?": json.dumps(events)}))
    FbPageConnectedAdapter(fb_source(), ctx_for(NOW, third, pages=pages), env=FB_ENV).collect()
    assert len(third.calls) == 1
    # one call carries both the newest post and the events (field expansion)
    assert "posts.limit(1)" in first.calls[0][1] and "events.time_filter(upcoming)" in first.calls[0][1]
    assert "updated_time" in first.calls[0][1]
