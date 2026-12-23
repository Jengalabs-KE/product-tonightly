"""Partner feeds: the cleanest events and offers, from a feed a partner sends us or lets us read.

A partner feed is described by a small settings file (JSON). The source in the city config only points
at that file (`settings = "partner/rooftop.settings.json"`). The settings file says:

    {
      "partner": "Skyline Rooftop",          the name used in the credit: "via Skyline Rooftop"
      "format": "json" | "csv" | "ical",
      "feed": "rooftop-events.json",         a file next to this one, or an https address
      "licence": "partner-written-yes",      the licence class stored on every item
      "timezone": "Africa/Nairobi",          optional; times with no zone use it (default: the city's)
      "horizon_days": 365,                   optional; later events are left out (default 365)
      "records": "data.events",              optional (json); where the list of events sits
      "datetime_format": "%d/%m/%Y %H:%M",   optional; when the feed does not use ISO times
      "fields": {"title": "name", "start": "starts_at"}   optional (json, csv); our name -> their name
    }

The credit is exactly "via <partner>" and sits on every item, in `fields["credit"]` and in
`evidence["credit"]`. Trust comes from the source type: a partner source must be `partner_feed`
(reliability 1.0); any other type is refused. Nothing here contacts a partner: a feed given as a
file is read from disk, and a feed given as an address goes through the normal polite fetcher.

Facts only. The description column is read once to spot price, age limit and scam signals, then
dropped; it is never stored. A broken record (no title, no or bad start, malformed) is reported with
its number and skipped; the other records still load.
"""

from __future__ import annotations

import csv
import io
import json
import math
import re
from dataclasses import dataclass, field, replace
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from ..models import ItemKind, RawItem, SourceType, stable_id
from ..sites import no_parser_site
from .base import BaseAdapter
from .feeds import FeedAdapter, parse_dt, parse_ics, first, short_text, text_flags, unescape, unfold

#: our field names a feed column or key may be mapped to
FIELD_NAMES = (
    "id", "title", "start", "end", "venue", "address", "ticket_url", "description",
    "organiser", "category", "lat", "lng", "price_text", "age_limit",
)
FORMATS = ("json", "csv", "ical")
SETTINGS_KEYS = {"partner", "format", "feed", "licence", "timezone", "horizon_days", "records", "datetime_format", "fields"}
DEFAULT_HORIZON_DAYS = 365
NAME_MAX = 80
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


class PartnerSettingsError(ValueError):
    """The settings file is missing or wrong. Nothing is loaded from this partner."""


@dataclass
class PartnerSettings:
    partner: str
    format: str
    feed: str
    licence: str
    tz: ZoneInfo
    horizon_days: int = DEFAULT_HORIZON_DAYS
    records: str | None = None
    datetime_format: str | None = None
    fields: dict[str, str] = field(default_factory=dict)  # our name -> their name, filled for every name
    base: Path = Path(".")

    @property
    def credit(self) -> str:
        return f"via {self.partner}"

    @property
    def feed_is_url(self) -> bool:
        return self.feed.lower().startswith(("http://", "https://"))

    @property
    def slug(self) -> str:
        return re.sub(r"[^a-z0-9]+", "-", self.partner.lower()).strip("-") or "partner"


