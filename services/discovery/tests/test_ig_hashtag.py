"""Instagram hashtag counts (source ig:hashtag, pdmeta). Made-up recorded answers only; no network, no real Meta call.

The fake fetcher answers Graph API URLs by path, records every call, and can be told to fail if called at all."""

from __future__ import annotations

import json
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.ig_hashtag import IgHashtagAdapter, LocalBuzzSink, load_hashtags
from discovery.cli import main
from discovery.config import SourceConfig, load_city
from discovery.fetch import Response
from discovery.models import SourceType
from discovery.optout import OptOutList
from discovery.store import Store

from conftest import NAIROBI

NOW = datetime(2026, 12, 9, 9, 0, tzinfo=NAIROBI)
TOKEN = "FAKE-HASHTAG-TOKEN-never-leak-0987654321"
ENV = {"PLANSY_IG_DISCOVERY_TOKEN": TOKEN, "PLANSY_IG_DISCOVERY_USER_ID": "17841400000000099"}
PLACE = "plc_demo_rooftop"
EVENT = "evt_demo_night"
FORBIDDEN = ("caption", "username", "owner", "permalink", "media_url", "instagram.com", "Secret caption",
             "private_person", "cdninstagram")


def media(posts: list[tuple[str, str]], after: str | None = None) -> str:
    """A made-up recent_media answer. Meta could add fields we never asked for; the adapter must ignore them."""
    data = [{"id": pid, "timestamp": ts, "caption": "Secret caption by @private_person", "username": "private_person",
             "permalink": f"https://www.instagram.com/p/{pid}/", "media_url": f"https://scontent.cdninstagram.com/{pid}.jpg"}
            for pid, ts in posts]
    body: dict = {"data": data}
    if after:
        body["paging"] = {"cursors": {"after": after}, "next": f"https://graph.facebook.com/v23.0/x?access_token={TOKEN}&after={after}"}
    return json.dumps(body)


@dataclass
class FakeFetcher:
    routes: dict[str, list[tuple[int, str, dict[str, str]]]] = field(default_factory=dict)
    calls: list[tuple[str, dict[str, str]]] = field(default_factory=list)
    fail_if_called: bool = False

    def add(self, part: str, body: str, status: int = 200, headers: dict[str, str] | None = None) -> None:
        self.routes.setdefault(part, []).append((status, body, headers or {}))

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        if self.fail_if_called:
            raise AssertionError(f"no request may be made, got {url}")
        self.calls.append((url, dict(headers or {})))
        for part, answers in self.routes.items():
            if part in url:
                status, body, hdrs = answers.pop(0) if len(answers) > 1 else answers[0]
                return Response(url=url, status=status, text=body, content_type="application/json", final_url=url, headers=hdrs)
        return Response(url=url, status=404, text="{}", final_url=url)


def hashtag_list(tmp_path: Path, lines: list[str]) -> Path:
    p = tmp_path / "tags.txt"
    p.write_text("# made-up list\n" + "\n".join(lines) + "\n")
    return p


def make_source(tmp_path: Path, lines: list[str] | None = None, **opts) -> SourceConfig:
    lines = lines if lines is not None else [f"demorooftop | place | {PLACE} | Demo Rooftop Bar",
                                             f"#demonight | event | {EVENT} | Demo Night"]
    enabled = opts.pop("enabled", True)
    options = {"app_verified": True, "hashtags_file": str(hashtag_list(tmp_path, lines)),
               "state_file": str(tmp_path / "state.json"), "max_pages_per_tag": 3}
    options.update(opts)
    return SourceConfig(id="ig:hashtag", adapter="ig_hashtag", source_type=SourceType.CURATED_SOCIAL,
                        licence="instagram-hashtag-search-counts", enabled=enabled, options=options)


def make_store(tmp_path: Path, items: dict[str, str] | None = None) -> Store:
    store = Store(str(tmp_path / "d.db"))
    src = SourceConfig(id="ig:hashtag", adapter="ig_hashtag", source_type=SourceType.CURATED_SOCIAL,
                       licence="instagram-hashtag-search-counts")
    store.ensure_sources(replace(load_city("nairobi"), sources=[src]), NOW)
    for iid, kind in (items or {PLACE: "place", EVENT: "event"}).items():
        store.db.execute(
            """insert into discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload,
                 first_seen, last_checked, updated_at) values (?, ?, 'Demo', 'nightlife', 'open', 0.9, 'publish', 'live', '{}', ?, ?, ?)""",
            (iid, kind, NOW.isoformat(), NOW.isoformat(), NOW.isoformat()))
    store.db.commit()
    return store


