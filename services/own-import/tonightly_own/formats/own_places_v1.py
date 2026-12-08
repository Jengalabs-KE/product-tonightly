"""`own-places-v1`: one place per line (plan/20 section 2.2, "Places").

Read: external_id, name, lat, lng, category_raw, address, locality, country, website, instagram,
hours, status, price_band, rating, rating_count, spread, page_url, fetched_at.
Never read, even if present: phone, WhatsApp, e-mail, owner name, photos, reviewer data, follower
lists, "people also visited", popular times, menus.
"""

from __future__ import annotations

from typing import Any

from ..model import STATUSES, OwnPlace
from ..shared import categories, clean
from .base import (
    Plugin,
    RecordError,
    choice,
    count,
    fetched,
    number,
    public_page,
    required_text,
    venue_instagram,
    venue_website,
    week_hours,
)


class OwnPlacesV1(Plugin):
    name = "own-places-v1"
    kind = "places"
    ALLOWED = (
        "external_id",
        "name",
        "lat",
        "lng",
        "category_raw",
        "address",
        "locality",
        "country",
        "website",
        "instagram",
        "hours",
        "status",
        "price_band",
        "rating",
        "rating_count",
        "spread",
        "page_url",
        "fetched_at",
    )

    def parse(self, rec: dict[str, Any]) -> OwnPlace:
        ext = required_text(rec, "external_id", 200)
        name = clean.scrub(required_text(rec, "name", 200))
        if not name or name == clean.REMOVED:
            raise RecordError("no name")
        lat = number(rec, "lat", -90, 90, required=True)
        lng = number(rec, "lng", -180, 180, required=True)
        if lat == 0 and lng == 0:
            raise RecordError("location out of range")
        raw_cat = clean.text(rec.get("category_raw"), 120)
        category, sub = categories.classify(raw_cat, [])
        country = clean.text(rec.get("country"), 2)
        price = rec.get("price_band")
        if price is not None and (isinstance(price, bool) or not isinstance(price, int) or not 1 <= price <= 4):
            raise RecordError("price_band is not 1 to 4")
        rating = number(rec, "rating", 0, 5)
        n = count(rec, "rating_count")
        return OwnPlace(
            external_id=ext,
            name=name,
            lat=float(lat),
            lng=float(lng),
            fetched_at=fetched(rec),
            category=category,
            subcategory=sub,
            address=clean.text(rec.get("address"), 300),
            locality=clean.text(rec.get("locality"), 120),
            country=country.upper() if country and country.isalpha() and len(country) == 2 else None,
            website=venue_website(rec.get("website")),
            instagram=venue_instagram(rec.get("instagram")),
            hours=week_hours(rec.get("hours")),
            status=choice(rec, "status", STATUSES, default="open"),
            price_band=price,
            rating=round(rating, 2) if rating is not None and n else None,
            rating_count=n if rating is not None else None,
            spread=_spread(rec.get("spread")),
            page_url=public_page(rec.get("page_url")),
        )


def _spread(value: object) -> dict[str, int] | None:
    if not isinstance(value, dict):
        return None
    out = {}
    for k in ("1", "2", "3", "4", "5"):
        n = clean.count(value.get(k))
        if n is not None:
            out[k] = n
    return out or None