def load_settings(path: Path, default_tz: ZoneInfo, default_licence: str) -> PartnerSettings:
    """Read and check a settings file. Raises PartnerSettingsError with a plain reason."""
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        raise PartnerSettingsError(f"settings file {path.name} not found") from None
    except (OSError, UnicodeDecodeError) as e:
        raise PartnerSettingsError(f"settings file {path.name} cannot be read ({type(e).__name__})") from None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise PartnerSettingsError(f"settings file {path.name} is not valid JSON ({e.msg} at line {e.lineno})") from None
    if not isinstance(data, dict):
        raise PartnerSettingsError(f"settings file {path.name} must be one JSON object")
    unknown = sorted(set(data) - SETTINGS_KEYS)
    if unknown:
        raise PartnerSettingsError(f"settings file {path.name} has unknown keys: {', '.join(map(str, unknown))}")

    def text(key: str, required: bool = True) -> str | None:
        v = data.get(key)
        if v is None or (isinstance(v, str) and not v.strip()):
            if required:
                raise PartnerSettingsError(f"settings file {path.name} has no '{key}'")
            return None
        if not isinstance(v, str):
            raise PartnerSettingsError(f"settings file {path.name}: '{key}' must be text")
        return v.strip()

    partner = " ".join((text("partner") or "").split())
    if _CONTROL.search(text("partner") or "") or len(partner) > NAME_MAX:
        raise PartnerSettingsError(f"settings file {path.name}: 'partner' must be a short plain name")
    fmt = (text("format") or "").lower()
    if fmt not in FORMATS:
        raise PartnerSettingsError(f"settings file {path.name}: 'format' must be one of {', '.join(FORMATS)}")
    feed = text("feed") or ""
    if "://" in feed and not feed.lower().startswith(("http://", "https://")):
        raise PartnerSettingsError(f"settings file {path.name}: 'feed' must be a file or an http(s) address")
    licence = text("licence", required=False) or default_licence
    tz = default_tz
    tz_name = text("timezone", required=False)
    if tz_name:
        try:
            tz = ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, ValueError):
            raise PartnerSettingsError(f"settings file {path.name}: unknown timezone {tz_name!r}") from None
    horizon = data.get("horizon_days", DEFAULT_HORIZON_DAYS)
    if isinstance(horizon, bool) or not isinstance(horizon, int) or not 1 <= horizon <= 3650:
        raise PartnerSettingsError(f"settings file {path.name}: 'horizon_days' must be a whole number from 1 to 3650")
    mapping = data.get("fields", {})
    if not isinstance(mapping, dict):
        raise PartnerSettingsError(f"settings file {path.name}: 'fields' must be an object")
    bad = sorted(set(mapping) - set(FIELD_NAMES))
    if bad:
        raise PartnerSettingsError(f"settings file {path.name}: 'fields' names unknown field(s): {', '.join(map(str, bad))}")
    if fmt == "ical" and mapping:
        raise PartnerSettingsError(f"settings file {path.name}: 'fields' is for json and csv; an iCal feed has fixed fields")
    full = {}
    for name in FIELD_NAMES:
        v = mapping.get(name, name)
        if not isinstance(v, str) or not v.strip():
            raise PartnerSettingsError(f"settings file {path.name}: 'fields.{name}' must be the feed's name for it")
        full[name] = v.strip()
    return PartnerSettings(
        partner=partner, format=fmt, feed=feed, licence=licence, tz=tz, horizon_days=horizon,
        records=text("records", required=False), datetime_format=text("datetime_format", required=False),
        fields=full, base=path.parent,
    )


# ---------------------------------------------------------------- reading values


def _dig(record: Any, name: str) -> Any:
    """A value from a JSON record; a dotted name reaches into nested objects ("venue.name")."""
    if not isinstance(record, dict):
        return None
    if name in record:
        return record[name]
    cur: Any = record
    for part in name.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
    return cur


def _clean(v: Any) -> str | None:
    if v is None or isinstance(v, (dict, list)):
        return None
    s = str(v).strip()
    return s or None


def _float(v: str | None, limit: float) -> float | None:
    """A number between -limit and limit; "nan", "inf" and anything out of range give None."""
    try:
        f = float(v) if v else None
    except ValueError:
        return None
    if f is None or not math.isfinite(f) or abs(f) > limit:
        return None
    return f


class _BadValue(ValueError):
    pass


CSV_MAX_RECORD_LINES = 20  # a quoted field may run over this many lines; longer means a quote was never closed


