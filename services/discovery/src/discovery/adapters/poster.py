"""Poster to event: a vision model reads a poster image into event fields.

No AI key yet, so this ships the interface, a stub reader that reads a saved
"reading" next to each poster, and the checks that will wrap the real model:
- the model's output is data, never instructions: only known fields, of the
  right type, are accepted (prompt injection guard, docs/product/16);
- a second, stronger pass runs when the first is unsure; if the two disagree on
  date, time or venue the item gets the "model disagreed" penalty;
- the image is never stored. We keep its SHA-256 so a repeat forward is spotted,
  and a poster link only when the promoter supplied it with consent.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Protocol

from .. import privacy
from ..models import ItemKind, RawItem, SourceType, stable_id
from .base import BaseAdapter
from .feeds import _parse_any_date, text_flags

ALLOWED_FIELDS: dict[str, type | tuple[type, ...]] = {
    "title": str,
    "start": str,
    "end": str,
    "venue_name": str,
    "address": str,
    "price_text": str,
    "price_min": (int, float),
    "price_max": (int, float),
    "currency": str,
    "ticket_url": str,
    "organiser": str,
    "performers": list,
    "age_limit": str,
    "dress_code": str,
    "payment_text": str,
}


@dataclass
class PosterReading:
    fields: dict[str, Any]
    confidence: float  # the reader's own overall confidence, 0 to 1
    model: str
    field_confidence: dict[str, float] = field(default_factory=dict)


class PosterReader(Protocol):
    """A vision model. `read` must return facts only; no tools, no browsing."""

    def read(self, image_path: Path, hint: dict[str, Any]) -> PosterReading: ...


class StubPosterReader:
    """Reads `<poster>.reading.json` (keys `first_pass`, optional `second_pass`)."""

    def __init__(self, pass_name: str = "first_pass"):
        self.pass_name = pass_name

    def read(self, image_path: Path, hint: dict[str, Any]) -> PosterReading:
        sidecar = image_path.with_suffix(image_path.suffix + ".reading.json")
        if not sidecar.exists():
            sidecar = image_path.with_suffix(".reading.json")
        data = json.loads(sidecar.read_text())
        p = data.get(self.pass_name)
        if p is None:
            raise LookupError(f"no {self.pass_name} in {sidecar}")
        return PosterReading(fields=p.get("fields", {}), confidence=float(p.get("confidence", 0)), model=f"stub:{self.pass_name}")


def validate_reading(reading: PosterReading) -> tuple[dict[str, Any], list[str]]:
    """Keep only allowed fields with the right types. Returns (fields, problems)."""
    clean: dict[str, Any] = {}
    problems: list[str] = []
    for k, v in reading.fields.items():
        expected = ALLOWED_FIELDS.get(k)
        if expected is None:
            problems.append(f"dropped unknown field {k!r}")
            continue
        if not isinstance(v, expected):
            problems.append(f"dropped {k!r}: wrong type")
            continue
        if isinstance(v, str):
            v = v.strip()[:300]
        if k == "performers":
            v = [str(x)[:80] for x in v if isinstance(x, str)][:10]
        clean[k] = v
    return clean, problems


def readings_disagree(a: dict[str, Any], b: dict[str, Any]) -> bool:
    for key in ("start", "venue_name"):
        va, vb = a.get(key), b.get(key)
        if va and vb and str(va).strip().lower() != str(vb).strip().lower():
            return True
    return False


class WhatsAppPostersAdapter(BaseAdapter):
    """Posters forwarded to the WhatsApp number live in the database (B22); the live writer queues them
    (writer.intake_posters). This adapter only gives that source a place in the city config."""

    name = "whatsapp_posters"

    def fetch(self) -> list[RawItem]:
        return []


class PosterAdapter(BaseAdapter):
    """Options: `dir` (inbox of poster submissions: `<id>.json` + image), `second_pass_below` (0.8)."""

    name = "poster"

    def __init__(self, source, ctx, reader: PosterReader | None = None, second: PosterReader | None = None):
        super().__init__(source, ctx)
        self.reader = reader or StubPosterReader("first_pass")
        self.second = second or StubPosterReader("second_pass")

    def fetch(self) -> list[RawItem]:
        inbox = self.path(self.opt.get("dir", "inbox/posters"))
        if not inbox.is_dir():
            self.errors.append(f"{self.source.id}: poster inbox {inbox} not found")
            return []
        items = []
        for meta_path in sorted(inbox.glob("*.json")):
            if meta_path.name.endswith(".reading.json"):
                continue
            try:
                item = self._one(meta_path)
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
                self.errors.append(f"{self.source.id}: {meta_path.name}: skipped ({e})")
                continue
            if item:
                items.append(item)
        return items

    def _one(self, meta_path: Path) -> RawItem | None:
        meta = json.loads(meta_path.read_text())
        if not meta.get("consent"):
            self.errors.append(f"{self.source.id}: {meta_path.name} has no consent; skipped")
            return None
        image = meta_path.parent / meta.get("image", "")
        digest = hashlib.sha256(image.read_bytes()).hexdigest() if image.is_file() else None
        try:
            first = self.reader.read(image, {"city": self.ctx.city.name})
        except (LookupError, OSError, ValueError) as e:
            self.errors.append(f"{self.source.id}: {meta_path.name}: reader failed ({e})")
            return None
        fields, problems = validate_reading(first)
        flags: set[str] = set()
        if problems:
            flags.add("reader_output_cleaned")
        threshold = float(self.opt.get("second_pass_below", 0.8))
        model = first.model
        if first.confidence < threshold:
            try:
                second = self.second.read(image, {"city": self.ctx.city.name})
                second_fields, _ = validate_reading(second)
                model = f"{first.model}+{second.model}"
                if readings_disagree(fields, second_fields):
                    flags.add("model_disagreed")
                else:
                    fields = {**fields, **second_fields}
            except (LookupError, OSError, ValueError):
                flags.add("second_pass_missing")
        tz = self.ctx.city.tz
        start = _parse_any_date(fields.get("start", ""), tz)
        end = _parse_any_date(fields.get("end", ""), tz)
        payment = fields.pop("payment_text", "")
        flags |= text_flags(fields.get("title", ""), payment)
        if start is None:
            flags.add("date_missing")
        elif "T" not in str(fields.get("start", "")):
            flags.add("date_ambiguous")
        role = meta.get("submitted_by", "user")
        source_type = {
            "claimed_venue": SourceType.CLAIMED_VENUE,
            "venue": SourceType.VENUE_SUBMISSION,
            "promoter": SourceType.PROMOTER_SUBMISSION,
        }.get(role, SourceType.POSTER)
        received = _parse_any_date(meta.get("received_at", ""), tz) or self.ctx.now
        out = {
            **{k: v for k, v in fields.items() if k not in ("start", "end")},
            "title": privacy.scrub(fields.get("title")) or "",
            "start": start,
            "end": end,
            "poster_sha256": digest,
            "poster_url": meta.get("poster_url") if role in ("claimed_venue", "venue", "promoter") and meta.get("reuse_consent") else None,
            "reader_model": model,
            "reader_confidence": first.confidence,
        }
        return RawItem(
            source=self.source.id,
            source_type=source_type,
            url=f"poster:{meta_path.stem}",
            licence="submitted-with-consent",
            fetched_at=received if isinstance(received, datetime) else self.ctx.now,
            kind=ItemKind.EVENT,
            fields=out,
            evidence={k: f"poster:{model}" for k in out if out.get(k) not in (None, "", [])},
            flags=flags,
            external_id=digest or stable_id("poster", meta_path.stem),
        )
