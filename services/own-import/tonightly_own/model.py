"""The only shapes own data may take once it is past the door (plan/20 section 2.2).

Each class lists every field we keep. There is no field for a phone or WhatsApp number (choice C3),
an e-mail, an owner's or reviewer's name, a handle, a profile or post link, a photo, a caption or a
comment, so none of these can reach the database, whatever a delivered file carries.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime

from .shared import clean

MAX_EXCERPTS = 5
STATUSES = ("open", "closed_temporarily", "closed_permanently")
PLATFORMS = ("google_maps", "instagram", "tiktok", "facebook", "web", "other")
KINDS = ("places", "reviews", "events", "trends")
FAMILIES = ("instagram", "tiktok", "facebook")
CHANNELS = ("mention", "hashtag", "own_post")


@dataclass
class OwnPlace:
    external_id: str
    name: str
    lat: float
    lng: float
    fetched_at: datetime
    category: str = "other"
    subcategory: str | None = None
    address: str | None = None
    locality: str | None = None
    country: str | None = None
    website: str | None = None
    instagram: str | None = None
    hours: dict[str, list[str]] | None = None
    status: str = "open"
    price_band: int | None = None
    rating: float | None = None
    rating_count: int | None = None
    spread: dict[str, int] | None = None
    page_url: str | None = None

    def facts(self) -> dict:
        """What `place_sources.raw_facts` keeps: allow-listed venue facts only."""
        return {
            "name": self.name,
            "category_raw": self.subcategory,
            "address": self.address,
            "website": self.website,
            "instagram": self.instagram,
            "status": self.status,
            "price_band": self.price_band,
        }

    def columns(self) -> dict:
        """Our `places` columns this record gives (never phone or WhatsApp)."""
        out = {
            "name": self.name,
            "category": self.category,
            "subcategory": self.subcategory,
            "address": self.address,
            "locality": self.locality,
            "country": self.country,
            "website": self.website,
            "instagram": self.instagram,
            "hours": self.hours,
            "status": self.status,
            "price_band": self.price_band,
        }
        return {k: v for k, v in out.items() if v is not None}


@dataclass
class OwnReview:
    """One review excerpt for a place we already hold: cleaned text, stars and day. Nothing else."""

    external_id: str
    excerpt: clean.Excerpt
    fetched_at: datetime


@dataclass
class OwnEvent:
    external_id: str
    title: str
    starts_at: datetime
    fetched_at: datetime
    ends_at: datetime | None = None
    venue_external_id: str | None = None
    venue_lat: float | None = None
    venue_lng: float | None = None
    venue_name: str | None = None
    category: str = "events"
    category_raw: str | None = None
    ticket_url: str | None = None
    price_from: float | None = None
    currency: str | None = None
    page_url: str | None = None


@dataclass
class OwnTrend:
    """Counts for one item, platform, channel and day. No handle, account, link or post."""

    item_kind: str  # place | event
    family: str
    channel: str
    day: date
    voices: int
    mentions: int
    self_posts: int = 0
    paid_posts: int = 0
    item_external_id: str | None = None
    item_id: str | None = None


@dataclass
class Batch:
    """Everything one delivery gives, after the allow-list."""

    places: list[OwnPlace] = field(default_factory=list)
    reviews: dict[str, list[clean.Excerpt]] = field(default_factory=dict)
    review_times: dict[str, datetime] = field(default_factory=dict)
    events: list[OwnEvent] = field(default_factory=list)
    trends: list[OwnTrend] = field(default_factory=list)

    def size(self) -> int:
        return len(self.places) + len(self.reviews) + len(self.events) + len(self.trends)