def _csv_records(text: str):
    """Yield (row, None) for each CSV record, or (None, reason) for a broken one.

    The text is cut into physical lines. A record's lines are joined only while a quote is open, up to
    CSV_MAX_RECORD_LINES. A quote that never closes loses only its own line; the lines after it are read again.
    """
    lines = re.findall(r"[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+", text)
    i = 0
    while i < len(lines):
        j, buf = i, lines[i]
        while buf.count('"') % 2 == 1 and j + 1 < len(lines) and j - i + 1 < CSV_MAX_RECORD_LINES:
            j += 1
            buf += lines[j]
        if buf.count('"') % 2 == 1:
            yield None, "unclosed quote"
            i += 1  # read the lines after the broken one again
            continue
        try:
            rows = list(csv.reader(io.StringIO(buf, newline=""), strict=True))
        except csv.Error as e:
            # a joined group that fails hides good lines behind the bad one: report only the first line as lost
            # and read the rest again, so each lost line is one report and the row count stays true
            yield None, str(e)
            i += 1
            continue
        for r in rows:
            yield r, None
        i = j + 1


def parse_when(value: str, tz: ZoneInfo, fmt: str | None = None) -> tuple[datetime, bool]:
    """(datetime, all_day). Times with no zone use `tz`. A date with no time is an all-day event."""
    v = value.strip()
    try:
        if fmt:
            d = datetime.strptime(v, fmt)
            all_day = "%H" not in fmt and "%I" not in fmt
            return d.replace(tzinfo=d.tzinfo or tz), all_day
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            return datetime.combine(datetime.fromisoformat(v).date(), time(0), tzinfo=tz), True
        d = datetime.fromisoformat(v.replace("Z", "+00:00").replace("z", "+00:00"))
        return (d if d.tzinfo else d.replace(tzinfo=tz)), False
    except ValueError:
        raise _BadValue(f"cannot read the time {value[:40]!r}") from None


# ---------------------------------------------------------------- the adapter


