"""B26b-lite (plan/10 section 12): change checks, per-site parsers, zero-spend caps, no model without a key,
the browser allow-list and the top-300 re-check. All offline on fixtures; Postgres parts when a test
database is set (rolled back after each test)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.budget import BudgetedFetcher, BudgetSpent, CompanyBudget, SourceBudget, month_start
from discovery.config import load_city
from discovery.extract import MODEL_KEY_ENV, Extractor, StubProvider, provider_from_env
from discovery.fetch import PoliteFetcher, Response, fixture_transport
from discovery.optout import OptOutList
from discovery.pages import PageStates, content_hash, recheck_key, url_key
from discovery.render import BrowserNotAllowed, BrowserPolicy
from discovery.schedule import page_totals, render_night
from discovery.store import Store
from discovery.toprecheck import TOP_LIMIT, is_due, run_top_recheck, select_top

from conftest import NAIROBI, NOW, PG_URL
from test_store_freshness_takedown import full_run

ROOT = Path(__file__).resolve().parents[1]
B26LITE = Path(__file__).parent / "fixtures" / "ticketing_b26lite"
TICKETING = Path(__file__).parent / "fixtures" / "ticketing"
NIGHT = datetime(2026, 12, 3, 1, 0, tzinfo=NAIROBI)

# A made-up permission record (test data only): a ticket source with none is refused (plan/18 2c).
PERMIT = 'permission = { by = "test fixture", date = "2026-12-01", kept_at = "tests", kind = "site_consent" }'
SOURCES = """
[[sources]]
id = "ticketing:tsasa"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
PERMIT
site = "ticketsasa"
listing_urls = ["https://tsasa.example/events"]
include = "/events/[a-z0-9-]+$"

[[sources]]
id = "ticketing:mookh"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
PERMIT
site = "mookh"
sitemap_url = "https://mookh.example/sitemap.xml"

