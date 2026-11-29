"""Vendor import: Google Maps places and reviews bought from a data vendor.

Founder's decision (docs/product/08, option B, 29 Nov 2026), at his own risk.
No vendor key yet, so this reads the vendor's export file (JSON) from disk.
Each vendor is a plug-in that maps its fields to ours; swap by config
(`format = "apify-google-maps"`).

Rules applied on import (docs/product/08, "How we use vendor data"):
- no reviewer identity: names, photos, profile links and reviewer IDs dropped;
- review text only if the city's `vendor_review_text` switch is on, at most
  5 excerpts of 300 characters, shown as "A Google Maps reviewer";
- photos are dropped (links expire, hotlinking is risky);
- every item carries licence class `vendor-google-maps` so the whole source
  can be purged in one job.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any, Callable

from .. import privacy
from ..models import ItemKind, RawItem, SourceType, stable_id
from .base import BaseAdapter
from .feeds import _parse_any_date

MAX_EXCERPTS = 5
MAX_EXCERPT_CHARS = 300
VENDOR_LICENCE = "vendor-google-maps"


def _apify_google_maps(rec: dict[str, Any], review_text_on: bool, tz) -> dict[str, Any] | None:
    """Map one record of Apify's Google Maps Scraper output (compass/crawler-google-places)."""
    name = (rec.get("title") or "").strip()
    if not name:
        return None
    loc = rec.get("location") or {}
    cats = [c for c in ([rec.get("categoryName")] + list(rec.get("categories") or [])) if c]
    hours = []
    for h in rec.get("openingHours") or []:
        if isinstance(h, dict) and h.get("day"):
            hours.append(f"{h['day'][:3]} {h.get('hours', '')}".strip())
    dist = rec.get("reviewsDistribution") or {}
    distribution = {k: int(v) for k, v in dist.items() if isinstance(v, (int, float))}
    reviews = rec.get("reviews") or []
    dates = sorted(d for d in (_parse_any_date(r.get("publishedAtDate") or "", tz) for r in reviews) if d)
    excerpts = []
    if review_text_on:
        for r in reviews:
            text = (r.get("text") or "").strip()
            if not text:
                continue
            excerpts.append(
                {
                    "author": "A Google Maps reviewer",
                    "stars": r.get("stars"),
                    "date": r.get("publishedAtDate"),
                    "text": (privacy.scrub(text) or "")[:MAX_EXCERPT_CHARS],
                    "link": rec.get("url"),  # link to the place, never to the reviewer
                }
            )
            if len(excerpts) >= MAX_EXCERPTS:
                break
    status = "open"
    if rec.get("permanentlyClosed"):
        status = "closed"
    elif rec.get("temporarilyClosed"):
        status = "temporarily_closed"
    return {
        "name": name,
        "google_categories": cats,
        "google_place_id": rec.get("placeId"),
        "maps_url": rec.get("url"),
        "address": rec.get("address"),
        "area": rec.get("neighborhood"),
        "lat": loc.get("lat"),
        "lng": loc.get("lng"),
        "phone": rec.get("phoneUnformatted") or rec.get("phone"),
        "website": rec.get("website"),
        "hours": hours,
        "price_level": rec.get("price"),
        "rating": rec.get("totalScore"),
        "review_count": rec.get("reviewsCount"),
        "rating_distribution": distribution,
        "review_dates": [dates[0].date().isoformat(), dates[-1].date().isoformat()] if dates else [],
        "review_excerpts": excerpts,
        "vendor_status": status,
        "scraped_at": rec.get("scrapedAt"),
    }


FORMATS: dict[str, Callable[[dict[str, Any], bool, Any], dict[str, Any] | None]] = {
    "apify-google-maps": _apify_google_maps,
}

# Fields from vendor exports we must never keep, even if a mapper forgets.
FORBIDDEN_KEYS = re.compile(r"reviewer|profile|author|userName|imageUrls?|photo", re.I)


class VendorAdapter(BaseAdapter):
    """Options: `file` (vendor export, JSON list), `format` (plug-in name), `vendor` (label)."""

    name = "vendor"

    def fetch(self) -> list[RawItem]:
        fmt = self.opt.get("format", "apify-google-maps")
        mapper = FORMATS.get(fmt)
        if mapper is None:
            self.errors.append(f"{self.source.id}: unknown vendor format {fmt!r}")
            return []
        path = self.path(self.opt.get("file", ""))
        if not path.is_file():
            self.errors.append(f"{self.source.id}: vendor file {path} not found (no vendor key yet; drop an export here)")
            return []
        try:
            records = json.loads(path.read_text())
        except (OSError, ValueError) as e:
            self.errors.append(f"{self.source.id}: vendor file {path.name} is not valid JSON ({e})")
            return []
        if isinstance(records, dict):
            records = records.get("items", [])
        if not isinstance(records, list):
            self.errors.append(f"{self.source.id}: vendor file {path.name} is not a list of records")
            return []
        tz = self.ctx.city.tz
        review_on = self.ctx.city.vendor_review_text
        items = []
        for n, rec in enumerate(records):
            try:
                mapped = mapper(rec, review_on, tz) if isinstance(rec, dict) else None
            except (KeyError, TypeError, ValueError, AttributeError) as e:
                self.errors.append(f"{self.source.id}: record {n} skipped ({type(e).__name__}: {e})")
                continue
            if not mapped:
                continue
            mapped = {k: v for k, v in mapped.items() if not FORBIDDEN_KEYS.search(k)}
            if not self.ctx.city.in_bbox(mapped.get("lat"), mapped.get("lng")):
                continue
            fetched = _parse_any_date(mapped.get("scraped_at") or "", tz) or self.ctx.now
            items.append(
                RawItem(
                    source=self.source.id,
                    source_type=SourceType.VENDOR,
                    url=mapped.get("maps_url") or f"vendor:{self.opt.get('vendor', fmt)}",
                    licence=self.source.licence or VENDOR_LICENCE,
                    fetched_at=fetched if isinstance(fetched, datetime) else self.ctx.now,
                    kind=ItemKind.PLACE,
                    fields=mapped,
                    evidence={k: f"{fmt}:{k}" for k in ("name", "address", "lat", "phone", "hours", "rating")},
                    flags={"bulk_base_load"},
                    external_id=mapped.get("google_place_id") or stable_id("vnd", mapped["name"], mapped.get("lat")),
                )
            )
        return items
