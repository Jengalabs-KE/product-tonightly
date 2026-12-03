"""Partner feeds: a feed a partner sends or allows, described by a small settings file.

The settings file (JSON) is named in the source option `settings`. It holds:
`partner` (name, used in the credit "via <partner>"), `format` (json, csv or ical),
`location` (a file path, or an http(s) address read through the fetcher),
`kind` (event or place; iCal is always event), `fields` (our field name -> the
feed's field name), and optionally `records_path` (dotted path to the list in a
JSON feed) and `licence`.

Rows are read only through `fields`, so a column nobody mapped (a name, a phone
number, an email) never reaches an item. Text kept goes through `privacy.scrub`.
A bad row is reported in `self.errors` and skipped; bad settings give one clear
error and no items. Only facts and the credit are stored.
"""

from __future__ import annotations

import csv
import io
import json
import math
from pathlib import Path
from typing import Any

from .. import privacy
from ..models import ItemKind, RawItem, SourceType, stable_id
from .base import BaseAdapter
from .feeds import FeedAdapter, _parse_any_date, first, parse_dt, parse_ics, text_flags

FORMATS = ("json", "csv", "ical")
KINDS = {"event": ItemKind.EVENT, "place": ItemKind.PLACE}
DEFAULT_LICENCE = "partner-feed-agreement"

# Our field names a partner may map, per kind, grouped by how each is cleaned.
TEXT = {
    ItemKind.EVENT: {"title", "venue_name", "address", "currency", "age_limit", "area", "organiser"},
    ItemKind.PLACE: {"name", "address", "area", "category"},
}
LINKS = {ItemKind.EVENT: {"ticket_url"}, ItemKind.PLACE: {"website"}}
DATES = {ItemKind.EVENT: {"start", "end"}, ItemKind.PLACE: set()}
NUMBERS = {ItemKind.EVENT: {"lat", "lng", "price_min", "price_max"}, ItemKind.PLACE: {"lat", "lng"}}
BOOLS = {ItemKind.EVENT: {"is_free", "all_day"}, ItemKind.PLACE: set()}
LISTS = {ItemKind.EVENT: {"source_categories"}, ItemKind.PLACE: set()}
REQUIRED = {ItemKind.EVENT: ("title", "start"), ItemKind.PLACE: ("name",)}
ICAL_KEEP = ("title", "start", "end", "all_day", "venue_name", "address", "lat", "lng", "ticket_url",
             "organiser", "ical_status", "source_categories", "series_id", "online", "location_hidden")


class SettingsError(ValueError):
    pass


def _allowed(kind: ItemKind) -> set[str]:
    return TEXT[kind] | LINKS[kind] | DATES[kind] | NUMBERS[kind] | BOOLS[kind] | LISTS[kind]