[[sources]]
id = "ticketing:quicket"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
PERMIT
site = "quicket"
listing_urls = ["https://quicket.example/events/kenya/"]
include = "^$"
""".replace("PERMIT", PERMIT)


@pytest.fixture
def city(tmp_path):
    base = (TICKETING / "config" / "cities" / "nairobi.toml").read_text().split("[[sources]]")[0]
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(base + SOURCES)
    return load_city("nairobi", tmp_path)


def collect(city, sid, folder=B26LITE, pages=None, extractor=None):
    optout = OptOutList()
    fetcher = PoliteFetcher(transport=fixture_transport(folder), optout=optout, min_interval=0, sleep=lambda s: None,
                            cache=False)
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=NIGHT, data_dir=folder, pages=pages,
                         extractor=extractor)
    src = city.source(sid)
    return REGISTRY[src.adapter](src, ctx).collect(), ctx


# ------------------------------------------------------------------ per-site parsers: date, time, venue, price


def test_ticketsasa_event_page_gives_date_time_venue_and_price_from_the_page_text(city):
    res, ctx = collect(city, "ticketing:tsasa")
    assert not res.errors, res.errors
    [ev] = res.items
    f = ev.fields
    assert f["title"] == "Gengetone Friday"
    assert f["start"] == datetime(2026, 12, 11, 20, 0, tzinfo=NAIROBI)  # "Fri 11 Dec 2026 08:00 PM"
    assert not f.get("all_day")  # the time was given
    assert f["venue_name"] == "Kilele Hub"
    assert (f["price_min"], f["price_max"], f["currency"]) == (1000, 1500, "KES")  # markup's 0 is a placeholder
    assert ev.evidence["price_min"] == "ticketsasa:page text"
    assert f["ticket_url"] == "https://tsasa.example/events/fx-gengetone-friday"  # never the 127.0.0.1 link
    assert "0700" not in json.dumps(f, default=str)


def test_mookh_event_page_from_the_sitemap_gives_date_time_venue_and_price(city):
    res, ctx = collect(city, "ticketing:mookh")
    [ev] = res.items
    f = ev.fields
    assert f["title"] == "Rhumba Sunday"
    assert f["start"].astimezone(NAIROBI) == datetime(2026, 12, 13, 16, 0, tzinfo=NAIROBI)
    assert f["venue_name"] == "Bustani Gardens"
    assert (f["price_min"], f["currency"]) == (2500, "KES")
    assert f["organiser"] is None  # "MOOKH" is the platform, not the organiser
    assert "/api/" not in " ".join(ctx.fetcher.log)  # robots.txt and our rule: never /api/


def test_quicket_listing_block_gives_date_time_venue_and_price(city):
    res, ctx = collect(city, "ticketing:quicket")
    [ev] = res.items
    f = ev.fields
    assert f["title"] == "Open Mic Comedy Night"
    assert f["start"].astimezone(NAIROBI) == datetime(2026, 12, 17, 19, 30, tzinfo=NAIROBI)
    assert f["venue_name"] == "Jukwaa Theatre"
    assert (f["price_min"], f["price_max"], f["currency"]) == (800, 1200, "KES")
    assert f["ticket_url"] == "https://quicket.example/events/9101-open-mic-comedy/"
    assert ctx.fetcher.log and all("quicket.example/events/kenya/" in x or "robots.txt" in x for x in ctx.fetcher.log)


def test_ticketsasa_price_ignores_scripts_footers_and_phone_numbers(city):
    from discovery.adapters.ticketing import TicketingAdapter

    res, ctx = collect(city, "ticketing:tsasa")
    a = TicketingAdapter(city.source("ticketing:tsasa"), ctx)
    html = (B26LITE / "web" / "pages" / "tsasa-gengetone.html").read_text()
    no_price = html.replace("Advance tickets KES 1,000. Gate KSh 1,500.", "Tickets at the gate.")
    [ev] = a.parse_page("https://tsasa.example/events/fx-gengetone-friday", no_price)
    assert ev.fields["price_min"] is None  # the footer's phone number and the markup's 0 are not prices


# ------------------------------------------------------------------ config: ticket sites off, zero spend


def test_default_config_has_every_ticket_site_off_and_zero_spend():
    city = load_city("nairobi", ROOT / "config")
    ticket = [s for s in city.sources if s.adapter == "ticketing"]
    assert {s.options["site"] for s in ticket} == {"ticketsasa", "mookh", "quicket"}
    assert all(not s.enabled for s in ticket)
    assert not any(s.adapter == "ticketing" for s in city.select("all"))
    assert city.select("ticketing") == [] and city.select("ticketing:mookh") == []
    assert city.zero_spend is True
    budget = city.schedule["budget"]
    assert budget["max_cost_usd"] == 0 and budget["monthly_cap_usd"] == 0
    assert all(float((s.options.get("budget") or {}).get("max_cost_usd", 0)) == 0 for s in city.sources)
    assert all(float((s.options.get("budget") or {}).get("monthly_cap_usd", 0)) == 0 for s in city.sources)
    assert city.browser_allow == []
    assert city.schedule["top_recheck"]["limit"] <= TOP_LIMIT
    # Meta sources wait for App Review: the only Instagram and Facebook adapters are the official-API ones
    # (ig_business_discovery, ig_connected, ig_hashtag, fb_*), and every source that uses one is off by default.
    meta_adapters = {k for k in REGISTRY if k.startswith(("ig_", "fb_", "tiktok_", "instagram", "facebook", "tiktok"))}
    assert all(k in {"ig_business_discovery", "ig_connected", "ig_hashtag"} or k.startswith(("fb_", "tiktok_")) for k in meta_adapters)
    assert {"fb_page_connected", "tiktok_connected"} <= meta_adapters  # both are registered
    meta_sources = [s for s in city.sources if s.adapter in meta_adapters]
    assert all(not s.enabled for s in meta_sources)
    assert all("token" not in k or k.endswith("_env") for s in meta_sources for k in s.options)  # names only


# ------------------------------------------------------------------ caps: zero by default, a source stops at its cap


def test_source_caps_default_to_zero_and_free_work_still_runs():
    b = SourceBudget.from_options({}, {})
    assert b.max_cost_micro_usd == 0 and b.month_cap_micro_usd == 0 and b.room_micro_usd() == 0
    b.check()  # nothing spent: fetching and rules (free) go on
    b.charge(1)  # any spend at all against a zero cap
    with pytest.raises(BudgetSpent, match="model budget of \\$0.00"):
        b.check()


def test_a_source_stops_when_its_monthly_cap_is_reached():
    b = SourceBudget.from_options({"max_cost_usd": 5}, {"budget": {"monthly_cap_usd": 1}})
    b.month_spent_micro_usd = 600_000
    b.check()
    assert b.room_micro_usd() == 400_000
    b.charge(400_000)

    class Inner:
        def get(self, url, headers=None):
            return Response(url=url, status=200, text="", final_url=url)

    f = BudgetedFetcher(Inner(), b)
    with pytest.raises(BudgetSpent, match="monthly cap of \\$1.00 reached"):
        f.get("https://example.org/next")
    # Already at the cap when the night starts: stopped before its first page.
    b2 = SourceBudget.from_options({"max_cost_usd": 5}, {"budget": {"monthly_cap_usd": 1}})
    b2.month_spent_micro_usd = 1_000_000
    with pytest.raises(BudgetSpent, match="monthly cap"):
        BudgetedFetcher(Inner(), b2).get("https://example.org/first")
    assert month_start(NIGHT) == datetime(2026, 12, 1, tzinfo=NAIROBI)


def test_a_zero_company_cap_allows_nothing_and_raises_no_alert():
    zero = CompanyBudget(NIGHT.date(), 0)
    assert zero.state == "ok" and not zero.allows(urgent=False) and not zero.allows(urgent=True)
    zero.spend_micro_usd = 1
    assert zero.state == "tripped"


# ------------------------------------------------------------------ no model call without a key


def test_no_provider_without_a_key_or_while_zero_spend_is_on():
    p, why = provider_from_env({})
    assert p is None and MODEL_KEY_ENV in why
    p, why = provider_from_env({MODEL_KEY_ENV: "set-by-name-only"}, zero_spend=True)
    assert p is None and "zero spend" in why
    p, _ = provider_from_env({MODEL_KEY_ENV: "set-by-name-only"}, zero_spend=False)
    assert p is None  # no paid provider is built yet


def test_the_batch_interface_sends_nothing_without_a_provider_or_with_no_room(city):
    store = Store()
    store.ensure_sources(city, NIGHT)
    src = city.source("ticketing:tsasa")
    text = "Gengetone Friday this Friday 8pm at Kilele Hub. Tickets KES 1,000 at the gate."
    # No key: the text waits in the queue; nothing is sent.
    ex = Extractor(store, None)
    assert ex.read_text(src, "https://tsasa.example/events/x", text, NIGHT) == []
    out = ex.flush(NIGHT, NAIROBI)
    assert out["waiting_for_key"] == 1 and out["submitted"] == 0
    # A provider, but zero caps: nothing new is queued and nothing is sent, urgent or not.
    stub = StubProvider()
    ex2 = Extractor(store, stub, CompanyBudget(NIGHT.date(), 0), source_room=lambda sid: 0)
    assert ex2.read_text(src, "https://tsasa.example/events/y", text + " Second page.", NIGHT) == []
    out2 = ex2.flush(NIGHT, NAIROBI)
    assert stub.seen == [] and out2["submitted"] == 0 and out2["held_by_budget"] >= 1
    assert store.db.execute("select count(*) from discovery_extractions").fetchone()[0] == 1  # only the first
    # Company money but the source's own cap is zero: held by the source cap.
    ex3 = Extractor(store, stub, CompanyBudget(NIGHT.date(), 5_000_000), source_room=lambda sid: 0)
    out3 = ex3.flush(NIGHT, NAIROBI)
    assert stub.seen == [] and out3["held_by_source_cap"] == 1


def test_pages_rules_cannot_read_are_not_sent_while_the_prefilter_says_no(city):
    store = Store()
    ex = Extractor(store, None)
    assert ex.read_text(city.source("ticketing:tsasa"), "https://tsasa.example/about", "About us. We sell tickets.", NIGHT) == []
    assert ex.counts["ticketing:tsasa"]["filtered"] == 1
    assert store.db.execute("select count(*) from discovery_extractions").fetchone()[0] == 0


# ------------------------------------------------------------------ change checks: ETag and main-text hash


def test_an_unchanged_page_is_skipped_by_etag_and_logged_unchanged(city):
    store = Store()
    first, _ = collect(city, "ticketing:tsasa", pages=PageStates(store))
    pages = PageStates(store)
    second, ctx = collect(city, "ticketing:tsasa", pages=pages)
    assert [i.fields["title"] for i in second.items] == [i.fields["title"] for i in first.items]
    assert second.items[0].fields["price_min"] == 1000  # replayed from memory, not parsed again
    c = pages.counts["ticketing:tsasa"]
    assert c["not_modified"] == 1 and c["changed"] == 0


def test_the_same_main_text_in_new_markup_is_unchanged():
    a = Response(url="u", status=200, final_url="u", text="<html><nav>Menu A</nav><main><h1>Jazz night</h1>"
                 "<p>Live jazz on the rooftop every Friday from 7pm. Tickets KES 1,000 at the door.</p></main></html>")
    b = Response(url="u", status=200, final_url="u", text="<html><nav>Menu B</nav><div class='x'><main><h1>Jazz night</h1>"
                 "<p>Live jazz on the rooftop every Friday from 7pm. Tickets KES 1,000 at the door.</p></main></div></html>")
    c = Response(url="u", status=200, final_url="u", text=a.text.replace("1,000", "1,200"))
    assert content_hash(a) == content_hash(b) and content_hash(a) != content_hash(c)


def test_the_night_report_logs_unchanged_pages():
    store = Store()
    store.db.executescript("""create table discovery_runs (source_key text, city text, trigger text, started_at text,
                              report text, cost_micro_usd integer default 0)""")
    rep = {"pages": {"fetched": 10, "not_modified": 6, "same_text": 2, "lastmod_skip": 3, "changed": 2}}
    store.db.execute("insert into discovery_runs values ('ticketing:mookh', 'nairobi', 'nightly', ?, ?, 0)",
                     (NIGHT.isoformat(), json.dumps(rep)))
    totals = page_totals(store.db, "nairobi", (NIGHT - timedelta(hours=1)).isoformat(), (NIGHT + timedelta(hours=5)).isoformat())
    assert totals["unchanged"] == 11 and totals["changed"] == 2
    assert totals["by_source"]["ticketing:mookh"]["unchanged"] == 11
    md = render_night({"city": "nairobi", "night": "2026-12-03", "found": 0, "auto_published": 0, "queued": 0, "held": 0,
                       "rejected": 0, "dropped_opt_out": 0, "errors": 0, "pages_fetched": 10, "cost_usd": 0.0,
                       "pages_unchanged": 11, "pages": totals})
    assert "11 pages unchanged" in md


# ------------------------------------------------------------------ browser allow-list


def test_no_page_is_opened_in_a_browser_unless_its_host_is_allow_listed():
    class Renderer:
        calls: list[str] = []

        def render(self, url):
            self.calls.append(url)
            return "<html></html>"

    empty = BrowserPolicy([], Renderer())
    with pytest.raises(BrowserNotAllowed):
        empty.render("https://venue.example/events")
    r = Renderer()
    listed = BrowserPolicy(["venue.example"], r)
    ok = Response(url="u", status=200, text="", final_url="u")
    assert listed.needs_browser("https://venue.example/events", ok, "")
    assert not listed.needs_browser("https://other.example/events", ok, "")
    assert not BrowserPolicy(["venue.example"]).needs_browser("https://venue.example/events", ok, "")  # none installed


# ------------------------------------------------------------------ top-300 re-check


class FakeSite:
    """Answers like a polite fetcher: an ETag per page, 304 when it still matches."""

    def __init__(self, pages: dict[str, str]):
        self.pages = dict(pages)
        self.log: list[tuple[str, dict]] = []

    def get(self, url, headers=None):
        headers = headers or {}
        self.log.append((url, headers))
        html = self.pages[url]
        etag = '"%d"' % (hash(html) & 0xFFFFFF)
        if headers.get("If-None-Match") == etag:
            return Response(url=url, status=304, text="", final_url=url, headers={"etag": etag})
        return Response(url=url, status=200, text=html, final_url=url, headers={"etag": etag})


def _many_places(store, n: int) -> list[tuple[str, int]]:
    """n live places, copies of the fixture run's live one, each with its own website; ranked by views."""
    full_run(NOW, store)
    row = store.db.execute("select * from discovery_items where kind = 'place' and visibility = 'live' limit 1").fetchone()
    cols = list(row.keys())
    ranking = []
    for i in range(n):
        d = dict(zip(cols, list(row)))
        payload = json.loads(d["payload"])
        d["id"] = payload["id"] = f"plc_top{i:04d}"
        payload["website"] = f"https://p{i}.example/"
        d["payload"] = json.dumps(payload)
        keep = [c for c in cols if d[c] is not None]
        store.db.execute(f"insert into discovery_items ({', '.join(keep)}) values ({', '.join('?' * len(keep))})",
                         [d[c] for c in keep])
        ranking.append((d["id"], 10_000 - i))
    return ranking


