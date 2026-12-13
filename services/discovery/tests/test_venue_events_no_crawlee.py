"""venue_events inside discovery's own environment, which has no Crawlee (it pulls in `impit`): uncleared
venue hosts are still held, and a cleared seed is not fetched. The crawl itself is tested in
services/scrapers/venue-events. Offline: fictional venues on .example hosts."""

from __future__ import annotations

import tomllib

from discovery.adapters import REGISTRY, AdapterContext, venue_events
from discovery.config import PACKAGE_ROOT, load_city
from discovery.fetch import PoliteFetcher
from discovery.optout import OptOutList

SID = "venue_events:nairobi"


def test_crawlee_is_not_in_discoverys_lock_file():
    lock = tomllib.loads((PACKAGE_ROOT / "uv.lock").read_text())
    assert "crawlee" not in {p["name"] for p in lock["package"]}


def test_without_crawlee_nothing_is_fetched_and_uncleared_hosts_are_still_held(now, monkeypatch):
    monkeypatch.setattr(venue_events, "find_spec", lambda name: None)
    city = load_city("nairobi")
    src = city.source(SID)
    src.options.pop("seeds_file", None)
    src.options["seeds"] = ["https://ok.example/events | OK Venue | checked 2026-12-01 | allowed",
                            "https://asked.example/events | Asked Venue | checked 2026-12-01 | ask-founder"]
    asked: list[str] = []
    fetcher = PoliteFetcher(transport=lambda url, headers, timeout: asked.append(url), optout=OptOutList())
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=OptOutList(), now=now, data_dir=PACKAGE_ROOT)
    result = REGISTRY[src.adapter](src, ctx).collect()
    assert asked == [] and result.items == []
    assert any("services/scrapers/venue-events" in e for e in result.errors)
    assert "asked.example" in city.held_hosts(PACKAGE_ROOT, now.date())
