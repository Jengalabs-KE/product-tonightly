"""`own-reviews-v1`: one review excerpt per line, for a place we already hold (plan/20 section 2.2).

Read: external_id (the place's key), text, rating, review_date, fetched_at.
Never read: author name, author ID, profile link, author photo, review link, photos, owner reply,
likes, "local guide" level, machine translation. The text is scrubbed of contact details and
handles (B27's `clean.scrub`) and cut to 300 characters (`clean.cut`).
"""

from __future__ import annotations

from typing import Any

from ..model import OwnReview
from ..shared import clean
from .base import Plugin, RecordError, day, fetched, number, required_text


class OwnReviewsV1(Plugin):
    name = "own-reviews-v1"
    kind = "reviews"
    ALLOWED = ("external_id", "text", "rating", "review_date", "fetched_at")

    def parse(self, rec: dict[str, Any]) -> OwnReview:
        ext = required_text(rec, "external_id", 200)
        rating = number(rec, "rating", 1, 5)
        e = clean.excerpt(rec.get("text"), rating, day(rec, "review_date"))
        if e is None:
            raise RecordError("no usable text")
        return OwnReview(external_id=ext, excerpt=e, fetched_at=fetched(rec))