def _page(name: str, extra: str = "") -> str:
    return (f"<html><main><h1>{name}</h1><p>A restaurant and bar in Westlands, open for lunch and dinner. "
            f"Book a table online.</p>{extra}</main></html>")


def test_top_recheck_selects_at_most_300_places_most_viewed_first(make_store):
    store = make_store()
    ranking = _many_places(store, 320)
    top = select_top(store, ranking, limit=1000)
    assert len(top) == TOP_LIMIT == 300
    assert top[0].id == "plc_top0000" and top[-1].id == "plc_top0299"
    assert [p.id for p in select_top(store, ranking[:5], limit=3)] == ["plc_top0000", "plc_top0001", "plc_top0002"]
    assert select_top(store, [("not-a-place", 99)]) == []


def test_top_recheck_uses_the_change_checks_and_skips_unchanged_pages(make_store):
    store = make_store()
    ranking = _many_places(store, 3)
    places = select_top(store, ranking)
    site = FakeSite({f"https://p{i}.example/": _page(f"Place {i}") for i in range(3)})
    pages = PageStates(store)
    first = run_top_recheck(store, site, pages, OptOutList(), NOW, places)
    assert first.counts == {"checked": 3}  # first look: read for closure words, nothing found
    assert all(not h for _, h in site.log)

    # A week later: two pages unchanged (one by ETag, one with new markup but the same text), one closed.
    site.log.clear()
    site.pages["https://p1.example/"] = site.pages["https://p1.example/"].replace("<main>", "<div><main>")
    site.pages["https://p2.example/"] = _page("Place 2", "<p>We have permanently closed. Thank you, Nairobi.</p>")
    later = NOW + timedelta(days=7)
    assert is_due(store.db, later) and not is_due(store.db, NOW + timedelta(days=1))
    pages2 = PageStates(store)
    places = select_top(store, ranking)
    second = run_top_recheck(store, site, pages2, OptOutList(), later, places)
    by = {r.item_id: r for r in second.results}
    assert all(h.get("If-None-Match") for _, h in site.log)  # every request was conditional
    assert by["plc_top0000"].action == "unchanged" and by["plc_top0000"].http_status == 304
    assert by["plc_top0001"].action == "unchanged"  # same main text, new markup
    assert by["plc_top0002"].action == "queued"  # a closure goes to a person, never closed automatically
    assert store.get("plc_top0002")["visibility"] == "pending"
    c = pages2.counts[places[0].sources[0].source]
    assert c["not_modified"] == 1 and c["same_text"] == 1 and c["changed"] == 1
    # The re-check keeps its own page memory: the adapters' memory of a URL is never touched.
    assert store.db.execute("select count(*) from discovery_page_state where url_hash = ?",
                            (url_key("https://p0.example/"),)).fetchone()[0] == 0
    assert store.db.execute("select count(*) from discovery_page_state where url_hash = ?",
                            (url_key(recheck_key("https://p0.example/")),)).fetchone()[0] == 1