def run(src, fetcher, tmp_path, monkeypatch, store=None, env=ENV, optout=None, now=NOW, dry_run=False):
    for k in ENV:
        monkeypatch.delenv(k, raising=False)
    for k, v in (env or {}).items():
        monkeypatch.setenv(k, v)
    store = store or make_store(tmp_path)
    ctx = AdapterContext(city=load_city("nairobi"), fetcher=fetcher, optout=optout or OptOutList(), now=now, data_dir=tmp_path)
    adapter = REGISTRY["ig_hashtag"](src, ctx)
    assert isinstance(adapter, IgHashtagAdapter)
    return adapter.count(LocalBuzzSink(store), dry_run=dry_run), store


def rows(store: Store) -> list[dict]:
    return [dict(r) for r in store.db.execute("select * from discovery_buzz_observations order by kind, day").fetchall()]


def standard_fetcher() -> FakeFetcher:
    f = FakeFetcher()
    f.add("q=demorooftop", json.dumps({"data": [{"id": "17843000000000001"}]}))
    f.add("q=demonight", json.dumps({"data": [{"id": "17843000000000002"}]}))
    # Rooftop: two pages. 06:10 UTC on 9 Dec = 09:10 Nairobi; 22:30 UTC on 8 Dec = 01:30 on 9 Dec in Nairobi;
    # 19:00 UTC on 8 Dec = 22:00 on 8 Dec in Nairobi.
    f.add("17843000000000001/recent_media", media([("1801", "2026-12-09T05:10:00+0000"), ("1802", "2026-12-08T22:30:00+0000")], after="CUR1"))
    f.add("17843000000000001/recent_media", media([("1803", "2026-12-08T19:00:00+0000")]))
    f.add("17843000000000002/recent_media", media([("1901", "2026-12-09T04:00:00+0000")]))
    return f


# ---------------------------------------------------------------- switched off: no request at all


@pytest.mark.parametrize("case", ["as_shipped", "enabled_only", "verified_only", "no_token", "paused_source", "dry_run"])
def test_no_request_when_any_switch_is_off(case, tmp_path, monkeypatch):
    f = FakeFetcher(fail_if_called=True)
    store = make_store(tmp_path)
    env = ENV
    kw = {}
    if case == "as_shipped":
        src = next(s for s in load_city("nairobi").sources if s.id == "ig:hashtag")
        assert src.enabled is False and src.options["app_verified"] is False
        src = replace(src, options={**src.options, "state_file": str(tmp_path / "state.json")})
    elif case == "enabled_only":
        src = make_source(tmp_path, app_verified=False)
    elif case == "verified_only":
        src = make_source(tmp_path, enabled=False)
    elif case == "no_token":
        src, env = make_source(tmp_path), {}
    elif case == "paused_source":
        src = make_source(tmp_path)
        store.db.execute("update discovery_sources set opted_out = true where id = 'ig:hashtag'")
    else:
        src, kw = make_source(tmp_path), {"dry_run": True}
    rep, _ = run(src, f, tmp_path, monkeypatch, store=store, env=env, **kw)
    assert f.calls == []
    assert rep.status in ("skipped", "dry_run") and not rep.failed
    assert any("skipped" in ln or "dry run" in ln for ln in rep.lines), rep.lines
    assert "Nothing was called" in " ".join(rep.lines)
    assert rows(store) == [] and not (tmp_path / "state.json").exists()


def test_cli_as_shipped_prints_skipped_and_exits_zero(tmp_path, capsys, monkeypatch):
    for k in ENV:
        monkeypatch.setenv(k, ENV[k])  # even with a token present, the shipped switches stop it
    code = main(["ig-hashtags", "--city", "nairobi", "--db", str(tmp_path / "d.db"), "--now", NOW.isoformat()])
    out = capsys.readouterr().out
    assert code == 0
    assert "skipped: switched off (enabled = false)" in out
    assert TOKEN not in out


def test_the_pipeline_and_the_tick_never_read_it(tmp_path):
    from discovery.schedule import NOT_CRAWLED

    assert "ig_hashtag" in NOT_CRAWLED
    ctx = AdapterContext(city=load_city("nairobi"), fetcher=FakeFetcher(fail_if_called=True), optout=OptOutList(),
                         now=NOW, data_dir=tmp_path)
    res = REGISTRY["ig_hashtag"](make_source(tmp_path), ctx).collect()
    assert res.items == [] and res.errors == []