class PartnerFeedAdapter(BaseAdapter):
    """One partner feed. Option: `settings` (path to the JSON settings file)."""

    name = "partner"

    # ---------------------------------------------------------------- settings
    def load_settings(self) -> tuple[dict[str, Any], Path]:
        ref = self.opt.get("settings")
        if not ref or not isinstance(ref, str):
            raise SettingsError("no `settings` option (path to the partner settings file)")
        path = self.path(ref)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            raise SettingsError(f"settings file not found: {ref}") from None
        except (OSError, ValueError) as e:
            raise SettingsError(f"settings file {ref} cannot be read as JSON ({e})") from None
        if not isinstance(data, dict):
            raise SettingsError(f"settings file {ref} must hold one JSON object")
        partner = data.get("partner")
        if not isinstance(partner, str) or not partner.strip():
            raise SettingsError(f"settings file {ref}: `partner` (a name) is required")
        fmt = str(data.get("format", "")).lower()
        if fmt not in FORMATS:
            raise SettingsError(f"settings file {ref}: `format` must be one of {', '.join(FORMATS)}")
        location = data.get("location")
        if not isinstance(location, str) or not location.strip():
            raise SettingsError(f"settings file {ref}: `location` (file path or address) is required")
        kind = "event" if fmt == "ical" else str(data.get("kind", "event")).lower()
        if kind not in KINDS:
            raise SettingsError(f"settings file {ref}: `kind` must be event or place")
        data["format"], data["kind"], data["partner"] = fmt, kind, partner.strip()
        if fmt != "ical":
            fields = data.get("fields")
            if not isinstance(fields, dict) or not fields:
                raise SettingsError(f"settings file {ref}: `fields` (our field -> feed field) is required")
            bad = sorted(k for k in fields if k not in _allowed(KINDS[kind]) and k != "external_id")
            if bad:
                raise SettingsError(f"settings file {ref}: unknown field(s) {', '.join(bad)} for kind {kind}")
            if any(not isinstance(v, str) or not v for v in fields.values()):
                raise SettingsError(f"settings file {ref}: every `fields` value must be a feed field name")
            missing = [k for k in REQUIRED[KINDS[kind]] if k not in fields]
            if missing:
                raise SettingsError(f"settings file {ref}: `fields` must map {', '.join(missing)}")
        return data, path.parent

    def read_location(self, location: str, base: Path) -> str:
        if location.lower().startswith(("http://", "https://")):
            return self.ctx.fetcher.get(location).text
        p = Path(location)
        p = p if p.is_absolute() else base / p
        try:
            return p.read_text(encoding="utf-8-sig")
        except FileNotFoundError:
            raise SettingsError(f"feed file not found: {location}") from None

    # ---------------------------------------------------------------- fetch
    def fetch(self) -> list[RawItem]:
        sid = self.source.id
        try:
            settings, base = self.load_settings()
            text = self.read_location(settings["location"], base)
        except SettingsError as e:
            self.errors.append(f"{sid}: {e}")
            return []
        except Exception as e:  # noqa: BLE001 (a feed that cannot be read gives an error, not a crash)
            self.errors.append(f"{sid}: feed cannot be read ({type(e).__name__}: {e})")
            return []
        fmt = settings["format"]
        if fmt == "ical":
            return self.from_ical(settings, text)
        try:
            rows = self.json_rows(settings, text) if fmt == "json" else self.csv_rows(text)
        except SettingsError as e:
            self.errors.append(f"{sid}: {e}")
            return []
        items: list[RawItem] = []
        for n, row in enumerate(rows, 1):
            try:
                items.append(self.row_item(settings, row))
            except (ValueError, TypeError, KeyError) as e:
                self.errors.append(f"{sid}: row {n} skipped ({e})")
        return items

    # ---------------------------------------------------------------- readers
    def json_rows(self, settings: dict[str, Any], text: str) -> list[Any]:
        try:
            data = json.loads(text)
        except ValueError as e:
            raise SettingsError(f"feed is not valid JSON ({e})") from None
        for part in filter(None, str(settings.get("records_path") or "").split(".")):
            if not isinstance(data, dict) or part not in data:
                raise SettingsError(f"`records_path` {settings['records_path']!r} not found in the feed")
            data = data[part]
        if not isinstance(data, list):
            raise SettingsError("the feed records are not a list (check `records_path`)")
        return data

    def csv_rows(self, text: str) -> list[Any]:
        reader = csv.DictReader(io.StringIO(text))
        if not reader.fieldnames:
            raise SettingsError("feed has no CSV header row")
        return list(reader)

    # ---------------------------------------------------------------- rows
    def row_item(self, settings: dict[str, Any], row: Any) -> RawItem:
        if not isinstance(row, dict):
            raise ValueError("not a record")
        kind = KINDS[settings["kind"]]
        fields: dict[str, Any] = {}
        evidence: dict[str, str] = {}
        ext = None
        raw: dict[str, str] = {}  # text before scrubbing, read only for the flags and then dropped
        for ours, theirs in settings["fields"].items():
            value = row.get(theirs)
            if value is None or (isinstance(value, str) and not value.strip()):
                continue
            if ours == "external_id":
                ext = str(value).strip()
                if "@" in ext:  # may be an email address: keep a hash, as on the iCal path
                    ext = stable_id("partner", self.source.id, ext)
                continue
            if ours in TEXT[kind]:
                raw[ours] = str(value)
            fields[ours] = self.clean(kind, ours, value)
            evidence[ours] = f"partner:{theirs}"
        for key in REQUIRED[kind]:
            if fields.get(key) in (None, "", []):
                raise ValueError(f"missing {key}")
        if "organiser" in fields and not privacy.looks_like_organisation(fields["organiser"]):
            del fields["organiser"]  # may be a private person
            evidence.pop("organiser", None)
        label = fields.get("title") or fields.get("name")
        ext = ext or stable_id("partner", self.source.id, label, fields.get("start"))
        # The same always-human checks as every other adapter (children's, private and personal-payment events),
        # read from the text before scrubbing, since a personal M-Pesa ask needs its phone number to be seen.
        title = raw.get("title") or raw.get("name") or str(label)
        about = " ".join(v for k, v in raw.items() if k not in ("title", "name"))
        flags = text_flags(title, about)
        return self.make_item(settings, kind, fields, evidence, ext, flags)

    def clean(self, kind: ItemKind, key: str, value: Any) -> Any:
        if key in TEXT[kind]:
            return privacy.scrub(str(value)) or None
        if key in LINKS[kind]:
            link = privacy.safe_link(str(value))
            if not link:
                raise ValueError(f"{key} is not a safe link")
            return link
        if key in DATES[kind]:
            d = _parse_any_date(str(value).strip(), self.ctx.city.tz)
            if d is None:
                raise ValueError(f"{key} is not a date")
            return d
        if key in NUMBERS[kind]:
            number = float(str(value).strip().replace(",", ""))
            if not math.isfinite(number):
                raise ValueError(f"{key} is not a number")
            return number
        if key in BOOLS[kind]:
            v = str(value).strip().lower()
            if v in ("1", "true", "yes", "y"):
                return True
            if v in ("0", "false", "no", "n"):
                return False
            raise ValueError(f"{key} is not yes or no")
        if key in LISTS[kind]:
            parts = value if isinstance(value, list) else str(value).split(",")
            return [privacy.scrub(str(p)) for p in parts if str(p).strip()]
        raise ValueError(f"unknown field {key}")

    # ---------------------------------------------------------------- items
    def make_item(self, settings, kind, fields, evidence, external_id, flags=None) -> RawItem:
        partner = settings["partner"]
        fields = {**fields, "partner": partner, "credit": f"via {partner}"}
        # normalise.py keeps evidence keys whose field is filled, so the credit reaches the stored Event or Place.
        evidence = {**evidence, "partner": partner, "credit": f"via {partner}"}
        return RawItem(
            source=self.source.id,
            source_type=SourceType.PARTNER_FEED,
            url=settings["location"],
            licence=settings.get("licence") or self.source.licence or DEFAULT_LICENCE,
            fetched_at=self.ctx.now,
            kind=kind,
            fields=fields,
            evidence=evidence,
            flags=set(flags or ()),
            external_id=external_id,
        )

    # ---------------------------------------------------------------- iCal
    def from_ical(self, settings: dict[str, Any], text: str) -> list[RawItem]:
        sid = self.source.id
        body = text.lstrip("﻿ \r\n\t")
        if not body.startswith("BEGIN:VCALENDAR"):
            self.errors.append(f"{sid}: feed is not iCal")
            return []
        # Reuse the shared iCal reader; keep only what a partner event may carry (never `_text`).
        reader = FeedAdapter(self.source, self.ctx)
        reader.errors = self.errors
        try:
            parsed = reader.from_ics(settings["location"], body)
            _, vevents = parse_ics(body)
        except Exception as e:  # noqa: BLE001
            self.errors.append(f"{sid}: iCal feed cannot be read ({type(e).__name__}: {e})")
            return []
        for ev in vevents:
            start, _ = parse_dt(first(ev, "DTSTART"), self.ctx.city.tz)
            summary = first(ev, "SUMMARY")
            if start is None or not summary or not summary.value.strip():
                uid = first(ev, "UID")
                self.errors.append(f"{sid}: event {uid.value if uid else '(no id)'} skipped (missing title or start date)")
        items: list[RawItem] = []
        for raw in parsed:
            f = {k: raw.fields[k] for k in ICAL_KEEP if k in raw.fields}
            if not (f.get("title") or "").strip():
                continue
            for k in ("title", "venue_name", "address"):
                if f.get(k):
                    f[k] = privacy.scrub(f[k])
            if f.get("ticket_url"):
                f["ticket_url"] = privacy.safe_link(f["ticket_url"])
            if f.get("organiser"):
                f["organiser"] = privacy.scrub(f["organiser"])
                if not privacy.looks_like_organisation(f["organiser"]):
                    del f["organiser"]
            if f.get("source_categories"):
                f["source_categories"] = [privacy.scrub(c) for c in f["source_categories"]]
            ev_map = {k: v for k, v in raw.evidence.items() if f.get(k) not in (None, "", [])}
            ext = raw.external_id
            if ext and "@" in ext:  # an iCal UID is often an address; keep a repeatable hash instead
                ext = stable_id("partner", sid, ext)
            items.append(self.make_item(settings, ItemKind.EVENT, f, ev_map, ext, flags=raw.flags))
        return items