def test_a_takedown_forgets_the_top_recheck_memory_too(make_store):
    store = make_store()
    ranking = _many_places(store, 1)
    site = FakeSite({"https://p0.example/": _page("Place 0")})
    run_top_recheck(store, site, PageStates(store), OptOutList(), NOW, select_top(store, ranking))
    store.takedown(OptOutList(), NOW, reason="owner asked", requested_by="venue", domain="p0.example")
    assert store.db.execute("select count(*) from discovery_page_state where url_hash = ?",
                            (url_key(recheck_key("https://p0.example/")),)).fetchone()[0] == 0


# ------------------------------------------------------------------ the schedule (Postgres)

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


@pg
def test_the_night_stops_a_source_at_its_monthly_cap_and_never_calls_a_model(tmp_path):
    from test_schedule import Clock, Scheduler, ScheduleConfig, _seed_places, Notifier, connect_postgres
    from helpers import FIXTURES, fixture_ctx

    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    try:
        store = Store(conn=conn)
        _seed_places(conn)
        clock = Clock(NIGHT)
        ctx = fixture_ctx(clock.t)
        stub = StubProvider()
        s = Scheduler(ctx.city, store, ctx.fetcher, ctx.optout, FIXTURES, tmp_path,
                      notifier=Notifier(tmp_path / "alerts.log", webhook=""), clock=clock, cfg=ScheduleConfig(tz=NAIROBI),
                      provider=stub)
        assert ctx.city.zero_spend  # the default
        s.writer.ensure_sources(clock.t)
        luma = ctx.city.source("luma:nairobi")
        luma.options["budget"] = {"max_cost_usd": 5, "monthly_cap_usd": 1}
        ref = s.writer.controls["luma:nairobi"].uuid
        conn.execute("""insert into discovery_runs (source_id, source_key, city, trigger, started_at, finished_at,
                          cost_micro_usd) values (?, 'luma:nairobi', 'nairobi', 'manual', ?, ?, 1000000)""",
                     (ref, (clock.t - timedelta(days=1)).isoformat(), (clock.t - timedelta(days=1)).isoformat()))
        out = s.tick()
        by = {x.get("source"): x for x in out["sources"] if x.get("source")}
        assert by["luma:nairobi"]["stopped_reason"] == "monthly cap of $1.00 reached"
        assert by["luma:nairobi"]["fetches"] == 0
        others = [x for k, x in by.items() if k != "luma:nairobi" and "found" in x]
        assert others and all(x["stopped_reason"] is None for x in others)  # zero caps: free work still runs
        assert stub.seen == []  # zero spend: no model call, even with a provider plugged in
        assert s.extractor.provider is None
        assert not any(k.startswith("company_budget:") for k in out["alerts"])
        rep = s.finish_night(NIGHT.date())
        assert "pages_unchanged" in rep
    finally:
        conn.raw.rollback()
        conn.close()


