"""plb26b parsers: every per-site parser on its saved page, change checks on a second run (listing pages
included), switches off by default, robots.txt obeyed per site, sites with no parser refused, and no
network in tests. All offline on fixtures."""

from __future__ import annotations

import json
import shutil
from datetime import datetime
from pathlib import Path

import pytest
from conftest import NAIROBI, NetworkInTest, checked_websites

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.ticketing import TicketingAdapter
from discovery.config import load_city
from discovery.fetch import Blocked, PoliteFetcher, Response, fixture_transport, urllib_transport
from discovery.models import Event, EventStatus, ItemKind
from discovery.normalise import normalise_event
from discovery.optout import OptOutList
from discovery.pages import PageStates, links_key, url_key
from discovery.sites import PARSER_SITES, SITES, SiteNotAllowed, check_source, no_parser_site
from discovery.store import Store

ROOT = Path(__file__).resolve().parents[1]
B26LITE = Path(__file__).parent / "fixtures" / "ticketing_b26lite"
TICKETING = Path(__file__).parent / "fixtures" / "ticketing"
NIGHT = datetime(2026, 12, 3, 1, 0, tzinfo=NAIROBI)

# One test source per parser site, on the saved pages in fixtures/ticketing_b26lite.
SOURCES = {
    "ticketsasa": """
[[sources]]
id = "ticketing:tsasa"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
permission = { by = "test fixture", date = "2026-12-01", kept_at = "tests", kind = "site_consent" }
site = "ticketsasa"
listing_urls = ["https://tsasa.example/events"]
include = "/events/[a-z0-9-]+$"
""",
    "mookh": """
[[sources]]
id = "ticketing:mookh"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
permission = { by = "test fixture", date = "2026-12-01", kept_at = "tests", kind = "site_consent" }
site = "mookh"
sitemap_url = "https://mookh.example/sitemap.xml"
""",
    "quicket": """
[[sources]]
id = "ticketing:quicket"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
permission = { by = "test fixture", date = "2026-12-01", kept_at = "tests", kind = "site_consent" }
site = "quicket"
listing_urls = ["https://quicket.example/events/kenya/"]
include = "^$"
""",
}
SOURCE_ID = {"ticketsasa": "ticketing:tsasa", "mookh": "ticketing:mookh", "quicket": "ticketing:quicket"}
HOST = {"ticketsasa": "tsasa.example", "mookh": "mookh.example", "quicket": "quicket.example"}


def _city(tmp_path: Path, sources: str):
    base = (TICKETING / "config" / "cities" / "nairobi.toml").read_text().split("[[sources]]")[0]
    d = tmp_path / "cfg"
    (d / "cities").mkdir(parents=True)
    (d / "cities" / "nairobi.toml").write_text(base + sources)
    return load_city("nairobi", d)


@pytest.fixture
def city(tmp_path):
    return _city(tmp_path, "".join(SOURCES.values()))


def _web(tmp_path: Path, change=None) -> Path:
    """A copy of the saved site, with `change(index)` applied to its index (ETags, robots.txt...)."""
    folder = tmp_path / "site"
    shutil.copytree(B26LITE, folder)
    idx = folder / "web" / "index.json"
    index = json.loads(idx.read_text())
    if change:
        change(index)
    idx.write_text(json.dumps(index))
    return folder


def _with_etags(index: dict) -> None:
    for url, entry in list(index.items()):
        if url.endswith("robots.txt"):
            continue
        entry = {"file": entry} if isinstance(entry, str) else dict(entry)
        entry.setdefault("etag", f'"{abs(hash(url)) % 10_000}"')
        index[url] = entry


def collect(city, sid, folder=B26LITE, pages=None):
    optout = OptOutList()
    fetcher = PoliteFetcher(transport=fixture_transport(folder), optout=optout, min_interval=0, sleep=lambda s: None,
                            cache=False)
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=NIGHT, data_dir=folder, pages=pages)
    src = city.source(sid)
    return REGISTRY[src.adapter](src, ctx).collect(), ctx


