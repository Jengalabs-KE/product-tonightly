"""venue_events: venues' own event pages (pdvev). Offline: fictional venues on .example hosts, saved pages.

Every request must go through PoliteFetcher; Crawlee only runs the queue."""

from __future__ import annotations

import json
import re
import sys
from datetime import timedelta
from pathlib import Path

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.venue_events import VenueEventsAdapter, parse_seed_line
from discovery.config import CONFIG_DIR, PACKAGE_ROOT, load_city
from discovery.fetch import PoliteFetcher, fixture_transport
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.pipeline import run
from discovery.store import Store

ROOT = Path(__file__).parent / "fixtures" / "venue_events"
SID = "venue_events:nairobi"


class Counting:
    """The fixture transport, counting every URL asked of it."""

    def __init__(self):
        self.inner = fixture_transport(ROOT)
        self.urls: list[str] = []

    def __call__(self, url, headers, timeout):
        assert headers.get("User-Agent", "").startswith("PlansyDiscoveryBot/"), "an honest user agent on every request"
        self.urls.append(url)
        return self.inner(url, headers, timeout)

    def pages(self) -> list[str]:
        return [u for u in self.urls if not u.endswith("/robots.txt")]


def make(now, seeds=None, **options):
    city = load_city("nairobi", ROOT / "config")
    src = city.source(SID)
    if seeds is not None:
        src.options.pop("seeds_file", None)
        src.options["seeds"] = seeds
    src.options.update(options)
    optout = OptOutList.load(ROOT / "optout.json")
    optout.path = None
    t = Counting()
    fetcher = PoliteFetcher(transport=t, optout=optout, min_interval=0, sleep=lambda s: None)
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=ROOT)
    return city, src, ctx, t


def collect(now, seeds=None, **options):
    city, src, ctx, t = make(now, seeds, **options)
    adapter = REGISTRY[src.adapter](src, ctx)
    res = adapter.collect()
    return adapter, res, t, ctx


def line(url, venue="Fictional Venue", checked="2026-12-01", verdict="allowed"):
    return f"{url} | {venue} | checked {checked} | {verdict}"


# ---------------------------------------------------------------- the source exists and is off


def test_source_is_in_the_real_city_file_and_off():
    city = load_city("nairobi")
    src = city.source(SID)
    assert src is not None and src.adapter == "venue_events"
    assert src.enabled is False and src.onboarded is False
    assert src.options["cadence"] == "nightly"
    seeds = CONFIG_DIR.parent / src.options["seeds_file"]
    assert seeds.exists()
    assert REGISTRY["venue_events"] is VenueEventsAdapter
    assert src not in city.select("all") and city.select(SID) == []
    # Every real seed line that is not "allowed" is never fetched; no line is "allowed" without a date.
    for i, raw in enumerate(seeds.read_text().splitlines(), 1):
        s = parse_seed_line(raw, i)
        if s is not None and s.verdict == "allowed":
            assert s.checked is not None and s.venue, f"seed line {i} has no date or venue"


def test_disabled_paused_or_purged_source_makes_no_request(now):
    city, src, ctx, t = make(now)
    store = Store()
    # switched off
    src.enabled = False
    rep = run(city, SID, store=store, fetcher=ctx.fetcher, optout=ctx.optout, now=now, data_dir=ROOT, dry_run=True)
    assert t.urls == [] and rep.raw_count == 0
    # paused by staff (sources.paused in the database arrives as `stopped`)
    src.enabled = True
    rep = run(city, SID, store=store, fetcher=ctx.fetcher, optout=ctx.optout, now=now, data_dir=ROOT, dry_run=True,
              stopped={SID})
    assert t.urls == [] and any("paused" in e for e in rep.errors)
    # purged by the kill switch (a source that is known to the store, as it is once it has run)
    store.ensure_sources(city, now)
    store.purge_source(SID, now, "test kill switch")
    rep = run(city, SID, store=store, fetcher=ctx.fetcher, optout=ctx.optout, now=now, data_dir=ROOT, dry_run=True)
    assert t.urls == [] and any("purged" in e for e in rep.errors)