# ---------------------------------------------------------------- counting


def test_recorded_answer_becomes_per_day_counts_with_nothing_personal(tmp_path, monkeypatch):
    f = standard_fetcher()
    rep, store = run(make_source(tmp_path), f, tmp_path, monkeypatch)
    assert rep.status == "ok", rep.lines
    got = [(r["kind"], r["item_id"], r["day"], r["mentions"]) for r in rows(store)]
    assert got == [("event", EVENT, "2026-12-09", 1),
                   ("place", PLACE, "2026-12-08", 1), ("place", PLACE, "2026-12-09", 2)]
    for r in rows(store):
        assert r["source_id"] == "ig:hashtag" and r["family"] == "instagram" and r["channel"] == "hashtag"
        assert r["voice_key"] == "*" and r["fetched_at"] == NOW.astimezone(timezone.utc).isoformat()
    place9 = next(r for r in rows(store) if r["item_id"] == PLACE and r["day"] == "2026-12-09")
    assert place9["observed_at"].startswith("2026-12-09T05:10:00")
    # Smallest field set, token in the header only, paging by cursor, never Meta's next URL.
    for url, headers in f.calls:
        assert TOKEN not in url and headers["Authorization"] == f"Bearer {TOKEN}"
        assert "access_token" not in url
    media_urls = [u for u, _ in f.calls if "recent_media" in u]
    assert all("fields=id,timestamp&" in u for u in media_urls)
    assert any("after=CUR1" in u for u in media_urls)
    # Nothing personal or per post in the rows, the state file or the report lines.
    state = (tmp_path / "state.json").read_text()
    dump = json.dumps(rows(store)) + state + "\n".join(rep.lines)
    for needle in FORBIDDEN + (TOKEN,):
        assert needle not in dump, needle
    s = json.loads(state)
    assert set(s) == {"ids", "used", "items"}
    assert s["ids"] == {"demorooftop": "17843000000000001", "demonight": "17843000000000002"}


def test_same_posts_read_twice_are_counted_once(tmp_path, monkeypatch):
    store = make_store(tmp_path)
    src = make_source(tmp_path)
    run(src, standard_fetcher(), tmp_path, monkeypatch, store=store)
    first = [(r["item_id"], r["day"], r["mentions"]) for r in rows(store)]
    f2 = standard_fetcher()
    rep, _ = run(src, f2, tmp_path, monkeypatch, store=store, now=NOW + timedelta(hours=2))
    assert [(r["item_id"], r["day"], r["mentions"]) for r in rows(store)] == first
    assert rep.new_posts == 0
    assert not any("ig_hashtag_search" in u for u, _ in f2.calls)  # hashtag ids are cached
    # A third run with one new post on 9 Dec raises the day total by one, not by the page.
    f3 = standard_fetcher()
    f3.routes["17843000000000002/recent_media"] = [(200, media([("1901", "2026-12-09T04:00:00+0000"), ("1902", "2026-12-09T06:00:00+0000")]), {})]
    run(src, f3, tmp_path, monkeypatch, store=store, now=NOW + timedelta(hours=4))
    ev = [r["mentions"] for r in rows(store) if r["item_id"] == EVENT]
    assert ev == [2]


def test_a_hashtag_with_no_known_place_or_event_writes_nothing(tmp_path, monkeypatch):
    f = standard_fetcher()
    src = make_source(tmp_path, [f"demorooftop | place | plc_not_in_store | Nowhere Bar", "nightlife | area | x | Westlands",
                                 "🍸 | place | plc_x | Emoji"])
    rep, store = run(src, f, tmp_path, monkeypatch)
    assert f.calls == [] and rows(store) == []
    text = "\n".join(rep.lines)
    assert "not a known place or event" in text and "kind must be place or event" in text and "not a plain hashtag" in text


# ---------------------------------------------------------------- the 30-hashtag limit


