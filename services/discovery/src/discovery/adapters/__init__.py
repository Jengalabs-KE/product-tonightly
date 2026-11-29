"""Source adapters. Each one implements `fetch() -> list[RawItem]` (see base.py)."""

from __future__ import annotations

from .base import AdapterContext, BaseAdapter, CollectResult
from .feeds import FeedAdapter, LumaAdapter
from .jsonld import JsonLdAdapter
from .poster import PosterAdapter, PosterReader, PosterReading, StubPosterReader
from .submissions import SubmissionsAdapter
from .vendor import VendorAdapter

REGISTRY: dict[str, type[BaseAdapter]] = {
    "luma": LumaAdapter,
    "ical": FeedAdapter,  # iCal and RSS/Atom; the format is sniffed per feed
    "rss": FeedAdapter,
    "jsonld": JsonLdAdapter,
    "vendor": VendorAdapter,
    "poster": PosterAdapter,
    "submissions": SubmissionsAdapter,
}

__all__ = [
    "AdapterContext", "BaseAdapter", "CollectResult", "FeedAdapter", "LumaAdapter", "JsonLdAdapter",
    "PosterAdapter", "PosterReader", "PosterReading", "StubPosterReader", "SubmissionsAdapter",
    "VendorAdapter", "REGISTRY",
]
