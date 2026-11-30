"""The only shapes vendor data may take once it is past the door.

A plug-in reads one vendor record and returns a `VendorPlace` (or `VendorReviews`). These classes
list every field we keep. There is no field for a reviewer's name, photo, profile link or ID, for
photos, or for the owner's replies, so nothing like that can reach the database even if a vendor
file carries it (docs/product/08, "How we use vendor data").
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime

# docs/product/08: at most 300 characters per review, at most 5 reviews per place.
MAX_EXCERPT_CHARS = 300
MAX_EXCERPTS = 5

STATUSES = ("open", "closed_temporarily", "closed_permanently")


@dataclass(frozen=True)
class Excerpt:
    """A short, cleaned piece of one review. Shown as "A Google Maps reviewer"."""

    text: str
    rating: float | None
    review_date: date | None

    def __post_init__(self) -> None:
        if not self.text or len(self.text) > MAX_EXCERPT_CHARS:
            raise ValueError("an excerpt must be 1 to 300 characters")


@dataclass
class VendorPlace:
    """One place from a vendor file, mapped to our fields. Facts only."""

    vendor_id: str  # the vendor's stable place key (a Google place ID)
    name: str
    lat: float
    lng: float
    category: str  # one of our 11 top-level categories
    subcategory: str | None = None  # the vendor's own category, kept so a remap loses nothing
    address: str | None = None
    locality: str | None = None
    country: str | None = None  # ISO 3166-1 alpha-2, upper case
    phone: str | None = None
    website: str | None = None
    hours: dict[str, list[str]] | None = None  # {"0": ["12:00-23:00"]}, 0 = Monday
    status: str = "open"
    price_band: int | None = None  # 1 to 4
    rating: float | None = None  # the vendor's copy of the Google rating
    rating_count: int | None = None
    spread: dict[str, int] | None = None  # {"1": n, ..., "5": n}
    excerpts: list[Excerpt] = field(default_factory=list)
    fetched_at: datetime | None = None  # when the vendor collected it
    vendor_categories: list[str] = field(default_factory=list)
    # True when the record carried a reviews list: only then are the place's excerpts replaced
    # (a ratings-only pull must not wipe them).
    reviews_given: bool = False

    def facts(self) -> dict:
        """What we keep in place_sources.raw_facts: the vendor's facts, never review text."""
        return {
            "name": self.name,
            "categories": self.vendor_categories,
            "address": self.address,
            "phone": self.phone,
            "website": self.website,
            "status": self.status,
            "price_band": self.price_band,
        }


@dataclass
class VendorReviews:
    """Review excerpts for one place from a reviews-only vendor file (no place facts)."""

    vendor_id: str
    excerpts: list[Excerpt] = field(default_factory=list)
    fetched_at: datetime | None = None