# ------------------------------------------------------------------ each parser: saved page -> schema


def test_every_parser_site_has_a_saved_page_test():
    assert set(SOURCES) == set(PARSER_SITES) == {"ticketsasa", "mookh", "quicket"}


@pytest.mark.parametrize("site", sorted(PARSER_SITES))
def test_each_parser_turns_its_saved_page_into_events_that_match_the_schema(city, site):
    res, _ = collect(city, SOURCE_ID[site])
    assert not res.errors, res.errors
    assert res.items, f"{site}: no event from its saved page"
    for raw in res.items:
        assert raw.kind == ItemKind.EVENT and raw.source == SOURCE_ID[site] and raw.licence == "public-page-facts"
        assert raw.url.startswith(f"https://{HOST[site]}/")  # the public page, on the site itself
        ev = normalise_event(raw, city)
        assert isinstance(ev, Event)
        assert isinstance(ev.title, str) and ev.title.strip()
        assert isinstance(ev.start, datetime) and ev.start.tzinfo is not None
        assert ev.end is None or (isinstance(ev.end, datetime) and ev.end >= ev.start)
        assert ev.timezone == "Africa/Nairobi" and ev.status == EventStatus.SCHEDULED
        assert ev.venue_name and isinstance(ev.venue_name, str)
        assert ev.currency == "KES"
        assert ev.price_min is None or (isinstance(ev.price_min, (int, float)) and ev.price_min >= 0)
        assert ev.price_max is None or ev.price_min is None or ev.price_max >= ev.price_min
        assert ev.ticket_url and ev.ticket_url.startswith(f"https://{HOST[site]}/")
        assert ev.sources and ev.sources[0].url == raw.url
        json.dumps(ev.__dict__, default=str)  # serialisable as stored


# ------------------------------------------------------------------ change checks: the second run


@pytest.mark.parametrize("site", sorted(PARSER_SITES))
def test_an_unchanged_site_is_skipped_on_the_second_run(tmp_path, city, site, monkeypatch):
    folder = _web(tmp_path, _with_etags)
    store = Store()
    first, _ = collect(city, SOURCE_ID[site], folder, pages=PageStates(store))
    assert first.items

    parsed: list[str] = []
    orig = TicketingAdapter.parse_page
    monkeypatch.setattr(TicketingAdapter, "parse_page",
                        lambda self, url, html, listing_page=False: parsed.append(url) or orig(self, url, html, listing_page))
    pages = PageStates(store)
    second, _ = collect(city, SOURCE_ID[site], folder, pages=pages)
    c = pages.counts[SOURCE_ID[site]]
    assert parsed == []  # no page, listing or event, was parsed again
    assert c["changed"] == 0 and c["same_text"] == 0
    assert c["not_modified"] + c["lastmod_skip"] >= 1
    assert [i.fields["title"] for i in second.items] == [i.fields["title"] for i in first.items]
    assert [i.fields["start"] for i in second.items] == [i.fields["start"] for i in first.items]


def test_an_unchanged_listing_still_leads_to_its_event_pages(tmp_path, city):
    """Ticketsasa: the listing answers 304, yet its event links come from memory and are checked in turn."""
    folder = _web(tmp_path, _with_etags)
    store = Store()
    collect(city, "ticketing:tsasa", folder, pages=PageStates(store))
    assert PageStates(store).links("https://tsasa.example/events")  # links kept under their own key
    _, ctx = collect(city, "ticketing:tsasa", folder, pages=PageStates(store))
    asked = [u for u in ctx.fetcher.log if "robots.txt" not in u]
    assert any("/events/fx-gengetone-friday" in u for u in asked)  # the event page was still checked (304)