def test_nightly_schedule_picks_it_up_only_when_switched_on():
    from discovery.schedule import CADENCE_DAYS, NOT_CRAWLED

    city = load_city("nairobi")
    src = city.source(SID)
    assert src.adapter not in NOT_CRAWLED and src.options["cadence"] in CADENCE_DAYS
    assert src not in [s for s in city.sources if s.enabled]


# ---------------------------------------------------------------- seed verdicts


def test_seed_line_without_allowed_verdict_is_never_fetched(now):
    adapter, res, t, _ = collect(now)  # the fixture seed file: one allowed, three not
    asked_hosts = {re.sub(r"^https://([^/]+)/.*$", r"\1", u) for u in t.urls}
    assert asked_hosts == {"kibanda-hall.example", "tickets-fictional.example"} or asked_hosts == {"kibanda-hall.example"}
    skipped = dict(adapter.skipped)
    assert "refused" in skipped["https://nyota-yard.example/events"]
    assert "ask-founder" in skipped["https://pembe-deck.example/events"]
    assert "no date" in skipped["https://jua-terrace.example/events"]


@pytest.mark.parametrize("seed_line, why", [
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2026-12-01 | refused", "refused"),
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2026-12-01 | unclear", "unclear"),
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2026-12-01 | Allowed?", "allowed?"),
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2026-12-01", "missing"),
    ("https://kibanda-hall.example/events | Kibanda Hall | | allowed", "no date"),
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2027-01-01 | allowed", "future"),
    ("https://kibanda-hall.example/events | Kibanda Hall | checked 2024-01-01 | allowed", "check again"),
    ("https://kibanda-hall.example/events | | checked 2026-12-01 | allowed", "no venue"),
    ("ftp://kibanda-hall.example/events | Kibanda Hall | checked 2026-12-01 | allowed", "http"),
    ("https://kibanda-hall.example/events", "no venue"),
])
def test_each_unclear_line_is_skipped_with_its_reason(now, seed_line, why):
    adapter, res, t, _ = collect(now, seeds=[seed_line])
    assert t.urls == [] and res.items == []
    assert len(adapter.skipped) == 1 and why in adapter.skipped[0][1].lower()


# ---------------------------------------------------------------- robots.txt