class PartnerAdapter(BaseAdapter):
    """A partner's feed (JSON, CSV or iCal) described by a settings file. Source options: `settings`."""

    name = "partner"
    default_licence = "partner-feed"

    # -- entry
    def fetch(self) -> list[RawItem]:
        sid = self.source.id
        if self.source.source_type != SourceType.PARTNER_FEED:
            self.errors.append(
                f"{sid}: a partner source must have source_type 'partner_feed' (it has '{self.source.source_type}'); nothing read"
            )
            return []
        ref = self.opt.get("settings")
        if not isinstance(ref, str) or not ref.strip():
            self.errors.append(f"{sid}: no 'settings' file named for this partner source; nothing read")
            return []
        try:
            s = load_settings(self.path(ref.strip()), self.ctx.city.tz, self.source.licence or self.default_licence)
        except PartnerSettingsError as e:
            self.errors.append(f"{sid}: {e}; nothing read")
            return []
        # one credit name: the writer credits the city config's `name` (checked against the agreement)
        name = self.opt.get("name")
        if name is not None and " ".join(str(name).split()) != s.partner:
            self._err(f"the settings file's partner {s.partner!r} is not the city config's name {name!r}; nothing read")
            return []
        if s.feed_is_url:
            blocked = no_parser_site(s.feed)
            if blocked is not None:
                self.errors.append(f"{sid}: {s.feed} is on {blocked.name}, which we never read; nothing read")
                return []
            url = s.feed
            try:
                items = self.read(url, lambda resp: self._parse(s, url, resp.text))
            except Exception as e:  # noqa: BLE001 (a feed that cannot be fetched is reported, not raised)
                self.errors.append(f"{sid}: {url} could not be read ({type(e).__name__}: {e})")
                return []
        else:
            url = f"partner:{s.slug}"
            base = s.base.resolve()
            feed_path = base / s.feed
            # a file feed must sit inside the settings file's folder: no absolute path, no `..`, no symlink out
            if Path(s.feed).is_absolute() or not feed_path.resolve().is_relative_to(base):
                self._err(f"feed file {s.feed[:60]!r} must sit next to the settings file (no absolute path, no '..'); nothing read")
                return []
            try:
                text = feed_path.read_text(encoding="utf-8-sig")
            except FileNotFoundError:
                self.errors.append(f"{sid}: feed file {feed_path.name} not found; nothing read")
                return []
            except (OSError, UnicodeDecodeError) as e:
                self.errors.append(f"{sid}: feed file {feed_path.name} cannot be read ({type(e).__name__}); nothing read")
                return []
            items = self._parse(s, url, text)
        return [self._credit(s, i) for i in items]

    def _credit(self, s: PartnerSettings, item: RawItem) -> RawItem:
        item.fields["credit"] = s.credit
        item.evidence["credit"] = s.credit
        item.licence = s.licence
        return item

    def _parse(self, s: PartnerSettings, url: str, text: str) -> list[RawItem]:
        if s.format == "json":
            return self._from_json(s, url, text)
        if s.format == "csv":
            return self._from_csv(s, url, text)
        return self._from_ical(s, url, text)

    def _err(self, msg: str) -> None:
        self.errors.append(f"{self.source.id}: {msg}")

    # -- one row (json record or csv row) -> one item
    def _item(self, s: PartnerSettings, url: str, n: int, get, seen: set[str], fmt_label: str) -> RawItem | None:
        """`get(our_name)` returns the feed's value for a field, or None. Reports and returns None when broken."""
        for one_line in ("title", "venue", "address", "organiser", "category", "price_text", "age_limit", "ticket_url", "id"):
            value = _clean(get(one_line))
            if value and ("\n" in value or "\r" in value):
                # almost always a stray quote that swallowed the rows after it
                self._err(f"row {n}: the {one_line} holds a line break; skipped (check the quotes)")
                return None
        title = _clean(get("title"))
        if not title:
            self._err(f"row {n}: no title; skipped")
            return None
        raw_start = _clean(get("start"))
        if not raw_start:
            self._err(f"row {n} ({title[:40]}): no start time; skipped")
            return None
        try:
            start, all_day = parse_when(raw_start, s.tz, s.datetime_format)
        except _BadValue as e:
            self._err(f"row {n} ({title[:40]}): {e}; skipped")
            return None
        end = None
        raw_end = _clean(get("end"))
        if raw_end:
            try:
                end, _ = parse_when(raw_end, s.tz, s.datetime_format)
            except _BadValue as e:
                self._err(f"row {n} ({title[:40]}): {e}; loaded without an end time")
        now = self.ctx.now
        # an all-day row with no end lasts until the end of its day
        last = end or (start + timedelta(days=1) if all_day else start)
        if last < now:
            return None  # past events are left out, as in the other feeds
        if start > now + timedelta(days=s.horizon_days):
            return None
        raw_id = get("id")
        if isinstance(raw_id, bool):
            self._err(f"row {n} ({title[:40]}): id must be text or a number, not true/false; skipped")
            return None
        if isinstance(raw_id, float) and raw_id.is_integer():
            raw_id = int(raw_id)  # 7.0 and 7 are the same id
        venue, address = _clean(get("venue")), _clean(get("address"))
        # no id in the feed: the venue is part of the made one, so one title at one time at two venues is two events
        place = [" ".join((v or "").split()).casefold() for v in (venue, address)]
        ext = _clean(raw_id) or stable_id("partner", s.slug, title, start.astimezone(s.tz).isoformat(), *place)
        if ext in seen:
            self._err(f"row {n} ({title[:40]}): id {ext[:40]!r} was already used by an earlier row; skipped")
            return None
        seen.add(ext)
        ticket = _clean(get("ticket_url"))
        if ticket and not ticket.lower().startswith(("http://", "https://")):
            self._err(f"row {n} ({title[:40]}): ticket link is not a web address; link left out")
            ticket = None
        description = _clean(get("description")) or ""
        raw_lat, raw_lng = _clean(get("lat")), _clean(get("lng"))
        lat, lng = _float(raw_lat, 90), _float(raw_lng, 180)
        if (raw_lat and lat is None) or (raw_lng and lng is None):
            self._err(f"row {n} ({title[:40]}): lat/lng are not a valid pair; coordinates left out")
            lat = lng = None
        fields: dict[str, Any] = {
            "title": title,
            "start": start,
            "end": end,
            "all_day": all_day,
            "venue_name": venue,
            "address": address,
            "lat": lat,
            "lng": lng,
            "ticket_url": ticket,
            "organiser": _clean(get("organiser")),
            "price_text": _clean(get("price_text")),
            "age_limit": _clean(get("age_limit")),
            "location_hidden": not (venue or address),
            "_text": short_text(description),
        }
        category = _clean(get("category"))
        if category:
            fields["category"] = category
        evidence = {k: f"{fmt_label}:{s.fields[src]}" for k, src in (
            ("title", "title"), ("start", "start"), ("end", "end"), ("venue_name", "venue"), ("address", "address"),
            ("ticket_url", "ticket_url"), ("organiser", "organiser"), ("price_text", "price_text"),
        )}
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=url,
            licence=s.licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.EVENT,
            fields=fields,
            evidence=evidence,
            flags=text_flags(title, description) | (set() if _clean(raw_id) else {"made_id"}),
            external_id=ext,
        )

    # -- JSON
    def _from_json(self, s: PartnerSettings, url: str, text: str) -> list[RawItem]:
        try:
            data = json.loads(text.lstrip("﻿"))
        except json.JSONDecodeError as e:
            self._err(f"{url} is not valid JSON ({e.msg} at line {e.lineno}); nothing read")
            return []
        records: Any = data
        if s.records:
            records = _dig(data, s.records)
        elif isinstance(data, dict):
            records = data.get("events")
        if not isinstance(records, list):
            where = f"'{s.records}'" if s.records else "a top-level list or an 'events' list"
            self._err(f"the JSON feed has no list of events at {where}; nothing read")
            return []
        items: list[RawItem] = []
        seen: set[str] = set()
        for n, rec in enumerate(records, start=1):
            if not isinstance(rec, dict):
                self._err(f"row {n}: not a record (found {type(rec).__name__}); skipped")
                continue
            try:
                item = self._item(s, url, n, lambda name, rec=rec: _dig(rec, s.fields[name]), seen, "json")
            except Exception as e:  # noqa: BLE001 (one bad record must not stop the others)
                self._err(f"row {n}: could not be read ({type(e).__name__}); skipped")
                continue
            if item:
                items.append(item)
        return items

    # -- CSV
    def _from_csv(self, s: PartnerSettings, url: str, text: str) -> list[RawItem]:
        records = _csv_records(text.lstrip("﻿"))
        try:
            header, bad = next(records)
        except StopIteration:
            self._err(f"{url} is empty; nothing read")
            return []
        if header is None:
            self._err(f"{url}: the header row is malformed ({bad}); nothing read")
            return []
        header = [h.strip() for h in header]
        for need in ("title", "start"):
            if s.fields[need] not in header:
                self._err(f"the CSV feed has no column '{s.fields[need]}' (the {need}); nothing read")
                return []
        index = {h: i for i, h in enumerate(header) if h}
        items: list[RawItem] = []
        seen: set[str] = set()
        n = 0
        for row, bad in records:
            if row is None:
                n += 1
                self._err(f"row {n}: malformed record ({bad}); skipped")
                continue
            if not any(c.strip() for c in row):
                continue  # a blank line is not a row
            n += 1
            if len(row) != len(header):
                self._err(f"row {n}: has {len(row)} columns, the header has {len(header)}; skipped")
                continue

            def get(name: str, row=row) -> str | None:
                i = index.get(s.fields[name])
                return row[i] if i is not None else None

            try:
                item = self._item(s, url, n, get, seen, "csv")
            except Exception as e:  # noqa: BLE001
                self._err(f"row {n}: could not be read ({type(e).__name__}); skipped")
                continue
            if item:
                items.append(item)
        return items

    # -- iCal: the shared parser (feeds.py) does the reading; this only numbers and checks each VEVENT
    def _from_ical(self, s: PartnerSettings, url: str, text: str) -> list[RawItem]:
        if "BEGIN:VCALENDAR" not in text.upper():
            self._err(f"{url} is not an iCal file; nothing read")
            return []
        good: list[str] = []
        block: list[str] | None = None
        n = 0
        seen: set[tuple[str, str]] = set()
        made_ids: set[str] = set()
        for line in unfold(text):  # unfold first, as the shared parser does, so both agree where a VEVENT sits
            tag = line.strip().upper()
            if tag == "BEGIN:VEVENT":
                if block is not None:
                    self._err(f"row {n}: VEVENT is not closed before the next one; skipped")
                n += 1
                block = [line]
            elif tag == "END:VEVENT" and block is not None:
                block.append(line)
                why = self._ical_problem(block, s, seen, made_ids)
                if why:
                    self._err(f"row {n}: {why}; skipped")
                else:
                    good.extend(block)
                block = None
            elif block is not None:
                block.append(line)
        if block is not None:
            self._err(f"row {n}: VEVENT is not closed; skipped")
        helper_source = replace(self.source, licence=s.licence, options={**self.source.options, "horizon_days": s.horizon_days})
        helper = FeedAdapter(helper_source, replace_ctx_tz(self.ctx, s.tz))
        items = helper.from_ics(url, "BEGIN:VCALENDAR\r\n" + "\r\n".join(good) + "\r\nEND:VCALENDAR\r\n")
        self.errors.extend(helper.errors)
        for item in items:
            if (item.external_id or "").split("#")[0] in made_ids:
                item.flags.add("made_id")
        return items

    @staticmethod
    def _ical_problem(block: list[str], s: PartnerSettings, seen: set[tuple[str, str]], made_ids: set[str]) -> str | None:
        try:
            _, events = parse_ics("BEGIN:VCALENDAR\r\n" + "\r\n".join(block) + "\r\nEND:VCALENDAR\r\n")
        except Exception:  # noqa: BLE001
            return "malformed record"
        if len(events) != 1:
            return "malformed record"
        ev = events[0]
        summary = first(ev, "SUMMARY")
        if not summary or not unescape(summary.value).strip():
            return "no title"
        for name in ("SUMMARY", "LOCATION"):
            prop = first(ev, name)
            if prop is not None and "\n" in unescape(prop.value).strip():
                return f"the {name} holds a line break"
        dtstart = first(ev, "DTSTART")
        if dtstart is None or not dtstart.value.strip():
            return "no start time"
        if parse_dt(dtstart, s.tz)[0] is None:
            return f"cannot read the start time {dtstart.value[:30]!r}"
        uid = first(ev, "UID")
        if uid is not None and uid.value.strip():
            rid = first(ev, "RECURRENCE-ID")  # an override of one date of a series shares its series' UID
            key = (uid.value.strip(), rid.value.strip() if rid is not None else "")
            if key in seen:
                return f"id {key[0][:40]!r} was already used by an earlier row"
            seen.add(key)
        else:
            # no UID: make one with the venue in it (the shared reader's own made id leaves the venue out)
            place = first(ev, "LOCATION")
            made = stable_id(
                "partner", s.slug, unescape(summary.value).strip(), dtstart.params.get("TZID"), dtstart.value.strip(),
                " ".join(unescape(place.value).split()).casefold() if place is not None else "",
            )
            if (made, "") in seen:
                return f"id {made!r} was already used by an earlier row (same title, start time and venue)"
            seen.add((made, ""))
            made_ids.add(made)
            block.insert(1, f"UID:{made}")
        return None


def replace_ctx_tz(ctx, tz: ZoneInfo):
    """The shared iCal reader takes its default time zone from the city; give it the partner's."""
    city = replace(ctx.city, timezone=str(tz.key)) if getattr(tz, "key", None) else ctx.city
    return replace(ctx, city=city)


__all__ = ["PartnerAdapter", "PartnerSettings", "PartnerSettingsError", "load_settings", "parse_when"]
