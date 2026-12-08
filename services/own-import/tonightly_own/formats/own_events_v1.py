"""`own-events-v1`: one event per line (plan/20 section 2.2, "Events").

Read: external_id, title, starts_at, ends_at, venue_external_id or venue_lat + venue_lng +
venue_name, category_raw, ticket_url, price_from, currency, page_url, fetched_at.
Never read: poster images, organiser or performer names, guest or "going" lists, comments, contact
numbers. Handles and numbers typed into a title are removed.
"""

from __future__ import annotations

import re
from typing import Any

from ..model import OwnEvent
from ..shared import clean
from .base import Plugin, RecordError, fetched, number, public_page, required_text, when

# Our top-level categories (public.is_category; events never 'other'), from the platform's label.
EVENT_TYPES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("nightlife", ("music", "concert", "jazz", "dj", "band", "gig", "party", "club", "night", "rave", "karaoke")),
    ("drinks", ("wine", "cocktail", "beer", "whisky", "tasting")),
    ("food", ("food", "brunch", "dinner", "lunch", "market", "chef")),
    ("culture", ("art", "exhibition", "gallery", "theatre", "theater", "film", "poetry", "comedy", "book")),
    ("wellness", ("yoga", "fitness", "run", "wellness", "sport", "match", "football", "rugby")),
    ("family", ("kids", "family", "children")),
    ("business", ("meetup", "talk", "workshop", "conference", "networking", "class")),
)


def event_type(label: str | None) -> str:
    v = (label or "").lower()
    for kind, words in EVENT_TYPES:
        if any(re.search(r"(?<![a-z])" + re.escape(w), v) for w in words):
            return kind
    return "events"


class OwnEventsV1(Plugin):
    name = "own-events-v1"
    kind = "events"
    ALLOWED = (
        "external_id",
        "title",
        "starts_at",
        "ends_at",
        "venue_external_id",
        "venue_lat",
        "venue_lng",
        "venue_name",
        "category_raw",
        "ticket_url",
        "price_from",
        "currency",
        "page_url",
        "fetched_at",
    )

    def parse(self, rec: dict[str, Any]) -> OwnEvent:
        ext = required_text(rec, "external_id", 200)
        title = clean.scrub(required_text(rec, "title", 200))
        if len(title.replace(clean.REMOVED, "").strip()) < 3:
            raise RecordError("no title")
        starts = when(rec, "starts_at", required=True)
        if starts is None:
            raise RecordError("no starts_at")
        ends = when(rec, "ends_at")
        if ends is not None and ends <= starts:
            raise RecordError("ends_at is not after starts_at")
        venue_ext = clean.text(rec.get("venue_external_id"), 200)
        lat = number(rec, "venue_lat", -90, 90)
        lng = number(rec, "venue_lng", -180, 180)
        vname = clean.text(rec.get("venue_name"), 200)
        if not venue_ext and (lat is None or lng is None or not vname):
            raise RecordError("no venue")
        raw_cat = clean.text(rec.get("category_raw"), 120)
        currency = clean.text(rec.get("currency"), 3)
        if currency and not re.fullmatch(r"[A-Za-z]{3}", currency):
            raise RecordError("currency is not a code")
        ticket = public_page(rec.get("ticket_url"))
        return OwnEvent(
            external_id=ext,
            title=title,
            starts_at=starts,
            ends_at=ends,
            fetched_at=fetched(rec),
            venue_external_id=venue_ext,
            venue_lat=lat,
            venue_lng=lng,
            venue_name=clean.scrub(vname) if vname else None,
            category=event_type(raw_cat),
            category_raw=raw_cat,
            ticket_url=ticket,
            price_from=number(rec, "price_from", 0, 10_000_000),
            currency=currency.upper() if currency else None,
            page_url=public_page(rec.get("page_url")),
        )
