"""Apify "Google Maps Reviews Scraper" dataset items (actor compass/Google-Maps-Reviews-Scraper).

The documented output shape is one item per review, each repeating its place:
  placeId, title, url, address, totalScore, reviewsCount, categoryName,
  reviewId, reviewerId, reviewerUrl, name, reviewerPhotoUrl, reviewerNumberOfReviews,
  isLocalGuide, text, textTranslated, publishedAtDate, stars, likesCount, reviewUrl,
  responseFromOwnerText, reviewImageUrls, and more we do not read.

Each item gives at most one excerpt for an existing place; the reader groups them by place.
Reviewer fields are never read.
"""

from __future__ import annotations

from typing import Any

from .. import clean
from ..model import VendorReviews
from .base import Plugin, RecordError


class ApifyGoogleMapsReviews(Plugin):
    name = "apify-google-maps-reviews"
    kind = "reviews"
    source_key = "vendor.apify"
    source_name = "Apify Google Maps export (bought data, founder's risk)"
    source_url = "https://apify.com/compass/crawler-google-places"

    def parse(self, record: dict[str, Any]) -> VendorReviews | None:
        vendor_id = clean.text(record.get("placeId"), 200)
        if not vendor_id:
            raise RecordError("no placeId")
        e = clean.excerpt(
            record.get("text"), clean.stars(record.get("stars")), clean.parse_day(record.get("publishedAtDate"))
        )
        return VendorReviews(
            vendor_id=vendor_id,
            excerpts=[e] if e else [],
            fetched_at=clean.parse_time(record.get("scrapedAt") or record.get("publishedAtDate")),
        )