def test_a_changed_listing_is_parsed_again_and_its_new_links_kept(tmp_path, city):
    folder = _web(tmp_path, _with_etags)
    store = Store()
    collect(city, "ticketing:tsasa", folder, pages=PageStates(store))
    index_path = folder / "web" / "index.json"
    index = json.loads(index_path.read_text())
    index["https://tsasa.example/events"]["etag"] = '"new"'
    listing = folder / "web" / "pages" / "tsasa-listing.html"
    listing.write_text(listing.read_text().replace("</body>", '<a href="/events/fx-new-night">New</a></body>'))
    index_path.write_text(json.dumps(index))
    pages = PageStates(store)
    collect(city, "ticketing:tsasa", folder, pages=pages)
    assert pages.counts["ticketing:tsasa"]["changed"] >= 1
    assert "https://tsasa.example/events/fx-new-night" in pages.links("https://tsasa.example/events")


def test_a_domain_takedown_forgets_a_listings_kept_links(tmp_path, city):
    folder = _web(tmp_path, _with_etags)
    store = Store()
    collect(city, "ticketing:tsasa", folder, pages=PageStates(store))
    key = url_key(links_key("https://tsasa.example/events"))
    assert store.db.execute("select 1 from discovery_page_state where url_hash = ?", (key,)).fetchone()
    store.takedown(OptOutList(), NIGHT, reason="test", requested_by="ops", domain="tsasa.example")
    assert not store.db.execute("select 1 from discovery_page_state where url_hash = ?", (key,)).fetchone()


# ------------------------------------------------------------------ switches off, robots.txt honoured


def test_every_parser_site_is_switched_off_by_default_in_the_real_config():
    real = load_city("nairobi")
    by_site = {s.options.get("site"): s for s in real.sources if s.adapter == "ticketing"}
    assert set(by_site) == set(PARSER_SITES)
    for site, src in by_site.items():
        assert src.enabled is False, f"{site} must stay off until Nilay says yes"
        assert src not in real.select("all")


@pytest.mark.parametrize("site", sorted(PARSER_SITES))
def test_robots_txt_that_disallows_the_site_is_obeyed(tmp_path, city, site):
    def shut(index):
        index[f"https://{HOST[site]}/robots.txt"] = {"text": "User-agent: *\nDisallow: /\n", "content_type": "text/plain"}

    res, ctx = collect(city, SOURCE_ID[site], _web(tmp_path, shut), pages=PageStates(Store()))
    assert res.items == []
    assert ctx.fetcher.log and all("/robots.txt " in u for u in ctx.fetcher.log), ctx.fetcher.log  # nothing else asked for
    assert any("robots.txt" in e for e in res.errors)


def test_robots_txt_that_disallows_only_event_pages_keeps_them_unread(tmp_path, city):
    def shut(index):
        index["https://tsasa.example/robots.txt"] = {"text": "User-agent: *\nAllow: /events$\nDisallow: /events/\n",
                                                     "content_type": "text/plain"}

    res, ctx = collect(city, "ticketing:tsasa", _web(tmp_path, shut))
    assert not any("/events/" in u for u in ctx.fetcher.log)
    assert res.items == []


# ------------------------------------------------------------------ sites with no parser


@pytest.mark.parametrize("name", sorted(n for n, s in SITES.items() if not s.parser))
def test_a_ticket_source_naming_a_site_with_no_parser_is_refused_at_load(tmp_path, name):
    src = f"""
[[sources]]
id = "ticketing:{name}"
adapter = "ticketing"
source_type = "ticketing"
licence = "public-page-facts"
enabled = false
site = "{name}"
"""
    with pytest.raises(SiteNotAllowed, match="has no parser"):
        _city(tmp_path, src)


@pytest.mark.parametrize("url", [
    "https://hustlesasa.com/events", "https://www.eventbrite.com/d/kenya--nairobi/events/",
    "https://www.meetup.com/find/?location=ke--nairobi", "https://m.facebook.com/events/1",
    "https://www.google.com/maps/place/x", "https://maps.app.goo.gl/abc",
])
def test_any_source_pointing_at_a_never_read_site_is_refused_at_load(tmp_path, url):
    src = f"""
[[sources]]
id = "jsonld:x"
adapter = "jsonld"
source_type = "venue_site"
licence = "public-page-facts"
seeds = ["{url}"]
"""
    with pytest.raises(SiteNotAllowed, match="never read"):
        _city(tmp_path, src)