@pg
def test_top_recheck_reads_views_from_the_mart_with_the_narrow_grant(tmp_path):
    from discovery.db import connect_postgres
    from discovery.toprecheck import most_viewed_places

    grant = (ROOT / "sql" / "002_top_recheck_views.sql").read_text()
    conn = connect_postgres(PG_URL, role=None)  # the owner applies the grant, inside this test's transaction
    conn.no_commit = True
    try:
        conn.execute("set local statement_timeout = '20s'")
        week = (NIGHT.date() - timedelta(days=NIGHT.weekday())).isoformat()
        ids = [conn.execute("select gen_random_uuid()::text").fetchone()[0] for _ in range(3)]
        for i, pid in enumerate(ids):
            conn.execute("insert into mart_place_momentum (place_id, week, views, built_at) values (?, ?, ?, now())",
                         (pid, week, 100 - i * 10))
        conn.execute("set local role tonightly_discovery")
        rows, why = most_viewed_places(conn, NIGHT)
        assert rows == [] and "not readable" in why  # without the grant the writer cannot read the mart
        conn.execute("reset role")
        code = "\n".join(line for line in grant.splitlines() if not line.startswith("--"))
        for stmt in (x.strip() for x in code.split(";")):
            if stmt:
                conn.execute(stmt)
        conn.execute("set local role tonightly_discovery")
        rows, why = most_viewed_places(conn, NIGHT, limit=2)
        assert why == "mart_place_momentum", why
        assert [r[0] for r in rows] == ids[:2], (rows, ids)
        with pytest.raises(Exception):  # only the three columns: nothing else in the mart
            with conn.savepoint("other_cols"):
                conn.execute("select saves from mart_place_momentum limit 1").fetchone()
    finally:
        conn.raw.rollback()
        conn.close()


