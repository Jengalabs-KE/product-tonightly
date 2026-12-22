"""Source adapters. Each one implements `fetch() -> list[RawItem]` (see base.py)."""

from __future__ import annotations

from .base import AdapterContext, BaseAdapter, CollectResult
from .eventbrite import EventbriteAdapter
from .feeds import FeedAdapter, LumaAdapter
from .jsonld import JsonLdAdapter
from .partner import PartnerAdapter
from .poster import PosterAdapter, PosterReader, PosterReading, StubPosterReader, WhatsAppPostersAdapter
from .social_fbtt import FbPageConnectedAdapter, TikTokConnectedAdapter
from .ig_hashtag import IgHashtagAdapter
from .social_ig import IgBusinessDiscoveryAdapter, IgConnectedAdapter
from .submissions import SubmissionsAdapter
from .ticketing import TicketingAdapter
from .vendor import VendorAdapter
from .venue_events import VenueEventsAdapter  # pdvev: venues' own event pages

REGISTRY: dict[str, type[BaseAdapter]] = {
    "luma": LumaAdapter,
    "ical": FeedAdapter,  # iCal and RSS/Atom; the format is sniffed per feed
    "rss": FeedAdapter,
    "jsonld": JsonLdAdapter,
    "vendor": VendorAdapter,
    "poster": PosterAdapter,
    "submissions": SubmissionsAdapter,
    "partner": PartnerAdapter,  # a partner's own feed (JSON, CSV or iCal) described by a settings file; trust 1.0
    "ticketing": TicketingAdapter,  # per-site rules for Ticketsasa, Mookh, Quicket
    "whatsapp_posters": WhatsAppPostersAdapter,  # queued by the live writer
    "ig_business_discovery": IgBusinessDiscoveryAdapter,  # official Meta API, off until the app is approved
    "ig_connected": IgConnectedAdapter,  # a claimed venue's own Instagram posts, off until a venue connects
    "fb_page_connected": FbPageConnectedAdapter,  # a claimed venue's own Facebook Page: events and posts (off by default)
    "tiktok_connected": TikTokConnectedAdapter,  # a claimed venue's own TikTok videos (off by default)
    "venue_events": VenueEventsAdapter,  # pdvev: venues' own event pages, Crawlee queue, our fetcher (off by default)
    "eventbrite": EventbriteAdapter,  # official Eventbrite API, listed IDs only, off until the terms are read
    "ig_hashtag": IgHashtagAdapter,  # counts only, by `discovery ig-hashtags`; off until Meta verifies the app
}
# pdrdt: Reddit counts have their own job; this guard reads nothing if an event run ever reaches it.
from .reddit_guard import RedditCountsGuard  # noqa: E402

REGISTRY["reddit_counts"] = RedditCountsGuard

# pdgtr: hourly search-trend counts have their own job; registered so a configured adapter is never missing.
from ..search_trends import SearchTrendsAdapter  # noqa: E402

REGISTRY["search_trends"] = SearchTrendsAdapter


__all__ = [
    "AdapterContext", "BaseAdapter", "CollectResult", "FeedAdapter", "LumaAdapter", "JsonLdAdapter",
    "PartnerAdapter", "PosterAdapter", "PosterReader", "PosterReading", "StubPosterReader", "SubmissionsAdapter",
    "TicketingAdapter", "VendorAdapter", "IgBusinessDiscoveryAdapter", "IgConnectedAdapter", "FbPageConnectedAdapter", "TikTokConnectedAdapter",
    "EventbriteAdapter",
    "REGISTRY",
]