def test_a_public_calendar_feed_on_google_is_not_google_maps():
    assert no_parser_site("https://calendar.google.com/calendar/ical/x%40group.calendar.google.com/public/basic.ics") is None
    assert no_parser_site("https://www.google.com/maps/place/Jiko") is not None
    assert no_parser_site("https://www.google.com/mapsfoo") is None
    check_source("ical:venues", "ical", {"urls": ["https://calendar.google.com/calendar/ical/x/public/basic.ics"]})


def test_the_fetcher_never_asks_a_never_read_site_for_anything():
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        return Response(url=url, status=200, text="", final_url=url)

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None)
    for u in ("https://www.eventbrite.co.ke/e/123", "https://hustle.events/e/1", "https://www.meetup.com/x/events/1/"):
        with pytest.raises(Blocked, match="never read"):
            f.get(u)
    assert asked == []  # not even robots.txt


def test_a_redirect_into_a_never_read_site_is_not_followed():
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="", final_url=url)
        return Response(url=url, status=302, text="", final_url=url, location="https://www.eventbrite.com/e/1")

    f = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None)
    with pytest.raises(Blocked, match="eventbrite"):
        f.get("https://venue.example/whats-on")
    assert not any("eventbrite" in u for u in asked)


def test_the_real_config_loads_and_names_no_never_read_site():
    real = load_city("nairobi")
    from discovery.sites import source_urls

    for s in real.sources:
        assert all(no_parser_site(u) is None for u in source_urls(s.options)), s.id


# ------------------------------------------------------------------ no network in tests


def test_no_network_call_can_happen_in_a_test():
    with pytest.raises(NetworkInTest):
        urllib_transport("https://www.ticketsasa.com/events", {}, 5)
    import socket

    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        with pytest.raises(NetworkInTest):
            s.connect(("93.184.216.34", 80))
    finally:
        s.close()


# ------------------------------------------------------------------ review round 1 fix: country domains, trailing dot


@pytest.mark.parametrize("url", [
    "https://www.google.co.ke/maps/place/Jiko", "https://maps.google.co.ke/?cid=1", "https://www.google.co.uk/maps/x",
    "https://google.com.au/maps", "https://maps.google.de/", "https://g.page/jiko", "https://goo.gl/maps/abc",
    "https://www.eventbrite.co.uk/e/1", "https://www.eventbrite.com.au/e/1", "https://eventbrite.ie/e/1",
    "https://eventbrite.com./e/1", "https://hustlesasa.com./", "https://www.meetup.com./x",
    "https://www.google.co.ke./maps/place/Jiko",
])
def test_never_read_sites_are_matched_on_any_country_domain_and_with_a_trailing_dot(url):
    assert no_parser_site(url) is not None, url


@pytest.mark.parametrize("url", [
    "https://www.google.co.ke/mapsfoo", "https://calendar.google.co.ke/calendar/ical/x/public/basic.ics",
    "https://www.google.co.ke/search?q=x", "https://notgoogle.co.ke/maps", "https://myeventbrite.com/e/1",
])
def test_country_domain_matching_does_not_catch_other_pages(url):
    assert no_parser_site(url) is None, url


def test_the_top_300_job_never_fetches_a_place_whose_website_is_google_maps_on_a_country_domain(make_store):
    from discovery.toprecheck import run_top_recheck, select_top
    from conftest import NOW
    from test_b26lite import Recording, _many_places

    store = checked_websites(make_store())
    ranking = _many_places(store, 2)
    places = select_top(store, ranking)
    places[0].website = "https://www.google.co.ke/maps/place/Jiko"
    places[1].website = "https://maps.google.co.ke/?cid=1"
    rec = Recording()
    f = PoliteFetcher(transport=rec, min_interval=0, sleep=lambda s: None)
    rep = run_top_recheck(store, f, PageStates(store), OptOutList(), NOW, places)
    assert rec.urls == [] and all(r.action.startswith("error") for r in rep.results)