# ------------------------------------------------------------------ review round 1, fix 1: switched-off ticket hosts


class Recording:
    """A transport that records every URL asked for and answers every page."""

    def __init__(self):
        self.urls: list[str] = []

    def __call__(self, url, headers, timeout):
        self.urls.append(url)
        return Response(url=url, status=200, text="<html><title>Fx Show</title>Fx Show</html>", content_type="text/html",
                        final_url=url)


HELD_LINKS = ["https://mookh.com/fx-show/", "https://www.ticketsasa.com/events/fx-show",
              "https://quicket.co.ke/events/9-fx/", "https://www.mookh.com/fx-show/"]


def _held_fetcher(rec):
    real = load_city("nairobi")  # the real config: every ticket site is switched off
    f = PoliteFetcher(transport=rec, optout=OptOutList(), min_interval=0, sleep=lambda s: None,
                      held_hosts=real.held_hosts())
    return real, f


def test_held_hosts_come_from_every_switched_off_ticket_source():
    real = load_city("nairobi")
    assert {"mookh.com", "ticketsasa.com", "quicket.co.ke"} <= real.held_hosts()
    hosts = {"luma.com", "lu.ma", "api.lu.ma"}
    assert not hosts & real.held_hosts()  # Luma's feed is on (DECISIONS #53); its pages stay barred in fetch.py
    real.source("luma:nairobi").enabled = False
    assert hosts <= real.held_hosts()  # the kill switch: off, its hosts are held again (ps206 fix1)


def test_the_fetcher_never_asks_a_switched_off_ticket_site_for_anything():
    from discovery.fetch import Blocked

    rec = Recording()
    _, f = _held_fetcher(rec)
    for u in HELD_LINKS:
        with pytest.raises(Blocked):
            f.get(u)
    assert rec.urls == []  # not even robots.txt


def test_a_ticket_site_that_is_switched_on_is_fetched(tmp_path):
    src = (ROOT / "config" / "cities" / "nairobi.toml").read_text()
    a, b = src.split('id = "ticketing:mookh"')
    b = b.replace("enabled = false", "enabled = true", 1)
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(a + 'id = "ticketing:mookh"' + b)
    on = load_city("nairobi", tmp_path)
    assert "mookh.com" not in on.held_hosts() and "ticketsasa.com" in on.held_hosts()


def test_a_redirect_into_a_held_ticket_site_is_not_followed():
    from discovery.fetch import Blocked

    rec = Recording()
    base = rec

    def transport(url, headers, timeout):
        if url == "https://venue.example/tickets":
            return Response(url=url, status=302, text="", location="https://mookh.com/fx-show/", final_url=url)
        return base(url, headers, timeout)

    real = load_city("nairobi")
    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, held_hosts=real.held_hosts())
    with pytest.raises(Blocked):
        f.get("https://venue.example/tickets")
    assert not any("mookh.com" in u for u in rec.urls)


def test_the_link_check_does_not_fetch_a_held_ticket_link(make_store):
    from discovery.pipeline import PageLinkChecker

    rec = Recording()
    real, f = _held_fetcher(rec)
    checker = PageLinkChecker(f)
    item = type("I", (), {"display_name": "Fx Show"})()
    for u in HELD_LINKS:
        assert checker(u, item) is None
    assert rec.urls == []