def test_31st_different_hashtag_in_7_days_is_not_called_even_after_restart(tmp_path, monkeypatch):
    items = {f"plc_{i}": "place" for i in range(31)}
    store = make_store(tmp_path, items)
    lines = [f"tag{i} | place | plc_{i} | Demo {i}" for i in range(31)]
    f = FakeFetcher()
    for i in range(31):
        f.add(f"q=tag{i}&", json.dumps({"data": [{"id": f"1784300000000{i:04d}"}]}))
        f.add(f"1784300000000{i:04d}/recent_media", media([]))
    # First run: 20 tags only (a run cap), then the process stops.
    src = make_source(tmp_path, lines[:20])
    run(src, f, tmp_path, monkeypatch, store=store)
    assert len([u for u, _ in f.calls if "ig_hashtag_search" in u]) == 20
    # Restart a day later with all 31 listed: only 10 more are called; the 31st is refused before any call.
    f.calls.clear()
    src = make_source(tmp_path, lines)
    rep, _ = run(src, f, tmp_path, monkeypatch, store=store, now=NOW + timedelta(days=1))
    searched = {u.split("q=")[1].split("&")[0] for u, _ in f.calls if "ig_hashtag_search" in u}
    assert len(searched) == 10 and "tag30" not in searched
    assert not any("q=tag30&" in u for u, _ in f.calls)
    assert "#tag30 not called: 30 different hashtags already used in 7 days (limit 30)" in "\n".join(rep.lines)
    # Already-used tags are still read (no new slot).
    assert any("17843000000000000/recent_media" in u for u, _ in f.calls)
    # A further restart 6 days 23 hours after the first run, only the 31st listed: still refused.
    f.calls.clear()
    rep, _ = run(make_source(tmp_path, lines[30:]), f, tmp_path, monkeypatch, store=store,
                 now=NOW + timedelta(days=6, hours=23))
    assert f.calls == []
    # Eight days after the first run the first 20 slots are free again, so the 31st may be called.
    run(make_source(tmp_path, lines[30:]), f, tmp_path, monkeypatch, store=store, now=NOW + timedelta(days=8, hours=1))
    assert any("q=tag30&" in u for u, _ in f.calls)


def test_the_limit_cannot_be_raised_above_30(tmp_path, monkeypatch):
    items = {f"plc_{i}": "place" for i in range(32)}
    store = make_store(tmp_path, items)
    f = FakeFetcher()
    f.add("ig_hashtag_search", json.dumps({"data": [{"id": "17843000000000001"}]}))
    f.add("recent_media", media([]))
    src = make_source(tmp_path, [f"tag{i} | place | plc_{i} | Demo {i}" for i in range(32)], unique_hashtags_per_7_days=100,
                      max_calls_per_run=1000)
    run(src, f, tmp_path, monkeypatch, store=store)
    assert len(json.loads((tmp_path / "state.json").read_text())["used"]) == 30


def test_unreadable_state_file_means_no_call(tmp_path, monkeypatch):
    (tmp_path / "state.json").write_text("{not json")
    f = FakeFetcher(fail_if_called=True)
    rep, _ = run(make_source(tmp_path), f, tmp_path, monkeypatch)
    assert f.calls == [] and rep.failed and rep.status == "stopped"


# ---------------------------------------------------------------- stops


def _stop_case(tmp_path, monkeypatch, status: int, body: str, headers: dict[str, str] | None = None):
    f = FakeFetcher()
    f.add("ig_hashtag_search", body, status=status, headers=headers)
    f.add("recent_media", media([]))
    rep, store = run(make_source(tmp_path), f, tmp_path, monkeypatch)
    text = "\n".join(rep.lines) + json.dumps(rep.as_dict())
    assert TOKEN not in text
    for url, _ in f.calls:
        assert TOKEN not in url
    return rep, f, store


def test_usage_at_90_percent_stops_the_run(tmp_path, monkeypatch):
    rep, f, _ = _stop_case(tmp_path, monkeypatch, 200, json.dumps({"data": [{"id": "17843000000000001"}]}),
                           {"x-app-usage": json.dumps({"call_count": 91, "total_time": 10, "total_cputime": 5})})
    assert rep.status == "stopped" and not rep.failed and len(f.calls) == 1
    assert "stopped: rate limit (x-app-usage call_count at 91% (stop at 90%))" in "\n".join(rep.lines)
    # The id that came back is kept, so the slot is not wasted next time.
    assert json.loads((tmp_path / "state.json").read_text())["ids"] == {"demorooftop": "17843000000000001"}


def test_http_429_stops_the_run(tmp_path, monkeypatch):
    rep, f, store = _stop_case(tmp_path, monkeypatch, 429, "{}")
    assert rep.status == "stopped" and len(f.calls) == 1 and rows(store) == []
    assert "rate limit (HTTP 429)" in "\n".join(rep.lines)


