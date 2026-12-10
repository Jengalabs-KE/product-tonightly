"""Instagram sources (plan/10 sections 2 and 4): official-API shapes read from recorded, made-up responses.
No real Meta call is made anywhere: the Fetcher is a stub that answers from tests/fixtures/social/ig."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.social_ig import change_type_of, read_usage
from discovery.config import SourceConfig, load_city
from discovery.fetch import Response, SourceBlocked
from discovery.models import ItemKind, SourceType
from discovery.optout import OptOutList

from conftest import NAIROBI

FIX = Path(__file__).parent / "fixtures" / "social" / "ig"
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
TOKEN = "FAKE-TOKEN-do-not-leak-1234567890"
BD_ENV = {"PLANSY_IG_DISCOVERY_TOKEN": TOKEN, "PLANSY_IG_DISCOVERY_USER_ID": "17841400000000099"}


def load(name: str) -> str:
    return (FIX / name).read_text()


@dataclass
class StubFetcher:
    """Answers Graph API URLs from fixtures. Records every call (url and headers)."""

    answers: dict[str, tuple[int, str, dict[str, str]]] = field(default_factory=dict)  # handle -> (status, body, headers)
    calls: list[tuple[str, dict[str, str]]] = field(default_factory=list)
    raises: dict[str, Exception] = field(default_factory=dict)

    def answer(self, handle: str, fixture: str, status: int = 200, headers: dict[str, str] | None = None) -> None:
        self.answers[handle] = (status, load(fixture), headers or {})

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        self.calls.append((url, dict(headers or {})))
        for handle, exc in self.raises.items():
            if handle in unquote(url):
                raise exc
        for handle, (status, body, hdrs) in self.answers.items():
            if handle in unquote(url) or (handle == "me" and "/me/media" in url):
                return Response(url=url, status=status, text=body, content_type="application/json", final_url=url, headers=hdrs)
        return Response(url=url, status=404, text="{}", final_url=url)


def source(adapter: str, sid: str, **options) -> SourceConfig:
    st = SourceType.CURATED_SOCIAL if adapter == "ig_business_discovery" else SourceType.CLAIMED_VENUE
    return SourceConfig(id=sid, adapter=adapter, source_type=st, licence="instagram-official-api-facts",
                        enabled=True, options=options)


def run(src: SourceConfig, fetcher: StubFetcher, tmp_path, monkeypatch, env=None, optout=None, live=False, extractor=None):
    for k in ("PLANSY_IG_DISCOVERY_TOKEN", "PLANSY_IG_DISCOVERY_USER_ID"):
        monkeypatch.delenv(k, raising=False)
    for k, v in (env or {}).items():
        monkeypatch.setenv(k, v)
    city = load_city("nairobi")
    src.options.setdefault("state_file", str(tmp_path / "state.json"))
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout or OptOutList(), now=NOW, data_dir=tmp_path,
                         pages=object() if live else None, extractor=extractor)
    adapter = REGISTRY[src.adapter](src, ctx)
    return adapter, adapter.collect()


def bd_source(accounts, **kw) -> SourceConfig:
    return source("ig_business_discovery", "ig:business_discovery", accounts=accounts, **kw)


# ---------------------------------------------------------------- newest posts


def test_social_ig_newest_posts_become_raw_items(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    adapter, res = run(bd_source(["demo_rooftop_bar"]), f, tmp_path, monkeypatch, BD_ENV)
    assert res.errors == []
    kinds = sorted(i.kind.value for i in res.items)
    # post 3: an event lead; post 2: plain chat, skipped; post 1: "opening soon", a venue change lead
    assert kinds == ["event", "venue_change"]
    ev = next(i for i in res.items if i.kind == ItemKind.EVENT)
    assert ev.source == "ig:business_discovery"
    assert ev.url == "https://www.instagram.com/p/DEMO0003/"
    assert ev.licence == "instagram-official-api-facts"
    assert ev.fetched_at == NOW
    assert ev.source_type == SourceType.CURATED_SOCIAL
    assert ev.fields["instagram"] == "demo_rooftop_bar" and ev.fields["venue_name"] == "Demo Rooftop Bar"
    assert "date_ambiguous" in ev.flags and "social_lead" in ev.flags  # no date: a person decides
    assert "0712" not in ev.fields["_text"] and "[phone removed]" in ev.fields["_text"]
    chg = next(i for i in res.items if i.kind == ItemKind.VENUE_CHANGE)
    assert chg.fields["change_type"] == "opening_soon" and chg.fields["name"] == "Demo Rooftop Bar"
    assert chg.url == "https://www.instagram.com/p/DEMO0001/"
    assert adapter.stats["filtered"] == 1 and adapter.stats["calls"] == 1
    assert len({i.external_id for i in res.items}) == 2


def test_items_go_through_the_pipeline_shapes(tmp_path, monkeypatch):
    """The leads are accepted by the normaliser like any other adapter's items."""
    from discovery.normalise import normalise

    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    _, res = run(bd_source(["demo_rooftop_bar"]), f, tmp_path, monkeypatch, BD_ENV)
    city = load_city("nairobi")
    out = [normalise(r, city) for r in res.items]
    assert {type(o).__name__ for o in out} == {"Event", "Place"}
    ev = next(o for o in out if type(o).__name__ == "Event")
    assert ev.start is None and ev.sources[0].url.startswith("https://www.instagram.com/p/")