def test_the_nightly_recheck_does_not_fetch_a_held_ticket_link(make_store, now):
    from discovery.freshness import run_rechecks
    from discovery.models import Event
    from test_store_freshness_takedown import full_run as _full_run

    store = make_store()
    _full_run(now, store)
    rec = Recording()
    _, f = _held_fetcher(rec)
    n = 0
    for it in store.items(["live", "pending"]):
        if isinstance(it, Event):
            it.ticket_url = "https://mookh.com/fx-show/"
            store.update_item(it, now)
            store.db.execute("update discovery_items set next_check_at=? where id=?", ("2000-01-01T00:00:00+00:00", it.id))
            n += 1
    store.db.commit()
    assert n
    res = run_rechecks(store, f, OptOutList(), now)
    assert res and rec.urls == []
    assert all("mookh.com" not in u for u in rec.urls)


def test_the_top_300_job_does_not_fetch_a_place_whose_website_is_a_held_ticket_site(make_store):
    store = make_store()
    ranking = _many_places(store, 2)
    places = select_top(store, ranking)
    places[0].website = "https://www.quicket.co.ke/venues/a"
    places[1].website = "https://mookh.com/venue/b"
    rec = Recording()
    _, f = _held_fetcher(rec)
    rep = run_top_recheck(store, f, PageStates(store), OptOutList(), NOW, places)
    assert rec.urls == [] and all(r.action.startswith("error") for r in rep.results)


def test_the_scheduler_and_run_put_the_hold_on_the_fetcher(city):
    from discovery.pipeline import run

    real = load_city("nairobi")
    f = PoliteFetcher(transport=Recording(), min_interval=0, sleep=lambda s: None)
    assert f.held_hosts == set()
    # Luma is off until D6 (plan/18 2c), so an enabled source that fetches nothing stands in for it.
    run(real, "poster:whatsapp", store=Store(), fetcher=f, optout=OptOutList(), now=NIGHT, data_dir=ROOT, dry_run=True)
    assert "mookh.com" in f.held_hosts


# ------------------------------------------------------------------ review round 1, fixes 4 and 5: Mookh /api/, Ticketsasa prices


def test_mookh_api_and_buying_paths_are_never_wanted_even_if_robots_txt_allows_everything(city, tmp_path):
    # A sitemap full of /api/ links and a robots.txt that allows everything.
    (tmp_path / "web").mkdir()
    sm = ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
          + "".join(f"<url><loc>https://mookh.example/{p}</loc></url>" for p in
                    ("api/events/1", "fx/api/x", "ticket/9/", "checkout/9", "embed/9/", "fx-rhumba-sunday/"))
          + "</urlset>")
    (tmp_path / "web" / "index.json").write_text(json.dumps({
        "https://mookh.example/robots.txt": {"text": "User-agent: *\nAllow: /\n"},
        "https://mookh.example/sitemap.xml": {"text": sm, "content_type": "application/xml"},
        "https://mookh.example/fx-rhumba-sunday/": {"text": (B26LITE / "web" / "pages" / "mookh-rhumba.html").read_text()},
    }))
    res, ctx = collect(city, "ticketing:mookh", folder=tmp_path)
    assert [e.fields["title"] for e in res.items] == ["Rhumba Sunday"]
    asked = [x for x in ctx.fetcher.log]
    assert not any(k in x for x in asked for k in ("/api/", "/ticket/", "/checkout/", "/embed/"))


def test_the_real_mookh_config_excludes_api_ticket_checkout_and_embed():
    import re

    exc = load_city("nairobi").source("ticketing:mookh").options["exclude"]
    for p in ("api/events", "ticket/1/", "checkout/1", "embed/1"):
        assert re.search(exc, f"https://mookh.com/{p}")
    assert not re.search(exc, "https://mookh.com/fx-rhumba-sunday/")


def test_ticketsasa_price_reads_only_this_events_ticket_block(city):
    from discovery.adapters.ticketing import TicketingAdapter

    _, ctx = collect(city, "ticketing:tsasa")
    a = TicketingAdapter(city.source("ticketing:tsasa"), ctx)
    html = (B26LITE / "web" / "pages" / "tsasa-related.html").read_text()
    [ev] = a.parse_page("https://tsasa.example/events/fx-gengetone-friday", html)
    # Not 200 (another event), not 12,000 (a gala strip), not 30,000 (a table), not 400 (a sold-out tier).
    assert (ev.fields["price_min"], ev.fields["price_max"]) == (1000, 1500)


# ------------------------------------------------------------------ review round 1, fix 2: caps count unfinished batches


class NeverFinishes(StubProvider):
    """A batch provider whose batches stay running: poll_batch answers None."""

    def poll_batch(self, batch_id):
        return None


