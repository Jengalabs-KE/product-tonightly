"""Apify "Google Maps Scraper" dataset items (actor compass/crawler-google-places).

The documented output shape, one item per place:
  title, placeId, categoryName, categories[], address, street, city, neighborhood, countryCode,
  location{lat,lng}, phone, phoneUnformatted, website, totalScore, reviewsCount,
  reviewsDistribution{oneStar..fiveStar}, openingHours[{day,hours}], price, permanentlyClosed,
  temporarilyClosed, scrapedAt, url, imageUrls[], reviews[{name, reviewerId, reviewerUrl,
  reviewerPhotoUrl, text, textTranslated, stars, publishedAtDate, reviewUrl, responseFromOwnerText,
  reviewImageUrls, ...}], and more we do not read.

We read only the keys named in this file. Reviewer names, IDs, links and photos, place photos,
owner replies and review links are never read, so they cannot be kept by mistake.
"""

from __future__ import annotations

from typing import Any

from .. import categories, clean, hours, price
from ..model import VendorPlace
from .base import Plugin, RecordError

_SPREAD_KEYS = {"oneStar": "1", "twoStar": "2", "threeStar": "3", "fourStar": "4", "fiveStar": "5"}


def spread(value: object) -> dict[str, int] | None:
    if not isinstance(value, dict):
        return None
    out = {}
    for k, ours in _SPREAD_KEYS.items():
        n = clean.count(value.get(k))
        if n is not None:
            out[ours] = n
    return out or None


def excerpts(reviews: object) -> list:
    if not isinstance(reviews, list):
        return []
    found = []
    for r in reviews:
        if not isinstance(r, dict):
            continue
        # The original text only; a machine translation is not the reviewer's words.
        found.append(
            clean.excerpt(r.get("text"), clean.stars(r.get("stars")), clean.parse_day(r.get("publishedAtDate")))
        )
    return clean.pick_excerpts(found)


class ApifyGoogleMaps(Plugin):
    name = "apify-google-maps"
    kind = "places"
    source_key = "vendor.apify"
    source_name = "Apify Google Maps export (bought data, founder's risk)"
    source_url = "https://apify.com/compass/crawler-google-places"

    def parse(self, record: dict[str, Any]) -> VendorPlace | None:
        vendor_id = clean.text(record.get("placeId"), 200)
        name = clean.text(record.get("title"), 200)
        if not vendor_id:
            raise RecordError("no placeId")
        if not name:
            raise RecordError("no title")
        loc = record.get("location")
        if not isinstance(loc, dict):
            raise RecordError("no location")
        lat, lng = loc.get("lat"), loc.get("lng")
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (lat, lng)):
            raise RecordError("location is not numbers")
        if not (-90 <= lat <= 90 and -180 <= lng <= 180) or (lat == 0 and lng == 0):
            raise RecordError("location out of range")
        others = [c for c in (record.get("categories") or []) if isinstance(c, str)]
        main = record.get("categoryName") if isinstance(record.get("categoryName"), str) else None
        category, sub = categories.classify(main, others)
        status = "open"
        if record.get("permanentlyClosed") is True:
            status = "closed_permanently"
        elif record.get("temporarilyClosed") is True:
            status = "closed_temporarily"
        country = clean.text(record.get("countryCode"), 2)
        rating = clean.stars(record.get("totalScore"))
        n = clean.count(record.get("reviewsCount"))
        return VendorPlace(
            vendor_id=vendor_id,
            name=name,
            lat=float(lat),
            lng=float(lng),
            category=category,
            subcategory=sub,
            address=clean.text(record.get("address")),
            locality=clean.text(record.get("neighborhood"), 120) or clean.text(record.get("city"), 120),
            country=country.upper() if country and country.isalpha() and len(country) == 2 else None,
            phone=clean.phone(record.get("phoneUnformatted") or record.get("phone")),
            website=clean.website(record.get("website")),
            hours=hours.parse_week(record.get("openingHours")),
            status=status,
            price_band=price.band(record.get("price")),
            rating=rating if n else None,
            rating_count=n if rating is not None else None,
            spread=spread(record.get("reviewsDistribution")),
            excerpts=excerpts(record.get("reviews")),
            reviews_given=isinstance(record.get("reviews"), list) and len(record["reviews"]) > 0,
            fetched_at=clean.parse_time(record.get("scrapedAt")),
            vendor_categories=([main] if main else []) + [c for c in others if c != main][:5],
        )