def test_meta_rate_code_stops_the_run(tmp_path, monkeypatch):
    rep, f, _ = _stop_case(tmp_path, monkeypatch, 400, json.dumps({"error": {"code": 4, "message": "Application request limit reached"}}))
    assert rep.status == "stopped" and len(f.calls) == 1


def test_expired_token_stops_the_run_and_never_logs_it(tmp_path, monkeypatch):
    body = json.dumps({"error": {"code": 190, "error_subcode": 463,
                                 "message": f"Error validating access token: Session has expired. token={TOKEN}"}})
    rep, f, _ = _stop_case(tmp_path, monkeypatch, 400, body)
    assert rep.status == "stopped" and rep.failed and len(f.calls) == 1
    assert "token was refused or has expired" in "\n".join(rep.lines)


def test_a_sensitive_hashtag_error_skips_that_tag_only(tmp_path, monkeypatch):
    f = standard_fetcher()
    f.routes["q=demorooftop"] = [(400, json.dumps({"error": {"code": 100, "message": "generic"}}), {})]
    rep, store = run(make_source(tmp_path), f, tmp_path, monkeypatch)
    assert rep.status == "ok"
    assert [r["item_id"] for r in rows(store)] == [EVENT]


def test_fetch_error_text_with_the_token_is_cleaned(tmp_path, monkeypatch):
    from discovery.fetch import FetchError

    class Boom(FakeFetcher):
        def get(self, url, headers=None):
            self.calls.append((url, dict(headers or {})))
            raise FetchError(f"connection reset while sending Bearer {TOKEN}")

    f = Boom()
    rep, _ = run(make_source(tmp_path), f, tmp_path, monkeypatch)
    assert TOKEN not in "\n".join(rep.lines) and "***" in "\n".join(rep.lines)


# ---------------------------------------------------------------- takedown: purge and opt-out


def test_purge_source_removes_every_row_and_stops_the_next_run(tmp_path, monkeypatch):
    rep, store = run(make_source(tmp_path), standard_fetcher(), tmp_path, monkeypatch)
    assert len(rows(store)) == 3
    store.purge_source("ig:hashtag", NOW, "Meta asked us to delete the data")
    assert rows(store) == []
    f = FakeFetcher(fail_if_called=True)
    rep, _ = run(make_source(tmp_path), f, tmp_path, monkeypatch, store=store, now=NOW + timedelta(hours=1))
    assert rep.status == "skipped" and "purged or opted out" in "\n".join(rep.lines)


def test_venue_on_the_optout_list_is_not_searched(tmp_path, monkeypatch):
    opt = OptOutList()
    opt.add("venues", "Demo Rooftop Bar")
    f = standard_fetcher()
    rep, store = run(make_source(tmp_path), f, tmp_path, monkeypatch, optout=opt)
    assert not any("demorooftop" in u or "17843000000000001" in u for u, _ in f.calls)
    assert [r["item_id"] for r in rows(store)] == [EVENT]
    assert "#demorooftop not searched: its place is on the opt-out list" in "\n".join(rep.lines)


def test_taken_down_item_is_not_searched(tmp_path, monkeypatch):
    store = make_store(tmp_path)
    store.db.execute("update discovery_items set visibility = 'taken_down' where id = ?", (EVENT,))
    f = standard_fetcher()
    rep, _ = run(make_source(tmp_path), f, tmp_path, monkeypatch, store=store)
    assert not any("demonight" in u for u, _ in f.calls)
    assert [r["item_id"] for r in rows(store)] == [PLACE, PLACE]


def test_list_parser_reads_hash_prefixed_tags_and_comments(tmp_path):
    p = hashtag_list(tmp_path, ["# a comment", f"#DemoRooftop | place | {PLACE} | Demo Rooftop Bar  # trailing note",
                                f"demorooftop | place | {PLACE} | again"])
    entries, problems = load_hashtags(p)
    assert [(e.tag, e.kind, e.item_id, e.name) for e in entries] == [("demorooftop", "place", PLACE, "Demo Rooftop Bar")]
    assert problems and "listed twice" in problems[0]


def test_shipped_hashtag_list_has_no_entries():
    p = Path(__file__).resolve().parents[1] / "config" / "seeds" / "nairobi-ig-hashtags.txt"
    entries, problems = load_hashtags(p)
    assert entries == [] and problems == []
