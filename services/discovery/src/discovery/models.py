"""Shared shapes: what adapters return (RawItem) and the clean records (Event, Place).

Field names follow docs/product/16 (event fields, venue change fields) and
docs/product/08 (the place data model).
"""

from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import Any


class ItemKind(StrEnum):
    EVENT = "event"
    PLACE = "place"
    VENUE_CHANGE = "venue_change"


class SourceType(StrEnum):
    """Kinds of source, each with a starting reliability (docs/product/16, confidence score)."""

    CLAIMED_VENUE = "claimed_venue"
    PARTNER_FEED = "partner_feed"
    TICKETING = "ticketing"
    STRUCTURED_MARKUP = "structured_markup"
    CALENDAR_FEED = "calendar_feed"
    CURATED_SOCIAL = "curated_social"
    VENUE_WEBSITE = "venue_website"
    VENDOR = "vendor"
    NEWS = "news"
    VENUE_SUBMISSION = "venue_submission"
    PROMOTER_SUBMISSION = "promoter_submission"
    WEB_SEARCH = "web_search"
    USER_SUBMISSION = "user_submission"
    POSTER = "poster"


# Starting reliability per source type. Values from docs/product/16 where the doc
# names them; the rest are assumptions recorded in STATUS.md.
BASE_RELIABILITY: dict[SourceType, float] = {
    SourceType.CLAIMED_VENUE: 1.0,
    SourceType.PARTNER_FEED: 1.0,
    SourceType.TICKETING: 0.9,
    SourceType.STRUCTURED_MARKUP: 0.9,
    SourceType.CALENDAR_FEED: 0.8,  # assumption: an organiser's own published calendar
    SourceType.CURATED_SOCIAL: 0.75,
    SourceType.VENUE_WEBSITE: 0.75,
    SourceType.VENDOR: 0.8,  # assumption: bought Google Maps facts, good for existence
    SourceType.NEWS: 0.7,
    SourceType.VENUE_SUBMISSION: 0.75,  # assumption: unclaimed venue form
    SourceType.PROMOTER_SUBMISSION: 0.7,  # assumption
    SourceType.WEB_SEARCH: 0.5,
    SourceType.USER_SUBMISSION: 0.4,
    SourceType.POSTER: 0.4,  # a forwarded poster read by a model is a user mention
}

# Field precedence on merge: the most reliable source wins each field
# (claimed venue > ticketing page > structured markup > social post > web page).
PRECEDENCE: list[SourceType] = [
    SourceType.CLAIMED_VENUE,
    SourceType.PARTNER_FEED,
    SourceType.TICKETING,
    SourceType.STRUCTURED_MARKUP,
    SourceType.CALENDAR_FEED,
    SourceType.VENDOR,
    SourceType.VENUE_SUBMISSION,
    SourceType.PROMOTER_SUBMISSION,
    SourceType.CURATED_SOCIAL,
    SourceType.VENUE_WEBSITE,
    SourceType.NEWS,
    SourceType.WEB_SEARCH,
    SourceType.POSTER,
    SourceType.USER_SUBMISSION,
]


class Decision(StrEnum):
    PUBLISH = "publish"
    QUEUE = "queue"  # human check
    REJECT = "reject"  # held or dropped


class EventStatus(StrEnum):
    SCHEDULED = "scheduled"
    SOLD_OUT = "sold_out"
    CANCELLED = "cancelled"
    POSTPONED = "postponed"
    MOVED = "moved"
    REMOVED = "removed"  # the source page or post is gone


class PlaceStatus(StrEnum):
    OPEN = "open"
    OPENING_SOON = "opening_soon"
    TEMPORARILY_CLOSED = "temporarily_closed"
    CLOSED = "closed"


class ChangeType(StrEnum):
    OPENING = "opening"
    OPENING_SOON = "opening_soon"
    POP_UP = "pop_up"
    NEW_MENU = "new_menu"
    NEW_CHEF = "new_chef"
    RENOVATION = "renovation"
    TEMPORARY_CLOSURE = "temporary_closure"
    PERMANENT_CLOSURE = "permanent_closure"
    MOVED = "moved"


# Changes that always go to a human, whatever the score (docs/product/16).
ALWAYS_HUMAN_CHANGES = {
    ChangeType.OPENING_SOON,
    ChangeType.POP_UP,
    ChangeType.NEW_CHEF,
    ChangeType.TEMPORARY_CLOSURE,
    ChangeType.PERMANENT_CLOSURE,
    ChangeType.MOVED,
}


@dataclass
class RawItem:
    """One thing an adapter saw at one source, before cleaning.

    `fields` holds facts only, never long text copied from the source.
    `evidence` says where each field came from, for the human check.
    `flags` carries signals the rules need (for example `personal_mpesa`).
    """

    source: str
    source_type: SourceType
    url: str
    licence: str
    fetched_at: datetime
    kind: ItemKind
    fields: dict[str, Any]
    evidence: dict[str, str] = field(default_factory=dict)
    flags: set[str] = field(default_factory=set)
    external_id: str | None = None