def test_old_posts_are_not_new(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_old_club", "bd_demo_old_club.json")
    _, res = run(bd_source(["demo_old_club"]), f, tmp_path, monkeypatch, BD_ENV)
    assert res.items == []  # three months old: outside max_age_days


def test_token_travels_in_a_header_never_in_the_url_or_output(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    _, res = run(bd_source(["demo_rooftop_bar"]), f, tmp_path, monkeypatch, BD_ENV, live=True)
    url, headers = f.calls[0]
    assert TOKEN not in url and "access_token" not in url
    assert headers["Authorization"] == f"Bearer {TOKEN}"
    assert url.startswith("https://graph.facebook.com/v")
    assert "business_discovery.username(demo_rooftop_bar)" in unquote(url)
    assert TOKEN not in json.dumps([vars(i) for i in res.items], default=str)
    assert TOKEN not in (tmp_path / "state.json").read_text()


# ---------------------------------------------------------------- unchanged account


def test_unchanged_account_costs_one_call_and_yields_nothing_new(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    src = bd_source(["demo_rooftop_bar"])
    _, first = run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert len(first.items) == 2 and len(f.calls) == 1
    state = json.loads((tmp_path / "state.json").read_text())
    assert state["accounts"]["demo_rooftop_bar"]["newest_id"] == "17900000003"
    adapter, second = run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert second.items == []
    assert len(f.calls) == 2  # exactly one more call, not two
    assert adapter.stats["unchanged"] == 1 and adapter.stats["calls"] == 1


def test_a_dry_run_remembers_nothing(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    src = bd_source(["demo_rooftop_bar"])
    run(src, f, tmp_path, monkeypatch, BD_ENV, live=False)
    assert not (tmp_path / "state.json").exists()
    _, again = run(src, f, tmp_path, monkeypatch, BD_ENV, live=False)
    assert len(again.items) == 2


def test_only_the_new_post_comes_through_after_a_change(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    src = bd_source(["demo_rooftop_bar"])
    run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    body = json.loads(load("bd_demo_rooftop_bar.json"))
    body["business_discovery"]["media"]["data"].insert(0, {
        "id": "17900000099", "caption": "Sunday 6 Dec brunch 11am, tickets KES 2,000, link in bio.",
        "timestamp": "2026-12-03T05:00:00+0000", "permalink": "https://www.instagram.com/p/DEMO0099/", "media_type": "IMAGE"})
    f.answers["demo_rooftop_bar"] = (200, json.dumps(body), {})
    _, res = run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert [i.url for i in res.items] == ["https://www.instagram.com/p/DEMO0099/"]


# ---------------------------------------------------------------- rate limit


@pytest.mark.parametrize("headers", [
    {"x-app-usage": json.dumps({"call_count": 100, "total_time": 12, "total_cputime": 9})},
    {"X-App-Usage": json.dumps({"call_count": 91, "total_time": 12, "total_cputime": 9})},
    {"x-business-use-case-usage": json.dumps({"17841400000000099": [
        {"type": "instagram", "call_count": 20, "total_time": 10, "total_cputime": 10, "estimated_time_to_regain_access": 600}]})},
])
def test_rate_limit_header_at_its_limit_stops_the_run(tmp_path, monkeypatch, headers):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json", headers=headers)
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    adapter, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1  # the second account was not called
    assert any("stopped: rate limit" in e for e in res.errors)  # a plain, logged reason; no exception
    assert len(res.items) == 2  # what the call that hit the limit returned is kept


def test_rate_limit_below_the_line_keeps_going(tmp_path, monkeypatch):
    f = StubFetcher()
    low = {"x-app-usage": json.dumps({"call_count": 40, "total_time": 12, "total_cputime": 9})}
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json", headers=low)
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json", headers=low)
    _, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 2 and res.errors == []


def test_rate_limit_error_body_and_429_and_pushback_stop_the_run(tmp_path, monkeypatch):
    for status, fixture in ((400, "bd_rate_limited.json"), (429, "bd_rate_limited.json")):
        f = StubFetcher()
        f.answer("demo_rooftop_bar", fixture, status=status)
        f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
        _, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
        assert len(f.calls) == 1 and any("rate limit" in e for e in res.errors) and res.items == []
    f = StubFetcher(raises={"demo_rooftop_bar": SourceBlocked("https://graph.facebook.com/x: HTTP 429. Source stopped")})
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    _, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1 and any("rate limit" in e for e in res.errors)


def test_read_usage_reads_both_headers_and_ignores_junk():
    assert read_usage({"X-App-Usage": '{"call_count": 28, "total_time": 25, "total_cputime": 25}'}).percent == 28
    assert read_usage({"x-app-usage": "not json"}).percent == 0
    assert read_usage({}).percent == 0
    u = read_usage({"x-business-use-case-usage": '{"1": [{"type": "instagram", "call_count": 5, "estimated_time_to_regain_access": 30}]}'})
    assert u.regain_seconds == 30


def test_a_run_is_capped_by_max_calls(tmp_path, monkeypatch):
    f = StubFetcher()
    for h, fx in (("demo_rooftop_bar", "bd_demo_rooftop_bar.json"), ("demo_jazz_lounge", "bd_demo_jazz_lounge.json")):
        f.answer(h, fx)
    _, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"], max_calls_per_run=1), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1 and any("max_calls_per_run" in e for e in res.errors)


def test_accounts_not_checked_for_longest_go_first(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    (tmp_path / "state.json").write_text(json.dumps({"accounts": {"demo_rooftop_bar": {"checked_at": "2026-12-03T08:00:00+03:00"}}}))
    run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
    assert "demo_jazz_lounge" in unquote(f.calls[0][0])


# ---------------------------------------------------------------- personal accounts


def test_personal_account_listed_is_flagged_not_reachable_and_never_read(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_dj_person", "bd_demo_jazz_lounge.json")
    src = bd_source([{"handle": "demo_dj_person", "personal": True}])
    adapter, res = run(src, f, tmp_path, monkeypatch, BD_ENV)
    assert f.calls == [] and res.items == []
    assert adapter.stats["not_reachable"] == 1
    assert any("demo_dj_person" in n and "not reachable" in n for n in adapter.notes)


def test_personal_account_listed_in_the_file(tmp_path, monkeypatch):
    (tmp_path / "ig.txt").write_text("# comment\ndemo_dj_person | personal\ndemo_jazz_lounge\n")
    f = StubFetcher()
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    f.answer("demo_dj_person", "bd_demo_jazz_lounge.json")
    _, res = run(source("ig_business_discovery", "ig:business_discovery", accounts_file="ig.txt"), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1 and "demo_jazz_lounge" in unquote(f.calls[0][0]) and len(res.items) == 1


def test_account_meta_refuses_is_flagged_once_and_never_called_again(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_dj_person", "bd_not_business.json", status=400)
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    src = bd_source(["demo_dj_person", "demo_jazz_lounge"])
    adapter, res = run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert len(res.items) == 1  # the business account still read
    assert any("not reachable" in e for e in res.errors)
    state = json.loads((tmp_path / "state.json").read_text())
    assert state["accounts"]["demo_dj_person"]["not_reachable"]
    n = len(f.calls)
    run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert not any("demo_dj_person" in unquote(u) for u, _ in f.calls[n:])


CODE_110_ONLY = json.dumps({"error": {"message": "Invalid user id", "type": "OAuthException", "code": 110}})


def test_code_110_without_the_subcode_flags_nothing(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answers["demo_dj_person"] = (400, CODE_110_ONLY, {})
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    src = bd_source(["demo_dj_person", "demo_jazz_lounge"])
    _, res = run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert len(res.items) == 1
    state = json.loads((tmp_path / "state.json").read_text())
    assert not state["accounts"]["demo_dj_person"].get("not_reachable")
    n = len(f.calls)
    run(src, f, tmp_path, monkeypatch, BD_ENV, live=True)  # tried again next run
    assert any("demo_dj_person" in unquote(u) for u, _ in f.calls[n:])


def test_three_code_110_refusals_in_a_row_stop_the_run_and_flag_nothing(tmp_path, monkeypatch):
    f = StubFetcher()
    names = ["demo_a", "demo_b", "demo_c", "demo_d", "demo_e"]
    for n in names:
        f.answers[n] = (400, CODE_110_ONLY, {})
    _, res = run(bd_source(names), f, tmp_path, monkeypatch, BD_ENV, live=True)
    assert len(f.calls) == 3 and res.items == []
    assert any("stopped" in e and "code 110" in e for e in res.errors)
    state = json.loads((tmp_path / "state.json").read_text())
    assert not any(a.get("not_reachable") for a in state["accounts"].values())


def test_secrets_inside_account_and_venue_entries_are_refused(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    src = bd_source([{"handle": "demo_jazz_lounge", "access_token": TOKEN}])
    _, res = run(src, f, tmp_path, monkeypatch, BD_ENV)
    assert f.calls == [] and res.items == [] and TOKEN not in " ".join(res.errors)
    assert any("secret in config" in e for e in res.errors)
    src = source("ig_connected", "ig:connected", venues=[
        {"handle": "demo_venue", "venue": "V", "token_env": "PLANSY_IG_TOKEN_DEMO_VENUE", "token": TOKEN}])
    _, res = run(src, f, tmp_path, monkeypatch, {"PLANSY_IG_TOKEN_DEMO_VENUE": TOKEN})
    assert f.calls == [] and res.items == [] and TOKEN not in " ".join(res.errors)


# ---------------------------------------------------------------- off by default, token, opt-out


def test_off_by_default_and_no_token_skips_with_a_plain_reason(tmp_path, monkeypatch):
    for fname in (Path(__file__).parents[1] / "config" / "cities" / "nairobi.toml",
                  Path(__file__).parent / "fixtures" / "config" / "cities" / "nairobi.toml"):
        import tomllib

        data = tomllib.loads(fname.read_text())
        for s in data["sources"]:
            if s["adapter"] in ("ig_business_discovery", "ig_connected"):
                assert s.get("enabled") is False, f"{s['id']} must be off by default in {fname}"

    city = load_city("nairobi")
    for sid in ("ig:business_discovery", "ig:connected"):
        assert city.source(sid) is not None and city.source(sid).enabled is False
        assert city.source(sid) not in city.select("all")
    assert city.select("ig_business_discovery") == [] and city.select("ig_connected") == []
    # switched on but no token: skipped, nothing called, a plain reason
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    adapter, res = run(bd_source(["demo_rooftop_bar"]), f, tmp_path, monkeypatch, env={})
    assert f.calls == [] and res.items == []
    assert len(res.errors) == 1 and "no Instagram token in the environment" in res.errors[0]
    assert "PLANSY_IG_DISCOVERY_TOKEN" in res.errors[0] and TOKEN not in res.errors[0]
    # only one of the two variables set: still skipped
    adapter, res = run(bd_source(["demo_rooftop_bar"]), f, tmp_path, monkeypatch, env={"PLANSY_IG_DISCOVERY_TOKEN": TOKEN})
    assert f.calls == [] and "PLANSY_IG_DISCOVERY_USER_ID" in res.errors[0]


def test_opted_out_venue_posts_are_dropped_by_collect(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_optout_club", "bd_optout_club.json")
    optout = OptOutList()
    optout.add("venues", "Demo Optout Club")
    adapter, res = run(bd_source(["demo_optout_club"]), f, tmp_path, monkeypatch, BD_ENV, optout=optout)
    assert len(f.calls) == 1 and res.items == []
    assert res.dropped and all(why == "opted-out venue" for _, why in res.dropped)


def test_opted_out_handle_is_not_even_called(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_optout_club", "bd_optout_club.json")
    optout = OptOutList()
    optout.add("handles", "@Demo_Optout_Club")
    adapter, res = run(bd_source(["demo_optout_club"]), f, tmp_path, monkeypatch, BD_ENV, optout=optout)
    assert f.calls == [] and res.items == []


def test_every_item_carries_the_handle_so_collect_can_drop_an_opted_out_one(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_optout_club", "bd_optout_club.json")
    _, res = run(bd_source(["demo_optout_club"]), f, tmp_path, monkeypatch, BD_ENV)
    assert res.items
    optout = OptOutList()
    optout.add("handles", "demo_optout_club")
    assert all(optout.item_blocked(i) == "opted-out social handle" for i in res.items)


def test_leads_run_through_the_whole_pipeline(tmp_path, monkeypatch):
    """A dry run of discovery.pipeline.run: the leads are normalised, scored and sent to a person, never published or rejected."""
    from discovery.pipeline import run as pipeline_run
    from discovery.store import Store

    for k, v in BD_ENV.items():
        monkeypatch.setenv(k, v)
    city = load_city("nairobi")
    src = city.source("ig:business_discovery")
    src.enabled = True
    src.options.pop("accounts_file", None)
    src.options.update(accounts=["demo_rooftop_bar"], state_file=str(tmp_path / "state.json"))
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_demo_rooftop_bar.json")
    report = pipeline_run(city, "ig_business_discovery", store=Store(), fetcher=f, optout=OptOutList(), now=NOW,
                          data_dir=tmp_path, dry_run=True, link_check=False)
    assert report.raw_count == 2 and not report.errors, report.errors
    assert {r.decision for r in report.rows} == {"queue"}  # no date: a person reads each lead, none is rejected
    assert all("social lead: a person reads the post" in r.reasons for r in report.rows)


# ---------------------------------------------------------------- errors, bad entries, extractor


def test_token_refused_stops_the_run_with_a_reason(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_rooftop_bar", "bd_token_expired.json", status=400)
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    _, res = run(bd_source(["demo_rooftop_bar", "demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1 and any("our token was refused" in e for e in res.errors)


def test_three_failures_in_a_row_stop_the_run(tmp_path, monkeypatch):
    from discovery.fetch import FetchError

    f = StubFetcher(raises={"demo_": FetchError("https://graph.facebook.com/x: HTTP 500")})
    _, res = run(bd_source(["demo_a", "demo_b", "demo_c", "demo_d"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 3 and any("API looks down" in e for e in res.errors)


def test_bad_handles_are_ignored(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    _, res = run(bd_source(["https://www.instagram.com/demo_jazz_lounge/", "not a handle!", "@@"]), f, tmp_path, monkeypatch, BD_ENV)
    assert len(f.calls) == 1 and len(res.items) == 1 and sum("not an Instagram handle" in e for e in res.errors) == 2


def test_extractor_reading_replaces_the_lead(tmp_path, monkeypatch):
    from discovery.models import RawItem

    class FakeExtractor:
        def __init__(self):
            self.seen = []

        def read_text(self, source, url, text, now):
            self.seen.append(url)
            return [RawItem(source=source.id, source_type=source.source_type, url=url, licence=source.licence, fetched_at=now,
                            kind=ItemKind.EVENT, fields={"title": "Band night"}, flags={"model_read"})]

    ex = FakeExtractor()
    f = StubFetcher()
    f.answer("demo_jazz_lounge", "bd_demo_jazz_lounge.json")
    _, res = run(bd_source(["demo_jazz_lounge"]), f, tmp_path, monkeypatch, BD_ENV, extractor=ex)
    assert ex.seen == ["https://www.instagram.com/p/DEMO0011/"]
    assert [i.fields["title"] for i in res.items] == ["Band night"]
    assert res.items[0].fields["instagram"] == "demo_jazz_lounge" and "social_lead" not in res.items[0].flags


def test_change_rules():
    assert change_type_of("We have moved! New location on Ngong Road") == "moved"
    assert change_type_of("Now open in Westlands") == "opening"
    assert change_type_of("Opening soon, watch this space") == "opening_soon"
    assert change_type_of("Temporarily closed for renovation") == "temporary_closure"
    assert change_type_of("We are closing down. Thank you all") == "permanent_closure"
    assert change_type_of("Pop-up this weekend") == "pop_up"
    assert change_type_of("Cocktails every day") is None


# ---------------------------------------------------------------- connected venues


def connected_source(**kw) -> SourceConfig:
    return source("ig_connected", "ig:connected", venues=[
        {"handle": "demo_venue", "venue": "Demo Venue", "token_env": "PLANSY_IG_TOKEN_DEMO_VENUE"}], **kw)


def test_connected_venue_posts_become_claimed_venue_items(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("me", "connected_demo_venue.json")
    adapter, res = run(connected_source(), f, tmp_path, monkeypatch, {"PLANSY_IG_TOKEN_DEMO_VENUE": TOKEN}, live=True)
    assert res.errors == []
    assert sorted(i.kind.value for i in res.items) == ["event", "venue_change"]
    assert all(i.source == "ig:connected" and i.source_type == SourceType.CLAIMED_VENUE for i in res.items)
    assert all(i.fields["venue_name"] == "Demo Venue" and i.fields["instagram"] == "demo_venue" for i in res.items)
    url, headers = f.calls[0]
    assert url.startswith("https://graph.instagram.com/v") and "/me/media" in url and TOKEN not in url
    assert headers["Authorization"] == f"Bearer {TOKEN}"
    # unchanged next time: one call, nothing new
    _, again = run(connected_source(), f, tmp_path, monkeypatch, {"PLANSY_IG_TOKEN_DEMO_VENUE": TOKEN}, live=True)
    assert again.items == [] and len(f.calls) == 2


def test_connected_venue_without_token_is_skipped_with_a_reason(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("me", "connected_demo_venue.json")
    _, res = run(connected_source(), f, tmp_path, monkeypatch, env={})
    assert f.calls == [] and res.items == []
    assert any("PLANSY_IG_TOKEN_DEMO_VENUE is not set" in e for e in res.errors)


def test_connected_venue_must_name_a_variable_not_hold_a_token(tmp_path, monkeypatch):
    src = source("ig_connected", "ig:connected", venues=[{"handle": "demo_venue", "venue": "V", "token_env": TOKEN}])
    f = StubFetcher()
    _, res = run(src, f, tmp_path, monkeypatch, env={})
    assert f.calls == [] and TOKEN not in " ".join(res.errors)


def test_connected_venue_with_a_refused_token_is_logged_and_others_go_on(tmp_path, monkeypatch):
    src = source("ig_connected", "ig:connected", venues=[
        {"handle": "demo_venue", "venue": "Demo Venue", "token_env": "PLANSY_IG_TOKEN_A"},
        {"handle": "demo_other", "venue": "Demo Other", "token_env": "PLANSY_IG_TOKEN_B"}])

    class Two(StubFetcher):
        def get(self, url, headers=None):
            self.calls.append((url, dict(headers or {})))
            if headers["Authorization"].endswith("A-token"):
                return Response(url=url, status=400, text=load("bd_token_expired.json"), final_url=url)
            return Response(url=url, status=200, text=load("connected_demo_venue.json"), final_url=url)

    f = Two()
    _, res = run(src, f, tmp_path, monkeypatch, {"PLANSY_IG_TOKEN_A": "A-token", "PLANSY_IG_TOKEN_B": "B-token"})
    assert len(f.calls) == 2 and len(res.items) == 2
    assert any("must connect Instagram again" in e for e in res.errors)


def test_connected_opt_out_venue_is_dropped(tmp_path, monkeypatch):
    f = StubFetcher()
    f.answer("me", "connected_demo_venue.json")
    optout = OptOutList()
    optout.add("venues", "Demo Venue")
    _, res = run(connected_source(), f, tmp_path, monkeypatch, {"PLANSY_IG_TOKEN_DEMO_VENUE": TOKEN}, optout=optout)
    assert res.items == [] and len(res.dropped) == 2