def test_a_source_cap_holds_while_batches_are_sent_and_not_yet_collected(city):
    store = Store()
    store.ensure_sources(city, NIGHT)
    src = city.source("ticketing:tsasa")
    stub = NeverFinishes()
    ex_room = 600  # room for two readings (300 each); the real source_room sees only collected spend
    for tick in range(3):
        now = NIGHT + timedelta(hours=tick)
        ex = Extractor(store, stub, CompanyBudget(NIGHT.date(), 50_000_000), source_room=lambda sid: ex_room)
        for i in range(2):
            ex.read_text(src, f"https://tsasa.example/events/t{tick}{i}",
                         f"Gengetone Friday number {tick}{i} this Friday 8pm at Kilele Hub. Tickets KES 1,000 at the gate.", now)
        ex.flush(now, NAIROBI)
    sent = len(stub.seen)
    assert sent == 2  # before the fix: 6 readings over 3 ticks, three times the cap
    assert store.db.execute("select count(*) from discovery_extractions where status = 'submitted'").fetchone()[0] == 2
    assert store.db.execute("select count(*) from discovery_extractions").fetchone()[0] == 2  # the rest were never queued


def test_waiting_readings_count_against_the_cap_at_queue_time_and_collected_cost_counts_tonight(city):
    store = Store()
    store.ensure_sources(city, NIGHT)
    src = city.source("ticketing:tsasa")
    ex = Extractor(store, None, source_room=lambda sid: 600)
    for i in range(4):
        ex.read_text(src, f"https://tsasa.example/events/w{i}",
                     f"Rhumba Sunday number {i} this Sunday 4pm at Bustani Gardens. Tickets KES 2,500.", NIGHT)
    assert ex.counts[src.id]["queued"] == 2
    # Tonight's collected cost counts too: 500 already spent leaves less than one reading of room.
    store2 = Store()
    store2.ensure_sources(city, NIGHT)
    store2.db.execute("""insert into discovery_extractions (key, source_id, url, tier, status, input, cost_micro_usd, created_at,
                         updated_at) values ('k1', ?, 'u', 'S', 'done', null, 500, ?, ?)""",
                      (src.id, NIGHT.isoformat(), NIGHT.isoformat()))
    ex2 = Extractor(store2, None, source_room=lambda sid: 600)
    ex2.read_text(src, "https://tsasa.example/events/z", "Rhumba Sunday this Sunday 4pm at Bustani Gardens. Tickets KES 2,500.", NIGHT)
    assert ex2.counts.get(src.id, {}).get("queued", 0) == 0


# ------------------------------------------------------------------ review round 2, fixes 1 and 2


def test_held_ticket_links_do_not_use_the_recheck_budget_and_leave_the_queue(make_store, now):
    from discovery.freshness import run_rechecks
    from discovery.models import Event
    from test_store_freshness_takedown import full_run as _full_run

    store = make_store()
    _full_run(now, store)
    rec = Recording()
    _, f = _held_fetcher(rec)
    budget = SourceBudget(max_fetches=1)  # one page for the tick; the held event sorts first
    bf = BudgetedFetcher(f, budget)
    held = [it for it in store.items(["live", "pending"]) if isinstance(it, Event)]
    normal = [it for it in store.items(["live", "pending"]) if not isinstance(it, Event) and it.website]
    assert held and normal
    for it in held:
        it.ticket_url = "https://mookh.com/fx-show/"
        store.update_item(it, now)
    for it in held + normal:
        store.db.execute("update discovery_items set next_check_at=? where id=?", ("2000-01-01T00:00:00+00:00", it.id))
    store.db.commit()
    run_rechecks(store, bf, OptOutList(), now)
    assert rec.urls and all("mookh.com" not in u for u in rec.urls)  # the normal item was fetched, not the held one
    assert budget.fetches == 1  # held links charged nothing
    due = {i.id for i in store.due_for_recheck(now)}
    assert not (due & {it.id for it in held})  # held items left the queue


def test_second_pass_readings_in_flight_count_at_the_large_estimate(city):
    store = Store()
    store.ensure_sources(city, NIGHT)
    src = city.source("ticketing:tsasa")
    for i in range(6):
        store.db.execute("""insert into discovery_extractions (key, source_id, url, tier, status, input, created_at, updated_at)
                            values (?, ?, ?, 'L', 'pending', 'Gengetone Friday 8pm Kilele Hub', ?, ?)""",
                         (f"l{i}", src.id, f"https://tsasa.example/events/l{i}", NIGHT.isoformat(), NIGHT.isoformat()))
    store.db.commit()
    stub = NeverFinishes()
    for tick in range(4):
        now = NIGHT + timedelta(hours=tick)
        ex = Extractor(store, stub, CompanyBudget(NIGHT.date(), 50_000_000), source_room=lambda sid: 7_000)
        ex.flush(now, NAIROBI)
    # Room 7,000 holds one L reading (6,000); before the fix 4 were sent (24,000 estimated).
    assert len(stub.seen) == 1
