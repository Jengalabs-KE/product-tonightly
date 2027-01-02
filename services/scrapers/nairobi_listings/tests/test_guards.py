"""Discovery's never-read list holds, no redirect leaves a site's own limits, and nothing personal is kept."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest
from conftest import NOW, Web, run, site_result
from discovery import sites as discovery_sites
from discovery.fetch import Response
from discovery.models import ItemKind, RawItem, SourceType

from scrape_listings.adapters import clean_text, facts_only, official_link

FEED = "https://nairobinow.wordpress.com/feed/"
FEED_ROBOTS = "https://nairobinow.wordpress.com/robots.txt"
EVENTS = "https://www.kenyabuzz.com/events"


def _moved(location: str) -> Response:
    return Response(url="", status=302, text="", location=location)


def test_never_read_sites_get_no_request_even_switched_on(real_guard, fixture_sites, web, store):
    report = run(fixture_sites, web, store, dry_run=False)
    for name in ("kenyabuzz", "myjiji"):
        r = site_result(report, name)
        assert r.status == "stopped" and not r.requests
        assert any("which discovery never reads" in why for why in r.reasons)
    assert web.urls() and all("nairobinow" in u for u in web.urls())  # not even robots.txt of the other two


@pytest.mark.parametrize("host", ["myjijievents.com", "www.myjijiglobal.com", "myjiji.co.ke", "kenyabuzz.com"])
def test_never_read_list_covers_the_listing_hosts(real_guard, host):
    assert discovery_sites.no_parser_site(f"https://{host}/events") is not None


def test_never_read_holds_by_site_name_whatever_the_address(real_guard, fixture_sites, web, store):
    kb = next(s for s in fixture_sites if s.name == "kenyabuzz")
    elsewhere = replace(kb, hosts=("kb.example",), start_urls=("https://kb.example/events",))
    report = run([elsewhere], web, store)
    assert web.urls() == []
    assert site_result(report, "kenyabuzz").status == "stopped"


def test_redirect_off_the_site_is_not_followed(fixture_sites, web, store):
    web.overrides[EVENTS] = _moved("https://elsewhere.example/events")
    report = run(fixture_sites, web, store)
    assert web.on_host("elsewhere.example") == []
    assert web.pages_on_host("kenyabuzz.com") == [EVENTS]  # and the site stops there
    assert any("stopped" in e and "elsewhere.example" in e for e in site_result(report, "kenyabuzz").errors)


def test_feed_redirect_to_a_page_is_not_followed(fixture_sites, web, store):
    web.overrides[FEED] = _moved("https://nairobinow.wordpress.com/2026/12/01/a-post/")
    report = run(fixture_sites, web, store)
    assert web.pages_on_host("nairobinow") == [FEED]
    assert any("feed only" in e for e in site_result(report, "nairobinow").errors)


@pytest.mark.parametrize("target", ["https://elsewhere.example/robots.txt",
                                    "https://nairobinow.wordpress.com/2026/12/01/a-post/"])
def test_robots_redirect_stays_inside_the_site(fixture_sites, web, store, target):
    web.overrides[FEED_ROBOTS] = _moved(target)
    report = run(fixture_sites, web, store)
    assert target not in web.urls()
    assert web.on_host("nairobinow") == [FEED_ROBOTS]  # robots.txt unreadable: the feed is not asked for
    assert site_result(report, "nairobinow").status == "stopped"


def test_redirect_hops_count_towards_the_cap(fixture_sites, web, store):
    kb = replace(next(s for s in fixture_sites if s.name == "kenyabuzz"), max_requests=1)
    web.overrides[EVENTS] = _moved("https://www.kenyabuzz.com/events-new")
    report = run([kb], web, store)
    assert web.pages_on_host("kenyabuzz.com") == [EVENTS]
    assert any("request cap" in e for e in site_result(report, "kenyabuzz").errors)


def test_page_memory_keeps_no_page_or_feed_body(fixture_sites, web, store):
    first = run(fixture_sites, web, store, dry_run=False)
    rows = store.db.execute("select url, body from discovery_page_state").fetchall()
    assert any(r["url"] == FEED for r in rows) and all(r["body"] is None for r in rows)
    later = lambda: datetime.now(timezone.utc) + timedelta(hours=2)  # noqa: E731 (past the hour of the first read)
    again = run(fixture_sites, Web(), store, dry_run=False, read_clock=later)  # unchanged pages replay from the cleaned records
    assert again.pipeline.raw_count == first.pipeline.raw_count > 0


@pytest.mark.parametrize("text, kept", [
    ("Quiz night with @fx_host", "Quiz night with"),
    ("Market. Pay Till 5551234", "Market. Pay"),
    ("Gig, M-Pesa Paybill: 400200", "Gig"),
    ("Jazz @ The Yard", "Jazz @ The Yard"),
    ("@fx_host", None),
])
def test_handles_and_pay_numbers_are_removed(text, kept):
    assert clean_text(text) == kept


def test_a_record_keeps_only_cleaned_facts():
    raw = RawItem(source="scrape:kenyabuzz", source_type=SourceType.STRUCTURED_MARKUP, url=EVENTS, licence="fx",
                  fetched_at=NOW, kind=ItemKind.EVENT, external_id="https://x.example/@jane-doe",
                  fields={"title": "Gig by @fx_host", "venue_name": "The Yard, 0712 345 678", "image": "x.jpg"})
    out = facts_only(raw)
    assert out.fields["title"] == "Gig by" and "0712" not in out.fields["venue_name"]
    assert "image" not in out.fields
    assert out.external_id.startswith("ls_") and "jane" not in out.external_id
    assert facts_only(out).external_id == out.external_id


@pytest.mark.parametrize("url", ["https://bit.ly/abc", "https://wa.me/254712345678",
                                 "https://instagram.com/someone", "https://tickets.example/pay?till=555123"])
def test_unofficial_links_are_not_kept(url):
    assert official_link(url) is None