def test_robots_disallow_means_the_page_is_not_fetched(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://closed-door.example/events")])
    assert t.urls == ["https://closed-door.example/robots.txt"]
    assert res.items == [] and any("robots.txt" in e for e in res.errors)


def test_unreadable_robots_means_nothing_is_fetched(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://broken-robots.example/events")])
    assert t.urls == ["https://broken-robots.example/robots.txt"]
    assert res.items == [] and any("robots.txt" in e for e in res.errors)


# ---------------------------------------------------------------- pushback stops the host, no retry


@pytest.mark.parametrize("host", ["b401.example", "b403.example", "captcha.example", "login.example"])
def test_pushback_on_the_seed_stops_the_host_with_no_retry(now, host):
    adapter, res, t, ctx = collect(now, seeds=[line(f"https://{host}/events")])
    assert t.pages() == [f"https://{host}/events"]  # asked once; never again, never the login page
    assert host in adapter.stopped_hosts and res.items == []
    assert any("stopped" in e for e in res.errors)


def test_429_on_an_event_page_stops_the_rest_of_that_host(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://b429.example/events")])
    assert t.pages() == ["https://b429.example/events", "https://b429.example/events/first"]
    assert "b429.example" in adapter.stopped_hosts


def test_crawlee_is_set_up_with_no_retries_sessions_proxies_or_own_robots(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://kibanda-hall.example/events")])
    c = adapter.crawler
    assert c._max_request_retries == 0
    assert c._retry_on_blocked is False
    assert c._use_session_pool is False
    assert c._proxy_configuration is None
    assert c._respect_robots_txt_file is False
    assert c._max_crawl_depth == 1
    assert type(c._http_client).__name__ == "NoFetchHttpClient"
    from crawlee.storage_clients import MemoryStorageClient

    assert isinstance(c._service_locator.get_storage_client(), MemoryStorageClient)


# ---------------------------------------------------------------- every request through our fetcher


def test_every_request_goes_through_the_polite_fetcher(now, monkeypatch, tmp_path):
    import impit
    from crawlee.http_clients import ImpitHttpClient

    def refuse(*a, **k):
        raise AssertionError("Crawlee tried to make its own request")

    monkeypatch.setattr(ImpitHttpClient, "__init__", refuse)
    for name in ("get", "post", "Client", "AsyncClient"):
        if hasattr(impit, name):
            monkeypatch.setattr(impit, name, refuse)
    monkeypatch.chdir(tmp_path)
    adapter, res, t, ctx = collect(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")])
    assert res.items, res.errors
    # each transport call is one logged fetcher request, and the fetcher logged nothing it did not ask
    assert [entry.split(" ")[1] for entry in ctx.fetcher.log] == t.urls
    assert "https://kibanda-hall.example/robots.txt" == t.urls[0]
    assert list(tmp_path.iterdir()) == []  # Crawlee wrote nothing to disk
    assert not (ROOT / "storage").exists()


def test_follows_only_same_host_event_links_up_to_the_cap(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")],
                                 max_pages_per_venue=10)
    pages = set(t.pages())
    assert pages == {
        "https://kibanda-hall.example/events",
        "https://kibanda-hall.example/events/poetry-slam",
        "https://kibanda-hall.example/events/mpesa-night",
        "https://kibanda-hall.example/calendar.ics",
    }
    # not followed: /about, the login page, another venue's host, Instagram, mailto and tel links
    adapter, res, t, _ = collect(now, seeds=[line("https://capped.example/events")], max_pages_per_venue=2)
    assert t.pages() == ["https://capped.example/events", "https://capped.example/events/first"]
    adapter, res, t, _ = collect(now, seeds=[line("https://capped.example/events")], max_pages=2,
                                 max_pages_per_venue=10)
    assert len(t.pages()) == 2


def test_a_retry_within_the_hour_reads_the_event_pages_and_not_the_seed_again(now):
    """The seed is asked for once an hour; a run that was cut off after it goes on with the links it named."""
    store = Store()
    seen = []
    for cap in (1, 5):
        city, src, ctx, t = make(now, [line("https://capped.example/events")], max_pages=cap)
        store.ensure_sources(city, now)
        ctx.pages = PageStates(store)
        ctx.fetcher.reads = store.page_reads(lambda: now)
        REGISTRY[src.adapter](src, ctx).collect()
        seen.append(t.pages())
    assert seen[0] == ["https://capped.example/events"]
    assert seen[1] and "https://capped.example/events" not in seen[1]
    assert all(u.startswith("https://capped.example/events/") for u in seen[1])


# ---------------------------------------------------------------- records


def _items(now):
    adapter, res, t, _ = collect(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")],
                                 max_pages_per_venue=10)
    return {i.fields["title"]: i for i in res.items}


def test_every_record_carries_provenance(now):
    items = _items(now)
    assert set(items) == {"Rhumba Night at Kibanda", "Kibanda Poetry Slam", "Kibanda Afro House Night", "Kibanda Pub Quiz"}
    for it in items.values():
        assert it.source == SID
        assert it.url.startswith("https://kibanda-hall.example/")
        assert it.licence == "venue-own-page-facts"
        assert it.fetched_at == now
        assert it.fields["event_url"] == it.url
        assert it.fields["ticket_url"]
        assert it.fields["start"] is not None and it.fields["venue_name"]
    poetry = items["Kibanda Poetry Slam"]
    assert poetry.fields["ticket_url"] == "https://tickets-fictional.example/poetry-slam"  # organiser's ticket page
    assert poetry.fields["price_min"] == 500 and poetry.fields["currency"] == "KES"
    assert poetry.fields["organiser"] == "Kibanda Arts Collective"


PERSONAL = re.compile(r"Asha|Baraka|Juma|Madeup|0712|712345678|0722|mail\.example|\.jpg", re.I)


def test_no_person_phone_email_or_photo_is_kept(now):
    items = _items(now)
    for it in items.values():
        assert "performers" not in it.fields
        assert "image" not in it.fields
        dumped = json.dumps({k: v for k, v in it.fields.items() if k != "_text"}, default=str)
        assert not PERSONAL.search(dumped), dumped
        assert not PERSONAL.search(it.fields.get("_text") or "") or "[phone removed]" in it.fields["_text"]
        assert "@" not in (it.fields.get("_text") or "").replace("[email removed]", "")
    rhumba = items["Rhumba Night at Kibanda"]
    assert "organiser" not in rhumba.fields  # a Person organiser is never kept
    assert rhumba.fields["ticket_url"] == rhumba.url  # tel: is not a payment route; the event page is kept
    assert "payment_route_dropped" in rhumba.flags
    assert "personal_mpesa" in rhumba.flags  # the always-human rule still sees it
    mpesa = items["Kibanda Afro House Night"]
    assert "wa.me" not in mpesa.fields["ticket_url"] and "payment_route_dropped" in mpesa.flags
    quiz = items["Kibanda Pub Quiz"]
    assert "organiser" not in quiz.fields  # the calendar's CN may be a person


def test_saved_records_hold_nothing_personal(now):
    city, src, ctx, t = make(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")],
                             max_pages_per_venue=10)
    store = Store()
    rep = run(city, SID, store=store, fetcher=ctx.fetcher, optout=ctx.optout, now=now, data_dir=ROOT,
              dry_run=False, link_check=False)
    assert rep.rows
    for table in ("discovery_items", "discovery_item_sources"):
        try:
            rows = store.db.execute(f"select * from {table}").fetchall()
        except Exception:  # noqa: BLE001 (table name differs in this store)
            continue
        text = json.dumps([list(r) for r in rows], default=str)
        assert not PERSONAL.search(text), table
    from discovery.pii import scan

    assert not scan(store.db).findings


# ---------------------------------------------------------------- takedown and kill switch


def _saved_run(now, store, optout_path):
    city, src, ctx, t = make(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")],
                             max_pages_per_venue=10)
    ctx.optout.path = optout_path
    store.load_optouts_into(ctx.optout)
    return run(city, SID, store=store, fetcher=ctx.fetcher, optout=ctx.optout, now=now, data_dir=ROOT,
               dry_run=False, link_check=False), ctx, t


def test_takedown_hides_an_item_and_it_stays_down(now, tmp_path):
    store = Store()
    rep, ctx, _ = _saved_run(now, store, tmp_path / "optout.json")
    poetry = [r for r in rep.rows if r.title == "Kibanda Poetry Slam"][0]
    res = store.takedown(ctx.optout, now, reason="venue asked", requested_by="venue",
                         url="https://kibanda-hall.example/events/poetry-slam")
    assert res.items_hidden >= 1
    assert store.get(poetry.id)["visibility"] == "taken_down"
    assert (res.completed_at - res.requested_at) < timedelta(hours=24)
    optout = OptOutList.load(tmp_path / "optout.json")
    again, _, t = _saved_run(now + timedelta(days=1), store, tmp_path / "optout.json")
    assert all(r.title != "Kibanda Poetry Slam" for r in again.rows)
    assert "https://kibanda-hall.example/events/poetry-slam" not in t.urls  # never fetched again
    assert store.get(poetry.id)["visibility"] == "taken_down"
    assert optout.url_blocked("https://kibanda-hall.example/events/poetry-slam")


def test_takedown_of_the_whole_venue_domain(now, tmp_path):
    store = Store()
    rep, ctx, _ = _saved_run(now, store, tmp_path / "optout.json")
    res = store.takedown(ctx.optout, now, reason="venue opted out", requested_by="venue", domain="kibanda-hall.example")
    assert res.items_hidden == len(rep.rows)
    again, _, t = _saved_run(now + timedelta(days=1), store, tmp_path / "optout.json")
    assert t.urls == [] and again.rows == []


def test_purge_source_removes_it_and_it_does_not_come_back(now, tmp_path):
    store = Store()
    rep, _, _ = _saved_run(now, store, tmp_path / "optout.json")
    ids = [r.id for r in rep.rows]
    res = store.purge_source(SID, now, "kill switch test")
    assert res.items_hidden == len(ids)
    assert all(store.get(i)["visibility"] == "taken_down" for i in ids)
    again, _, t = _saved_run(now + timedelta(days=1), store, tmp_path / "optout.json")
    assert t.urls == [] and again.rows == [] and any("purged" in e for e in again.errors)


# ---------------------------------------------------------------- its own job


def test_cli_runs_this_source_alone(now, capsys):
    from discovery.cli import main

    code = main(["run", "--source", SID, "--fixtures", str(ROOT), "--dry-run", "--no-link-check",
                 "--now", now.isoformat(), "--json"])
    out = json.loads(capsys.readouterr().out)
    assert out["sources"] == [SID]
    assert code == 0


# ---------------------------------------------------------------- no stealth or impersonation wired in

FORBIDDEN_LOCK = ("patchright", "playwright-stealth", "camoufox", "curl-cffi", "browserforge",
                  "apify-fingerprint-datapoints", "playwright", "crawl4ai")
FORBIDDEN_IMPORT = ("impit", "browserforge", "apify_fingerprint_datapoints", "playwright", "patchright", "camoufox",
                    "curl_cffi", "crawl4ai", "playwright_stealth")


def test_no_stealth_or_impersonation_package_in_the_lock():
    lock = (Path(__file__).parents[1] / "uv.lock").read_text()  # this project's own lock: the one with Crawlee
    names = set(re.findall(r'^name = "([^"]+)"', lock, re.M))
    for bad in FORBIDDEN_LOCK:
        assert bad not in names, f"{bad} is in uv.lock"
    crawlee_block = re.search(r'\[\[package\]\]\nname = "crawlee"\n(.*?)(?=\n\[\[package\]\])', lock, re.S).group(1)
    assert 'version = "1.11.5"' in crawlee_block
    deps = re.search(r'{ name = "crawlee"[^}]*}', lock)
    assert deps and "extra" not in deps.group(0), "crawlee is installed with no extras"


def test_our_code_imports_no_stealth_or_impersonation_package():
    src = PACKAGE_ROOT / "src" / "discovery"
    for path in src.rglob("*.py"):
        text = path.read_text()
        for mod in FORBIDDEN_IMPORT:
            if (path.name, mod) == ("render.py", "playwright"):
                continue  # discovery's own allow-listed page renderer; its list is empty (test_clearance)
            assert not re.search(rf"^\s*(?:from|import)\s+{mod}\b", text, re.M), f"{path.name} imports {mod}"
        for name in ("ImpitHttpClient", "HttpxHttpClient", "CurlImpersonateHttpClient", "fingerprint_suite",
                     "PlaywrightCrawler", "ProxyConfiguration"):
            assert name not in text, f"{path.name} uses {name}"


def test_running_the_source_loads_no_fingerprint_or_browser_module(now):
    collect(now, seeds=[line("https://kibanda-hall.example/events", "Kibanda Hall")])
    for mod in ("browserforge", "apify_fingerprint_datapoints", "playwright", "camoufox", "curl_cffi",
                "crawlee.fingerprint_suite._browserforge_adapter", "crawlee.http_clients._curl_impersonate",
                "crawlee.http_clients._httpx"):
        assert mod not in sys.modules, f"{mod} was imported"
    from crawlee._utils import public_suffix as ps

    assert "_rules" in ps.public_suffix_list.__dict__  # pinned to the bundled list: never downloaded
