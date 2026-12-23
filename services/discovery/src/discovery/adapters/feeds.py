"""Calendar feeds: iCal (.ics) and RSS/Atom, from venues, organisers and Luma.

Facts only: title, times, place, coordinates, link, status. The description is
read once to spot price, age limit and scam signals, then thrown away; it is
never stored (it often names private people).
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from contextlib import nullcontext
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .. import privacy
from ..models import ItemKind, RawItem, SourceType, stable_id
from ..sites import cleared_feeds, permission_problem
from ..optout import ORGANISER_OPTED_OUT
from .base import BaseAdapter

# ---------------------------------------------------------------- iCal parsing

WINDOWS_TZ = {
    "E. Africa Standard Time": "Africa/Nairobi",
    "South Africa Standard Time": "Africa/Johannesburg",
    "W. Central Africa Standard Time": "Africa/Lagos",
    "GMT Standard Time": "Europe/London",
    "UTC": "UTC",
}


@dataclass
class Prop:
    value: str
    params: dict[str, str] = field(default_factory=dict)


Component = dict[str, list[Prop]]


def unfold(text: str) -> list[str]:
    lines: list[str] = []
    for raw in re.split(r"\r\n|\n|\r", text):
        if raw[:1] in (" ", "\t") and lines:
            lines[-1] += raw[1:]
        else:
            lines.append(raw)
    return [ln for ln in lines if ln.strip()]


def parse_line(line: str) -> tuple[str, dict[str, str], str]:
    in_quote = False
    split_at = -1
    for i, ch in enumerate(line):
        if ch == '"':
            in_quote = not in_quote
        elif ch == ":" and not in_quote:
            split_at = i
            break
    if split_at < 0:
        return line.upper(), {}, ""
    head, value = line[:split_at], line[split_at + 1 :]
    parts = re.findall(r'(?:[^;"]|"[^"]*")+', head)
    name = parts[0].upper() if parts else ""
    params = {}
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            params[k.upper()] = v.strip('"')
    return name, params, value


def unescape(value: str) -> str:
    out, i = [], 0
    while i < len(value):
        ch = value[i]
        if ch == "\\" and i + 1 < len(value):
            nxt = value[i + 1]
            out.append("\n" if nxt in "nN" else nxt)
            i += 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def parse_ics(text: str) -> tuple[Component, list[Component]]:
    """Return (calendar properties, list of VEVENT components)."""
    calendar: Component = {}
    events: list[Component] = []
    stack: list[tuple[str, Component]] = []
    for line in unfold(text):
        name, params, value = parse_line(line)
        if name == "BEGIN":
            stack.append((value.upper(), {}))
            continue
        if name == "END":
            if not stack:
                continue
            kind, comp = stack.pop()
            if kind == "VEVENT":
                events.append(comp)
            elif kind == "VCALENDAR":
                calendar = comp
            continue
        if stack:
            stack[-1][1].setdefault(name, []).append(Prop(value, params))
    return calendar, events


def first(comp: Component, name: str) -> Prop | None:
    props = comp.get(name)
    return props[0] if props else None


def tz_for(tzid: str | None, default: ZoneInfo) -> ZoneInfo:
    if not tzid:
        return default
    tzid = WINDOWS_TZ.get(tzid, tzid)
    try:
        return ZoneInfo(tzid)
    except (ZoneInfoNotFoundError, ValueError):
        return default


def parse_dt(prop: Prop | None, default_tz: ZoneInfo) -> tuple[datetime | None, bool]:
    """(datetime, all_day). All-day dates become midnight in the city time zone."""
    if prop is None or not prop.value:
        return None, False
    v = prop.value.strip()
    try:
        if prop.params.get("VALUE") == "DATE" or re.fullmatch(r"\d{8}", v):
            d = datetime.strptime(v[:8], "%Y%m%d").date()
            return datetime.combine(d, time(0), tzinfo=default_tz), True
        if v.endswith("Z"):
            return datetime.strptime(v, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc), False
        naive = datetime.strptime(v[:15], "%Y%m%dT%H%M%S")
        return naive.replace(tzinfo=tz_for(prop.params.get("TZID"), default_tz)), False
    except ValueError:
        return None, False


SUPPORTED_RRULE_PARTS = {"FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "WKST"}


def rrule_supported(rule: str) -> bool:
    """Only DAILY, WEEKLY (with plain BYDAY) and MONTHLY on the same date are expanded."""
    parts = {k.upper(): v for k, v in (p.split("=", 1) for p in rule.split(";") if "=" in p)}
    if set(parts) - SUPPORTED_RRULE_PARTS:
        return False
    freq = parts.get("FREQ", "").upper()
    if freq not in ("DAILY", "WEEKLY", "MONTHLY"):
        return False
    byday = [d for d in parts.get("BYDAY", "").split(",") if d]
    if byday and (freq != "WEEKLY" or any(len(d) != 2 for d in byday)):
        return False  # "1FR" (first Friday) and similar need a full rule engine
    return True


WEEKDAYS = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}


def expand_rrule(
    start: datetime, rule: str, window_start: datetime, window_end: datetime, limit: int = 30
) -> list[datetime]:
    """Dated instances of a simple RRULE (DAILY, WEEKLY with BYDAY, MONTHLY) inside a window."""
    parts = {k.upper(): v for k, v in (p.split("=", 1) for p in rule.split(";") if "=" in p)}
    freq = parts.get("FREQ", "").upper()
    if not rrule_supported(rule):
        return [start] if window_start <= start <= window_end else []
    interval = max(1, int(parts.get("INTERVAL", "1") or 1))
    count = int(parts["COUNT"]) if "COUNT" in parts else None
    until = None
    if "UNTIL" in parts:
        until, _ = parse_dt(Prop(parts["UNTIL"]), start.tzinfo)  # type: ignore[arg-type]
    byday = [WEEKDAYS[d[-2:]] for d in parts.get("BYDAY", "").split(",") if d[-2:] in WEEKDAYS]
    out: list[datetime] = []
    n = 0
    cur = start
    steps = 0
    while steps < 2000:
        steps += 1
        candidates = [cur]
        if freq == "WEEKLY" and byday:
            week_start = cur - timedelta(days=cur.weekday())
            candidates = sorted(week_start + timedelta(days=d) for d in byday)
            candidates = [c for c in candidates if c >= start]
        for c in candidates:
            if until and c > until:
                return out
            n += 1
            if count is not None and n > count:
                return out
            if window_start <= c <= window_end:
                out.append(c)
                if len(out) >= limit:
                    return out
        if cur > window_end:
            return out
        if freq in ("DAILY", "WEEKLY") and steps == 1:
            # Jump close to the window so long-running series are not cut off by the step cap.
            period = timedelta(days=interval) if freq == "DAILY" else timedelta(weeks=interval)
            skip = int((window_start - cur) / period) - 1  # land one period before the window
            if skip > 1:
                cur += period * skip
                n += (skip - 1) * (len(byday) if freq == "WEEKLY" and byday else 1)  # periods 1 .. skip-1
                if until and cur > until:
                    return out
                if count is not None and n >= count:
                    return out
                continue
        if freq == "DAILY":
            cur += timedelta(days=interval)
        elif freq == "WEEKLY":
            cur += timedelta(weeks=interval)
        elif freq == "MONTHLY":
            m = cur.month - 1 + interval
            y = cur.year + m // 12
            try:
                cur = cur.replace(year=y, month=m % 12 + 1)
            except ValueError:
                return out  # e.g. the 31st in a short month; keep it simple
        else:
            return out
    return out


# ---------------------------------------------------------------- helpers

URL_RE = re.compile(r"https?://[^\s<>\"')\]]+")
MEETING_RE = re.compile(r"zoom\.us|meet\.google|teams\.microsoft|webex|online|virtual|livestream", re.I)


def split_location(location: str | None) -> tuple[str | None, str | None, bool, bool]:
    """(venue name, address, online, hidden). Luma hides the address until you register."""
    if not location:
        return None, None, False, True
    loc = location.strip()
    if MEETING_RE.search(loc):
        return None, None, True, False
    if URL_RE.fullmatch(loc):
        return None, None, False, True
    venue = loc.split(",")[0].strip()
    return venue or None, loc, False, False


def short_text(text: str | None, limit: int = 1500) -> str:
    """Description used only for detection (price, age, flags). Never stored; contacts removed."""
    return privacy.scrub((text or "")[:limit]) or ""


# "Hosted by Jane Testperson and Kilele Hub": the rest of the line names the hosts.
HOSTED_BY = re.compile(r"[\s(\[|,:–—-]{0,20}\b(?:co-?)?(?:hosted|organi[sz]ed) by\b[ \t:]*([^\n]*)", re.I)

# What parts one name from the next in a "Hosted by" line or an organiser line.
BETWEEN_NAMES = re.compile(r"\s*(?:[,|&+/–—]|\s-\s|^-|\band\b)\s*", re.I)


def after_bracket(text: str) -> str | None:
    """The words after the bracket that was open before `text` closes, or None when it never does."""
    depth = 1
    for i, c in enumerate(text):
        depth += (c in "([") - (c in ")]")
        if depth == 0:
            return text[i + 1:]
    return None


def without_hosts(title: str, organiser: str | None) -> str:
    """The title with its "Hosted by ..." part cut to the end of the line. When that leaves nothing, the words after
    a colon, or after the closing bracket of "(Hosted by ...)", with each organiser name taken out. Any other mark
    can stand between two names, so nothing is kept after it."""
    kept = HOSTED_BY.sub("", title).strip()
    named = HOSTED_BY.search(title)
    if kept or not named:
        return kept
    rest = None
    if re.match(r"\s*[(\[]\s*(?:co-?)?(?:hosted|organi[sz]ed)\b", named.group(0), re.I):
        rest = after_bracket(named.group(1))
        if rest is not None and BETWEEN_NAMES.match(rest):
            rest = None
    colon = re.split(r":\s", named.group(1) if rest is None else rest, maxsplit=1)
    rest = colon[1] if len(colon) == 2 else rest
    if rest is None:
        return ""
    rest = HOSTED_BY.sub("", rest)
    whole = (organiser or "").strip()
    for name in [n for n in (whole, *BETWEEN_NAMES.split(whole)) if len(n) > 1]:  # not the "R" of "R&B Nights"
        rest = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", "", rest, flags=re.I)
    return rest.strip(" \t|:,–—-")


def hosts_named(*texts: str) -> list[str]:
    """Names in every "Hosted by ..." line, whole and split at commas, "&" and "and". Never stored."""
    names: list[str] = []
    for line in (m.group(1) for t in texts for m in HOSTED_BY.finditer(t or "")):
        names += [line, *re.split(r",|&|\band\b", line)]
    return names


# ---------------------------------------------------------------- adapters


class FeedAdapter(BaseAdapter):
    """Generic iCal or RSS/Atom feed. Options: `urls` (list) and optional `horizon_days`."""

    name = "ical"
    default_licence = "public-calendar-facts"

    # Venue and organiser feeds (ical, rss): each URL is read only once it is cleared one by one in the
    # source block, `cleared = [{ url = "...", note = "who cleared it, when, why" }]` (plan/18 section 2c).
    needs_clearance = True
    keeps_organiser = True

    def _organiser(self, name: str | None, title: str, description: str) -> tuple[str | None, str, set[str]]:
        """(organiser to keep, title to keep, flags). A source that keeps no organiser checks the opt-out list
        here, while the name is still known, and then forgets it, in a "Hosted by" title too."""
        if self.keeps_organiser:
            return name, title, set()
        out = any(self.ctx.optout.organiser_blocked(n) for n in [name, *hosts_named(title, description)])
        return None, without_hosts(title, name), {ORGANISER_OPTED_OUT} if out else set()

    def feed_urls(self) -> list[str]:
        urls = self.opt.get("urls") or ([self.opt["url"]] if self.opt.get("url") else [])
        urls = list(urls)
        # A partner's own feed is cleared by its recorded written agreement (config.check_partner_source).
        if self.source.source_type == SourceType.PARTNER_FEED and self.opt.get("name") and self.opt.get("agreement"):
            return urls
        if not self.needs_clearance:
            return urls
        cleared = cleared_feeds(self.opt)
        waiting = [u for u in urls if u.strip() not in cleared]
        if waiting:
            self.errors.append(f"{self.source.id}: {len(waiting)} feed(s) not cleared, not read")
        return [u for u in urls if u.strip() in cleared]

    def fetch(self) -> list[RawItem]:
        items: list[RawItem] = []
        why = permission_problem(self.source.adapter, self.source.enabled, self.opt)
        if why:  # the Luma city feed waits for D6, like a ticket site for D5
            self.errors.append(f"{self.source.id}: refused, {why}; nothing fetched")
            return items
        for url in self.feed_urls():
            try:
                # Luma is refused by the fetcher everywhere but here: the permitted source's own feed.
                feed = getattr(self.ctx.fetcher, "luma_feed", None) if self.source.adapter == "luma" else None
                with feed(url) if feed else nullcontext():
                    items.extend(self.read(url, lambda resp, url=url: self.parse_feed(url, resp.text)))
            except Exception as e:  # noqa: BLE001 (one bad feed must not stop the others)
                self.errors.append(f"{self.source.id}: {e}")
        return items

    def parse_feed(self, url: str, text: str) -> list[RawItem]:
        body = text.lstrip("﻿ \r\n\t")
        if body.startswith("BEGIN:VCALENDAR"):
            return self.from_ics(url, body)
        if body.startswith("<") and re.search(r"<(rss|feed|rdf:RDF)\b", body[:2000]):
            return self.from_rss(url, body)
        self.errors.append(f"{self.source.id}: {url} is neither iCal nor RSS/Atom")
        return []

    # -- iCal
    def from_ics(self, url: str, text: str) -> list[RawItem]:
        tz = self.ctx.city.tz
        now = self.ctx.now
        horizon = now + timedelta(days=int(self.opt.get("horizon_days", 60)))
        _, vevents = parse_ics(text)
        overrides: set[tuple[str, datetime]] = set()
        for ev in vevents:
            rid, _ = parse_dt(first(ev, "RECURRENCE-ID"), tz)
            uid = first(ev, "UID")
            if rid and uid:
                overrides.add((uid.value, rid))
        items: list[RawItem] = []
        for ev in vevents:
            start, all_day = parse_dt(first(ev, "DTSTART"), tz)
            end, _ = parse_dt(first(ev, "DTEND"), tz)
            if start is None:
                continue
            duration = (end - start) if end else None
            uid_prop = first(ev, "UID")
            uid = uid_prop.value if uid_prop else None
            rrule = first(ev, "RRULE")
            rid_prop = first(ev, "RECURRENCE-ID")
            unsupported = bool(rrule and not rrule_supported(rrule.value))
            if rid_prop is not None:
                rid, _ = parse_dt(rid_prop, tz)
                if (end or start) < now or start > horizon:
                    continue
                item = self._ics_item(url, ev, uid, start, end, all_day, uid)
                item.external_id = f"{uid}#{(rid or start).isoformat()}"
                items.append(item)
                continue
            if rrule:
                exdates = set()
                for p in ev.get("EXDATE", []):
                    for v in p.value.split(","):
                        d, _ = parse_dt(Prop(v, p.params), tz)
                        if d:
                            exdates.add(d)
                starts = [
                    s
                    for s in expand_rrule(start, rrule.value, now - (duration or timedelta(hours=3)), horizon)
                    if s not in exdates and (uid, s) not in overrides
                ]
                series = uid
            else:
                starts, series = [start], None
            for s in starts:
                e = s + duration if duration else None
                if (e or s) < now or s > horizon:
                    continue
                item = self._ics_item(url, ev, uid, s, e, all_day, series)
                if unsupported:
                    item.flags.add("recurrence_unsupported")
                items.append(item)
            if unsupported:
                self.errors.append(f"{self.source.id}: {uid}: repeat rule {rrule.value!r} not expanded; first date only, sent to a person")
        return items

    def ticket_url(self, ev: Component, description: str) -> str | None:
        p = first(ev, "URL")
        if p and p.value.startswith("http"):
            return p.value.strip()
        return None

    def _ics_item(self, url, ev, uid, start, end, all_day, series) -> RawItem:
        summary = unescape(first(ev, "SUMMARY").value) if first(ev, "SUMMARY") else ""
        description = unescape(first(ev, "DESCRIPTION").value) if first(ev, "DESCRIPTION") else ""
        location = unescape(first(ev, "LOCATION").value) if first(ev, "LOCATION") else None
        venue, address, online, hidden = split_location(location)
        lat = lng = None
        geo = first(ev, "GEO")
        if geo and ";" in geo.value:
            try:
                lat, lng = (float(x) for x in geo.value.split(";", 1))
            except ValueError:
                lat = lng = None
        org = first(ev, "ORGANIZER")
        full_title = summary  # the safety checks read this one: words after a host's name count
        organiser, summary, org_flags = self._organiser(org.params.get("CN") if org else None, summary, description)
        status_prop = first(ev, "STATUS")
        status = (status_prop.value.upper() if status_prop else "") or None
        cats = []
        for p in ev.get("CATEGORIES", []):
            cats.extend(c.strip() for c in unescape(p.value).split(",") if c.strip())
        fields = {
            "title": summary,
            "start": start,
            "end": end,
            "all_day": all_day,
            "venue_name": venue,
            "address": address,
            "lat": lat,
            "lng": lng,
            "ticket_url": self.ticket_url(ev, description),
            "organiser": organiser,
            "ical_status": status,
            "online": online,
            "location_hidden": hidden,
            "source_categories": cats,
            "series_id": series,
            "_text": short_text(description),
        }
        if not self.keeps_organiser:
            fields["_title"] = short_text(full_title)  # read by the normaliser, never stored
        evidence = {
            "title": "ics:SUMMARY",
            "start": "ics:DTSTART",
            "end": "ics:DTEND",
            "venue_name": "ics:LOCATION",
            "address": "ics:LOCATION",
            "lat": "ics:GEO",
            "ticket_url": "ics:URL" if first(ev, "URL") else "ics:DESCRIPTION link",
            "organiser": "ics:ORGANIZER CN",
        }
        if not self.keeps_organiser:
            del evidence["organiser"]
        ext = f"{uid}#{start.isoformat()}" if series else uid
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=url,
            licence=self.source.licence or self.default_licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.EVENT,
            fields=fields,
            evidence=evidence,
            flags=_text_flags(full_title, description) | org_flags,
            external_id=ext or stable_id("ics", url, summary, start),
        )

    # -- RSS / Atom
    def from_rss(self, url: str, text: str) -> list[RawItem]:
        if "<!ENTITY" in text or "<!DOCTYPE" in text[:500]:
            self.errors.append(f"{self.source.id}: {url} declares XML entities; skipped for safety")
            return []
        try:
            root = ET.fromstring(text)
        except ET.ParseError as e:
            self.errors.append(f"{self.source.id}: {url} is not valid XML ({e})")
            return []
        tz = self.ctx.city.tz
        ns_ev = "{http://purl.org/rss/1.0/modules/event/}"
        atom = "{http://www.w3.org/2005/Atom}"
        entries = root.findall(".//item") or root.findall(f".//{atom}entry")
        items = []
        for it in entries:
            def t(tag: str) -> str:
                el = it.find(tag)
                return (el.text or "").strip() if el is not None and el.text else ""

            title = t("title") or t(f"{atom}title")
            link = t("link")
            if not link:
                el = it.find(f"{atom}link")
                link = el.get("href", "") if el is not None else ""
            guid = t("guid") or t(f"{atom}id") or link
            description = t("description") or t(f"{atom}summary") or t(f"{atom}content")
            start = _parse_any_date(t(f"{ns_ev}startdate"), tz)
            end = _parse_any_date(t(f"{ns_ev}enddate"), tz)
            location = t(f"{ns_ev}location")
            venue, address, online, hidden = split_location(location) if location else (None, None, False, True)
            full_title = re.sub(r"<[^>]+>", "", title)  # as in _ics_item
            organiser, title, org_flags = self._organiser(t(f"{ns_ev}organizer") or None, title, description)
            published = _parse_any_date(t("pubDate") or t(f"{atom}published") or t(f"{atom}updated"), tz)
            if start is not None and (end or start) < self.ctx.now:
                continue
            items.append(
                RawItem(
                    source=self.source.id,
                    source_type=self.source.source_type,
                    url=url,
                    licence=self.source.licence or self.default_licence,
                    fetched_at=self.ctx.now,
                    kind=ItemKind.EVENT,
                    fields={
                        "title": re.sub(r"<[^>]+>", "", title),
                        "start": start,
                        "end": end,
                        "venue_name": venue,
                        "address": address,
                        "online": online,
                        "location_hidden": hidden,
                        "ticket_url": link or None,
                        "organiser": organiser,
                        "published": published,
                        "source_categories": [c.text.strip() for c in it.findall("category") if c.text],
                        "_text": short_text(re.sub(r"<[^>]+>", " ", description)),
                        **({} if self.keeps_organiser else {"_title": short_text(full_title)}),
                    },
                    evidence={"title": "rss:title", "start": "rss:ev:startdate", "ticket_url": "rss:link"},
                    flags=_text_flags(full_title, description) | ({"date_missing"} if start is None else set()) | org_flags,
                    external_id=guid or stable_id("rss", url, title),
                )
            )
        return items


class LumaAdapter(FeedAdapter):
    """Luma city and calendar iCal feeds (public). The event page link sits in the description."""

    name = "luma"
    default_licence = "public-ical-facts"
    needs_clearance = False  # one city feed; its gate is the recorded permission (D6)
    # A Luma host is often a private person, and a name alone does not show which: none is kept (Data
    # Protection Act 2019). Later, keep one only when it matches a known venue or an approved organiser.
    # So its feed text (organiser lines, "Hosted by" in descriptions) is not remembered either.
    keeps_organiser = False
    remembers_pages = False
    LINK_RE = re.compile(r"Get up-to-date information at:\s*(https://(?:luma\.com|lu\.ma)/\S+)")

    def ticket_url(self, ev: Component, description: str) -> str | None:
        m = self.LINK_RE.search(description)
        if m:
            return m.group(1).rstrip(".,)")
        return super().ticket_url(ev, description)


def _parse_any_date(value: str, tz: ZoneInfo) -> datetime | None:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=tz)
    except ValueError:
        pass
    try:
        return parsedate_to_datetime(value)
    except (TypeError, ValueError):
        pass
    try:
        return datetime.combine(date.fromisoformat(value[:10]), time(0), tzinfo=tz)
    except ValueError:
        return None


PRIVATE_PARTY = re.compile(r"private party|house party|invite[- ]only|dm for (?:location|address)|location (?:sent|shared) (?:on|after)", re.I)
CHILDREN = re.compile(r"\b(kids|children|child|toddlers?|teens?|under[- ]1[0-8]s?)\b", re.I)
ADULT = re.compile(r"\b18\+|\b21\+|adults? only|over 18|strictly 18", re.I)


def _text_flags(title: str, description: str) -> set[str]:
    """Signals for the always-human rules. Read from text that is then discarded."""
    text = f"{title}\n{description}"
    flags = set()
    if privacy.asks_personal_mpesa(text):
        flags.add("personal_mpesa")
    if PRIVATE_PARTY.search(text):
        flags.add("looks_private")
    if CHILDREN.search(text):
        flags.add("aimed_at_children")
    if ADULT.search(text):
        flags.add("adult")
    return flags


def text_flags(title: str, description: str) -> set[str]:
    return _text_flags(title, description)


__all__ = ["FeedAdapter", "LumaAdapter", "parse_ics", "expand_rrule", "text_flags", "SourceType"]
