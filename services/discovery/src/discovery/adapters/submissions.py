"""User, venue and promoter submissions (the "Submit" form, J2).

Payload shape (one JSON object per file, or a list):

    {
      "id": "sub-001",
      "kind": "event" | "place" | "venue_change",
      "submitted_by": {"role": "user" | "venue" | "claimed_venue" | "promoter"},
      "consent": true,
      "received_at": "2026-12-01T10:00:00+03:00",
      "fields": { ... event or place fields ... }
    }

The submitter's own name, phone and email are never read into the pipeline.
Phone numbers are kept only on a place submitted by the venue itself
(a business number); everywhere else they are removed.
"""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from .. import privacy
from ..models import ItemKind, RawItem, SourceType, stable_id
from .base import BaseAdapter
from .feeds import _parse_any_date, short_text, text_flags

ROLE_TYPES = {
    "claimed_venue": SourceType.CLAIMED_VENUE,
    "venue": SourceType.VENUE_SUBMISSION,
    "promoter": SourceType.PROMOTER_SUBMISSION,
    "user": SourceType.USER_SUBMISSION,
}

EVENT_KEYS = {
    "title", "start", "end", "venue_name", "address", "lat", "lng", "price_min", "price_max",
    "currency", "is_free", "ticket_url", "organiser", "performers", "age_limit", "category",
    "dress_code", "notes",
}
PLACE_KEYS = {
    "name", "category", "address", "lat", "lng", "phone", "website", "instagram", "hours",
    "price_level", "change_type", "change_date", "notes",
}


NUMBER_KEYS = {"lat", "lng", "price_min", "price_max"}
LIST_KEYS = {"performers", "hours"}
BOOL_KEYS = {"is_free"}


def _clean_types(raw: dict[str, Any]) -> dict[str, Any]:
    """Form input is untrusted: keep each field only in the type we expect."""
    out: dict[str, Any] = {}
    for k, v in raw.items():
        if v is None:
            continue
        if k in NUMBER_KEYS:
            try:
                out[k] = float(v)
            except (TypeError, ValueError):
                continue
        elif k in LIST_KEYS:
            items = [v] if isinstance(v, str) else v if isinstance(v, list) else []
            out[k] = [str(x).strip()[:120] for x in items if isinstance(x, (str, int, float)) and str(x).strip()][:20]
        elif k in BOOL_KEYS:
            if isinstance(v, bool):
                out[k] = v
        elif isinstance(v, str):
            out[k] = v.strip()[:500]
    return out


class SubmissionsAdapter(BaseAdapter):
    """Options: `dir` (inbox folder of JSON payloads)."""

    name = "submissions"

    def fetch(self) -> list[RawItem]:
        inbox = self.path(self.opt.get("dir", "inbox/submissions"))
        if not inbox.is_dir():
            self.errors.append(f"{self.source.id}: submissions inbox {inbox} not found")
            return []
        items = []
        for p in sorted(inbox.glob("*.json")):
            try:
                data = json.loads(p.read_text())
            except (OSError, ValueError) as e:
                self.errors.append(f"{self.source.id}: {p.name} is not valid JSON ({e}); skipped")
                continue
            for payload in data if isinstance(data, list) else [data]:
                try:
                    item = self.from_payload(payload, origin=f"submission:{p.stem}") if isinstance(payload, dict) else None
                except (KeyError, TypeError, ValueError, AttributeError) as e:
                    self.errors.append(f"{self.source.id}: {p.name}: bad payload ({e}); skipped")
                    continue
                if item:
                    items.append(item)
        return items

    def from_payload(self, payload: dict[str, Any], origin: str = "submission:form") -> RawItem | None:
        if not payload.get("consent"):
            self.errors.append(f"{self.source.id}: {payload.get('id', origin)} has no consent; skipped")
            return None
        role = (payload.get("submitted_by") or {}).get("role", "user")
        source_type = ROLE_TYPES.get(role, SourceType.USER_SUBMISSION)
        try:
            kind = ItemKind(payload.get("kind", "event"))
        except ValueError:
            self.errors.append(f"{self.source.id}: {payload.get('id', origin)} has an unknown kind")
            return None
        allowed = EVENT_KEYS if kind == ItemKind.EVENT else PLACE_KEYS
        raw = _clean_types({k: v for k, v in (payload.get("fields") or {}).items() if k in allowed})
        notes = str(raw.pop("notes", "") or "")
        flags = text_flags(str(raw.get("title") or raw.get("name") or ""), notes)
        # Phones: business number only, and only from the venue itself.
        if kind != ItemKind.EVENT and role in ("venue", "claimed_venue"):
            raw["phone"] = privacy.normalise_business_phone(raw.get("phone"))
        else:
            raw.pop("phone", None)
        tz = self.ctx.city.tz
        for key in ("start", "end", "change_date"):
            if isinstance(raw.get(key), str):
                raw[key] = _parse_any_date(raw[key], tz)
        if kind == ItemKind.EVENT and raw.get("start") is None:
            flags.add("date_missing")
        received = _parse_any_date(str(payload.get("received_at") or ""), tz)
        raw["_text"] = short_text(notes)
        return RawItem(
            source=self.source.id,
            source_type=source_type,
            url=origin,
            licence="submitted-with-consent",
            fetched_at=received if isinstance(received, datetime) else self.ctx.now,
            kind=kind,
            fields=raw,
            evidence={k: f"form:{k}" for k in raw if not k.startswith("_")},
            flags=flags | {f"submitted_by_{role}"},
            external_id=str(payload.get("id") or stable_id("sub", json.dumps(payload, sort_keys=True, default=str))),
        )