@dataclass
class SourceLink:
    source: str
    source_type: SourceType
    url: str
    licence: str
    fetched_at: datetime
    external_id: str | None = None

    @property
    def reliability(self) -> float:
        return BASE_RELIABILITY[self.source_type]


@dataclass
class Event:
    id: str
    title: str
    start: datetime | None
    end: datetime | None
    timezone: str
    category: str
    subcategories: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    venue_name: str | None = None
    venue_place_id: str | None = None
    address: str | None = None
    area: str | None = None
    lat: float | None = None
    lng: float | None = None
    price_min: float | None = None
    price_max: float | None = None
    currency: str = "KES"
    is_free: bool | None = None
    ticket_url: str | None = None
    organiser: str | None = None
    performers: list[str] = field(default_factory=list)
    age_limit: str | None = None  # "18+", "21+", "all_ages", "family"
    status: EventStatus = EventStatus.SCHEDULED
    online: bool = False
    series_id: str | None = None
    short_description: str | None = None  # written by us, never copied
    sources: list[SourceLink] = field(default_factory=list)
    evidence: dict[str, str] = field(default_factory=dict)
    flags: set[str] = field(default_factory=set)
    first_seen: datetime | None = None
    last_checked: datetime | None = None
    kind: ItemKind = ItemKind.EVENT

    @property
    def display_name(self) -> str:
        return self.title


@dataclass
class Place:
    id: str
    name: str
    category: str
    subcategories: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    lat: float | None = None
    lng: float | None = None
    address: str | None = None
    area: str | None = None
    phone: str | None = None  # business phone only
    website: str | None = None
    instagram: str | None = None
    hours: list[str] = field(default_factory=list)
    price_level: str | None = None
    status: PlaceStatus = PlaceStatus.OPEN
    google_place_id: str | None = None
    rating: float | None = None  # third-party rating, labelled, never blended
    review_count: int | None = None
    rating_distribution: dict[str, int] = field(default_factory=dict)
    review_excerpts: list[dict[str, Any]] = field(default_factory=list)
    change_type: ChangeType | None = None  # set for venue changes
    change_date: datetime | None = None
    sources: list[SourceLink] = field(default_factory=list)
    evidence: dict[str, str] = field(default_factory=dict)
    flags: set[str] = field(default_factory=set)
    first_seen: datetime | None = None
    last_checked: datetime | None = None
    kind: ItemKind = ItemKind.PLACE

    @property
    def display_name(self) -> str:
        return self.name


Item = Event | Place


def stable_id(prefix: str, *parts: object) -> str:
    """A short, repeatable ID so the same source item gets the same ID on every run."""
    digest = hashlib.sha1("|".join("" if p is None else str(p) for p in parts).encode()).hexdigest()
    return f"{prefix}_{digest[:12]}"


def to_jsonable(obj: Any) -> Any:
    """Turn dataclasses, enums, sets and datetimes into plain JSON values."""
    if hasattr(obj, "__dataclass_fields__"):
        out = {k: to_jsonable(v) for k, v in asdict(obj).items()}
        if isinstance(obj, (Event, Place)):
            out["kind"] = str(obj.kind)
        return out
    if isinstance(obj, dict):
        return {str(k): to_jsonable(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [to_jsonable(v) for v in obj]
    if isinstance(obj, set):
        return sorted(to_jsonable(v) for v in obj)
    if isinstance(obj, datetime):
        return obj.isoformat()
    if isinstance(obj, StrEnum):
        return str(obj)
    return obj


def _dt_or_none(v: Any) -> datetime | None:
    return datetime.fromisoformat(v) if isinstance(v, str) and v else None


def item_from_json(d: dict[str, Any]) -> Item:
    """Rebuild an Event or Place from `to_jsonable` output."""
    d = dict(d)
    kind = ItemKind(d.pop("kind", "event"))
    d["sources"] = [
        SourceLink(
            source=s["source"],
            source_type=SourceType(s["source_type"]),
            url=s["url"],
            licence=s["licence"],
            fetched_at=datetime.fromisoformat(s["fetched_at"]),
            external_id=s.get("external_id"),
        )
        for s in d.get("sources", [])
    ]
    d["flags"] = set(d.get("flags", []))
    for key in ("first_seen", "last_checked", "start", "end", "change_date"):
        if key in d:
            d[key] = _dt_or_none(d[key])
    if kind == ItemKind.EVENT:
        d["status"] = EventStatus(d.get("status", "scheduled"))
        return Event(**d)
    d["status"] = PlaceStatus(d.get("status", "open"))
    if d.get("change_type"):
        d["change_type"] = ChangeType(d["change_type"])
    return Place(kind=kind, **d)
