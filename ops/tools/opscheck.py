#!/usr/bin/env python3
"""B38 ops tools: check the ops data files and track the curator's progress.

Standard library only (Python 3.11+). Nothing here writes to the database or calls the web.

    python3 ops/tools/opscheck.py validate
    python3 ops/tools/opscheck.py checklist ops/venues/top500-checklist.csv --from candidates.csv
    python3 ops/tools/opscheck.py progress ops/venues/top500-checklist.csv
    python3 ops/tools/opscheck.py due ops/events/recurring-2027.csv --weeks 6
    python3 ops/tools/opscheck.py series ops/events/recurring-2027.csv > series.json
    python3 ops/tools/opscheck.py collections ops/venues/top500-checklist.csv
    python3 ops/tools/opscheck.py offers ops/partners/hotel-offers.csv

Each command prints plain text (or JSON for `series`) and exits 1 when something needs fixing.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import re
import sys
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

OPS = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------------------------------------
# File formats. Every CSV in ops/ is listed here; `validate` refuses unknown or malformed files.
# ---------------------------------------------------------------------------------------------

YES_NO = {"y", "n", "?"}
CHECK_STATUS = {"todo", "in_progress", "checked", "fixed", "closed", "not_found", "duplicate", "skip"}
DONE = CHECK_STATUS - {"todo", "in_progress"}
DROPPED = {"closed", "not_found", "duplicate", "skip"}
CATEGORIES = {"food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture",
              "wellness", "getaways", "other"}


@dataclass
class Spec:
    columns: list[str]
    required: set[str] = field(default_factory=set)
    enums: dict[str, set[str]] = field(default_factory=dict)
    dates: set[str] = field(default_factory=set)       # YYYY-MM-DD, empty allowed unless required
    urls: set[str] = field(default_factory=set)        # https:// only, empty allowed unless required
    unique: str | None = None
    multi: dict[str, set[str]] = field(default_factory=dict)  # ";"-separated values from a set


CHECKLIST = Spec(
    columns=["rank", "place_id", "name", "category", "subcategory", "area", "score", "status", "exists",
             "trading_status", "hours_checked", "contact_checked", "website_checked", "instagram_found",
             "booking_method", "groups_of_6", "price_band", "check_method", "checked_on", "checked_by",
             "claim_message", "claim_status", "whatsapp_booking", "collections", "notes"],
    required={"rank", "place_id", "name", "category", "area", "status"},
    enums={"status": CHECK_STATUS, "category": CATEGORIES,
           "exists": YES_NO | {""}, "hours_checked": YES_NO | {""}, "contact_checked": YES_NO | {""},
           "website_checked": YES_NO | {"", "none"}, "instagram_found": YES_NO | {"", "none"},
           "groups_of_6": YES_NO | {""},
           "trading_status": {"", "open", "closed_temporarily", "closed_permanently", "opening_soon", "unknown"},
           "booking_method": {"", "whatsapp", "call", "walk_in", "partner", "tickets", "unknown"},
           "price_band": {"", "1", "2", "3", "4"},
           "check_method": {"", "call", "visit", "venue_reply", "website", "instagram", "two_sources"},
           "checked_by": {"", "curator", "founder", "desk", "venue_lead", "ops"},
           "claim_status": {"", "none", "sent", "claimed", "declined", "opted_out", "no_reply"},
           "whatsapp_booking": {"", "not_asked", "asked", "yes", "no"}},
    dates={"checked_on", "claim_message"},
    unique="place_id",
)

RECURRING = Spec(
    columns=["id", "name", "category", "area", "date_2027", "date_basis", "organiser", "source_url",
             "confidence", "notes"],
    required={"id", "name", "category", "date_2027", "date_basis", "source_url", "confidence"},
    enums={"category": {"fair", "summit", "festival-music", "festival-food", "festival-arts", "film", "sport",
                        "holiday", "cultural", "market", "business"},
           "confidence": {"confirmed-2027", "pattern-from-2026", "pattern-from-2025", "fixed-by-law",
                          "uncertain"}},
    urls={"source_url"},
    unique="id",
)

SOURCES = Spec(
    columns=["key", "name", "db_type", "url_or_handle", "what_it_gives", "risk_tier", "risk_label",
             "licence_class", "schedule", "switch", "founders_risk", "waits_for", "owner", "plan_ref"],
    required={"key", "name", "db_type", "risk_tier", "licence_class", "schedule", "switch", "founders_risk",
              "owner", "plan_ref"},
    enums={"db_type": {"dataset", "site", "social_account", "feed", "vendor", "form", "partner", "venue",
                       "user", "staff"},
           "risk_tier": {"1", "2", "3", "4"},
           "risk_label": {"low", "low-medium", "medium", "high"},
           "licence_class": {"open", "ours", "venue", "vendor", "partner", "public_page"},
           "switch": {"on", "off", "waiting"},
           "founders_risk": {"yes", "no"},
           "owner": {"curator", "desk", "founder", "agents", "venue_lead"}},
    unique="key",
)

BUSINESS_EVENT_SOURCES = Spec(
    columns=["id", "organisation", "kind", "url", "how", "what", "schedule", "risk_tier", "url_checked", "notes"],
    required={"id", "organisation", "kind", "how", "schedule", "risk_tier", "url_checked"},
    enums={"kind": {"venue", "chamber", "association", "embassy", "organiser", "platform", "aggregator",
                    "media", "government"},
           "how": {"ical", "rss", "jsonld", "page", "newsletter", "partner_feed", "lead_only"},
           "risk_tier": {"1", "2", "3", "4"},
           "url_checked": {"yes", "no"}},
    urls={"url"},
    unique="id",
)

HASHTAGS = Spec(
    columns=["tag", "theme", "why", "status"],
    required={"tag", "theme", "status"},
    enums={"status": {"candidate", "watching", "dropped"}},
    unique="tag",
)

ACCOUNTS = Spec(
    columns=["handle", "business_name", "kind", "place_id", "area", "handle_source_url", "account_type",
             "reachable", "priority", "check_days", "added_on", "status", "notes"],
    required={"handle", "business_name", "kind", "handle_source_url", "account_type", "reachable", "priority",
              "added_on", "status"},
    enums={"kind": {"venue", "promoter", "organiser", "hotel", "mall", "ticketing", "media", "brand"},
           # "personal" is listed only so validate can name the problem: such rows are refused.
           "account_type": {"business", "creator", "personal", "unknown"},
           "reachable": {"yes", "no", "unknown"},
           "priority": {"1", "2", "3"},
           "status": {"active", "paused", "opted_out", "removed"}},
    urls={"handle_source_url"},
    dates={"added_on"},
    unique="handle",
)

HOTELS = Spec(
    columns=["id", "hotel", "group", "area", "offers_url", "offer_types", "url_checked", "outreach_status",
             "notes"],
    required={"id", "hotel", "outreach_status", "url_checked"},
    enums={"outreach_status": {"not_contacted", "contacted", "talking", "partner", "declined"},
           "url_checked": {"yes", "no"}},
    multi={"offer_types": {"brunch", "day_pass", "staycation", "spa", "dinner", "rooftop", "pool", "event"}},
    urls={"offers_url"},
    unique="id",
)

OFFERS = Spec(
    columns=["id", "hotel_id", "offer_type", "title", "days", "price_kes", "price_basis", "includes",
             "valid_from", "valid_to", "booking_url", "source_url", "seen_on", "checked_on", "status"],
    required={"id", "hotel_id", "offer_type", "title", "source_url", "seen_on", "status"},
    enums={"offer_type": {"brunch", "day_pass", "staycation", "spa", "dinner", "rooftop", "pool", "event"},
           "price_basis": {"", "per_person", "per_room_night", "per_couple", "per_group"},
           "status": {"draft", "live", "expired", "hidden"}},
    dates={"valid_from", "valid_to", "seen_on", "checked_on"},
    urls={"booking_url", "source_url"},
    unique="id",
)

# Things to do (docs/product/20, part 1). Facts and links only; every row starts hidden.
ACTIVITY_KINDS = {"Outdoors", "Wildlife", "Sights and culture", "Active and sport", "Games and fun",
                  "Classes and making", "Wellness", "Family and kids", "Shows and screens", "Views and sundowners",
                  "Bars and clubs"}
ACTIVITY_DAY_PARTS = {"morning", "afternoon", "sundowner", "evening", "late"}
ACTIVITY_PAIRS = (("minutes_min", "minutes_max"), ("price_min_kes", "price_max_kes"), ("group_min", "group_max"))
# day part windows in hours of the day; the late part runs from 23:00 to 05:00 the next day
ACTIVITY_WINDOWS = {"morning": (6, 12), "afternoon": (12, 17), "sundowner": (17, 19), "evening": (19, 23),
                    "late": (23, 29)}
OWN_HOURS_ITEM = re.compile(r"^(mon|tue|wed|thu|fri|sat|sun)(?:-(mon|tue|wed|thu|fri|sat|sun))? "
                            r"([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$")
WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
ACTIVITY_BOX = (-1.60, -0.90, 36.50, 37.20)   # lat south, lat north, lon west, lon east: Nairobi and its edge

ACTIVITIES = Spec(
    columns=["title", "kind", "place_name", "area", "lat", "lon", "day_parts", "minutes_min", "minutes_max",
             "best_at", "price_min_kes", "price_max_kes", "booking", "booking_link", "indoor_outdoor",
             "weather_matters", "group_min", "group_max", "age_limit", "good_with_kids", "open_rule", "own_hours",
             "source_url", "checked_on", "confidence", "state"],
    required={"title", "kind", "place_name", "area", "lat", "lon", "day_parts", "booking", "indoor_outdoor", "weather_matters",
              "good_with_kids", "open_rule", "source_url", "checked_on", "confidence", "state"},
    enums={"kind": ACTIVITY_KINDS,
           "best_at": {"", "sunrise", "sunset"},
           "booking": {"walk_in", "link", "call", "partner"},
           "indoor_outdoor": {"indoor", "outdoor", "both"},
           "weather_matters": {"yes", "no"},
           "good_with_kids": {"yes", "no", "unknown"},
           "open_rule": {"place_hours", "own_hours", "daylight", "by_booking"},
           "state": {"hidden"}},
    multi={"day_parts": ACTIVITY_DAY_PARTS},
    dates={"checked_on"},
    urls={"booking_link", "source_url"},
    unique="title",
)

EVENT_FEEDS = Spec(
    columns=["source_name", "kind", "site_url", "feed_url", "feed_type", "found_on_url", "robots_status",
             "checked_on", "switch", "notes"],
    required={"source_name", "kind", "site_url", "found_on_url", "feed_type", "robots_status", "checked_on", "switch"},
    enums={"kind": {"venue", "organiser", "mall", "culture_centre", "university", "media"},
           "feed_type": {"ical", "rss", "schema_org", "none"},
           "robots_status": {"allowed", "disallowed", "unreadable"},
           "switch": {"off", "on"}},
    dates={"checked_on"},
    urls={"site_url", "feed_url", "found_on_url"},
    unique="site_url",
)

SPECS: dict[str, Spec] = {
    "activities/nairobi.csv": ACTIVITIES,
    "venues/top500-checklist.csv": CHECKLIST,
    "events/recurring-2027.csv": RECURRING,
    "sources/sources.csv": SOURCES,
    "sources/business-event-sources.csv": BUSINESS_EVENT_SOURCES,
    "sources/event-feeds.csv": EVENT_FEEDS,
    "sources/hashtags.csv": HASHTAGS,
    "accounts/instagram-business-accounts.csv": ACCOUNTS,
    "partners/hotels.csv": HOTELS,
    "partners/hotel-offers.csv": OFFERS,
}

# CSVs that carry their own check (the row that adds the file adds its check). They are not in SPECS,
# so `validate` does not check their columns here. Each may be missing. When one is there, it is still
# read for personal data. Any CSV on neither list fails as unknown.
SELF_CHECKED: tuple[str, ...] = (
    "sources/source-register.csv",
    "events/weekly-programmes.csv",
    "goodfor/lexicon.csv",
    "goodfor/nairobi-seed.csv",
    "tools/copylint-words.csv",
)

# Personal data guard (repo rule 2). Business facts go in the admin console, not in git.
PHONE = re.compile(r"(?<![\w/=.-])(?:\+?254|0)[\s-]?[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DATE_2027 = re.compile(r"^(\d{4}(?:-\d{2}(?:-\d{2})?)?)(?:/(\d{4}-\d{2}(?:-\d{2})?))?$")
HANDLE = re.compile(r"^@[A-Za-z0-9._]{1,30}$")


def read_csv(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        rows = [{k: (v or "").strip() for k, v in r.items() if k is not None} for r in reader]
    return header, rows


def write_csv(path: Path, columns: list[str], rows: list[dict[str, str]]) -> None:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=columns, lineterminator="\n")
    w.writeheader()
    for r in rows:
        w.writerow({c: r.get(c, "") for c in columns})
    path.write_text(buf.getvalue(), encoding="utf-8")


def personal_data_problems(text: str) -> list[str]:
    out = []
    if PHONE.search(text):
        out.append("looks like a phone number (keep contacts in the admin console, not in git)")
    if EMAIL.search(text):
        out.append("looks like an email address (keep contacts in the admin console, not in git)")
    return out


def check_rows(name: str, spec: Spec, header: list[str], rows: list[dict[str, str]]) -> list[str]:
    errs: list[str] = []
    if header != spec.columns:
        missing = [c for c in spec.columns if c not in header]
        extra = [c for c in header if c not in spec.columns]
        errs.append(f"{name}: columns must be exactly {','.join(spec.columns)}"
                    + (f" (missing {missing})" if missing else "") + (f" (unexpected {extra})" if extra else ""))
        return errs
    seen: set[str] = set()
    for i, r in enumerate(rows, start=2):
        where = f"{name}:{i}"
        for c in spec.required:
            if not r.get(c):
                errs.append(f"{where}: {c} is empty")
        for c, allowed in spec.enums.items():
            v = r.get(c, "")
            if v and v not in allowed:
                errs.append(f"{where}: {c}={v!r} is not one of {sorted(allowed)}")
        for c, allowed in spec.multi.items():
            for v in filter(None, (x.strip() for x in r.get(c, "").split(";"))):
                if v not in allowed:
                    errs.append(f"{where}: {c} has {v!r}, not one of {sorted(allowed)}")
        for c in spec.dates:
            v = r.get(c, "")
            if v and not _is_date(v):
                errs.append(f"{where}: {c}={v!r} is not a date (YYYY-MM-DD)")
        for c in spec.urls:
            v = r.get(c, "")
            if v and not v.startswith("https://"):
                errs.append(f"{where}: {c} must be an https:// link")
        if spec.unique:
            k = r.get(spec.unique, "")
            if k in seen:
                errs.append(f"{where}: duplicate {spec.unique} {k!r}")
            seen.add(k)
        for c, v in r.items():
            if c in spec.urls:
                continue
            for p in personal_data_problems(v):
                errs.append(f"{where}: {c} {p}")
    if spec is RECURRING:
        errs += _check_recurring(name, rows)
    if spec is ACCOUNTS:
        errs += _check_accounts(name, rows)
    if spec is SOURCES:
        errs += _check_sources(name, rows)
    if spec is ACTIVITIES:
        errs += _check_activities(name, rows)
    if spec is EVENT_FEEDS:
        errs += _check_event_feeds(name, rows)
    return errs


def _check_activities(name: str, rows: list[dict[str, str]]) -> list[str]:
    errs = []
    for i, r in enumerate(rows, start=2):
        where = f"{name}:{i}"
        for c in ("place_name", "area"):
            if r[c].lower() in {"various", "nairobi", "n/a", "unknown"}:
                errs.append(f"{where}: {c}={r[c]!r} names no real place or area")
        for c in ("minutes_min", "minutes_max", "price_min_kes", "price_max_kes", "group_min", "group_max",
                  "age_limit"):
            if r[c] and not r[c].isdecimal():
                errs.append(f"{where}: {c}={r[c]!r} must be a whole number or empty")
        for lo, hi in ACTIVITY_PAIRS:
            if lo != "group_min" and bool(r[lo]) != bool(r[hi]):   # an operator may state only one group limit
                errs.append(f"{where}: {lo} and {hi} must both be set or both be empty")
            elif r[lo].isdecimal() and r[hi].isdecimal() and int(r[lo]) > int(r[hi]):
                errs.append(f"{where}: {lo} is above {hi}")
        if bool(r["lat"]) != bool(r["lon"]):
            errs.append(f"{where}: lat and lon must both be set or both be empty")
        elif r["lat"]:
            try:
                lat, lon = float(r["lat"]), float(r["lon"])
            except ValueError:
                errs.append(f"{where}: lat and lon must be numbers")
            else:
                s, n, w, e = ACTIVITY_BOX
                if not (s <= lat <= n and w <= lon <= e):
                    errs.append(f"{where}: the point {lat},{lon} is outside the Nairobi list's box")
        if r["booking"] == "link" and not r["booking_link"]:
            errs.append(f"{where}: booking=link needs a booking_link")
        if re.search(r"\d{7,}", r["booking_link"]):
            errs.append(f"{where}: booking_link holds a long number (a phone number?); no phone numbers in git")
        if r["checked_on"] and _is_date(r["checked_on"]) and dt.date.fromisoformat(r["checked_on"]) > dt.date.today():
            errs.append(f"{where}: checked_on {r['checked_on']} is in the future")
        parts = [x.strip() for x in r["day_parts"].split(";") if x.strip()]
        if r["open_rule"] == "daylight" and {"evening", "late"} & set(parts):
            errs.append(f"{where}: a daylight place cannot have evening or late day parts")
        if (r["open_rule"] == "own_hours") != bool(r["own_hours"]):
            errs.append(f"{where}: own_hours is filled when, and only when, open_rule=own_hours")
        elif r["own_hours"]:
            spans, bad = parse_own_hours(r["own_hours"])
            if bad:
                errs.append(f"{where}: own_hours {bad!r} must look like 'mon-fri 09:00-17:00;sat 10:00-16:00' "
                            "(day or day-day, then HH:MM-HH:MM; an end past midnight is the clock time of the next day)")
            else:
                for part in parts:
                    if part in ACTIVITY_WINDOWS and not _part_is_open(part, spans):
                        errs.append(f"{where}: day part {part!r} is outside the stated own_hours")
        try:
            ok = 0 <= float(r["confidence"]) <= 1
        except ValueError:
            ok = False
        if r["confidence"] and not ok:
            errs.append(f"{where}: confidence={r['confidence']!r} must be a number from 0 to 1")
    return errs


def parse_own_hours(text: str) -> tuple[list[tuple[int, int, int]], str]:
    """'mon-fri 09:00-17:00;sat 10:00-02:00' to ([(day 0-6, start minute, end minute)], first bad item or '').
    An end before the start is the clock time of the next day, allowed only up to 06:00."""
    spans: list[tuple[int, int, int]] = []
    for item in (x.strip() for x in text.split(";")):
        m = OWN_HOURS_ITEM.match(item)
        if not m:
            return [], item
        d1, d2 = WEEK.index(m.group(1)), WEEK.index(m.group(2) or m.group(1))
        start, end = int(m.group(3)) * 60 + int(m.group(4)), int(m.group(5)) * 60 + int(m.group(6))
        if d2 < d1 or end == start or (end < start and end > 6 * 60):
            return [], item
        if end < start:
            end += 24 * 60
        spans += [(d, start, end) for d in range(d1, d2 + 1)]
    return spans, ""


def _part_is_open(part: str, spans: list[tuple[int, int, int]]) -> bool:
    """True when the place is open for any time inside the day part on any stated day."""
    lo, hi = (h * 60 for h in ACTIVITY_WINDOWS[part])
    for _, start, end in spans:
        for shift in (-1440, 0, 1440):
            if start < hi + shift and end > lo + shift:
                return True
    return False


def _check_event_feeds(name: str, rows: list[dict[str, str]]) -> list[str]:
    errs: list[str] = []
    feeds: dict[str, int] = {}
    sites: dict[str, int] = {}
    for i, r in enumerate(rows, start=2):
        feed, kind = r.get("feed_url", ""), r.get("feed_type", "")
        if kind != "none" and not feed:
            errs.append(f"{name}:{i}: feed_type is {kind!r}, so feed_url is required")
        if kind == "none" and feed:
            errs.append(f"{name}:{i}: feed_type is 'none', so feed_url must be empty")
        if r.get("switch") == "on" and not feed:
            errs.append(f"{name}:{i}: switch is 'on' without a feed_url")
        if r.get("robots_status") != "allowed" and r.get("switch") != "off":
            errs.append(f"{name}:{i}: robots_status is not 'allowed', so switch must be 'off'")
        if feed:
            key = _bare_url(feed)
            if key in feeds:
                errs.append(f"{name}:{i}: feed_url repeats row {feeds[key]} ({feed})")
            feeds.setdefault(key, i)
        if r.get("site_url"):
            key = _bare_url(r["site_url"])
            if key in sites and r["site_url"] != rows[sites[key] - 2].get("site_url"):
                errs.append(f"{name}:{i}: site_url is the same site as row {sites[key]} (with or without www.)")
            sites.setdefault(key, i)
    return errs


def _bare_url(url: str) -> str:
    """An address without its scheme, a leading www. and a closing slash, in lower case: for spotting repeats."""
    return re.sub(r"^https?://(www\.)?", "", url.strip().lower()).rstrip("/")


def _is_date(v: str) -> bool:
    if not DATE.match(v):
        return False
    try:
        dt.date.fromisoformat(v)
    except ValueError:
        return False
    return True


def _check_recurring(name: str, rows: list[dict[str, str]]) -> list[str]:
    errs = []
    for i, r in enumerate(rows, start=2):
        try:
            start, end = parse_window(r["date_2027"])
        except ValueError as e:
            errs.append(f"{name}:{i}: date_2027 {e}")
            continue
        if start.year != 2027 and end.year != 2027:
            errs.append(f"{name}:{i}: date_2027 is not in 2027")
        if r["confidence"] == "confirmed-2027" and not r["date_basis"].lower().startswith("announced"):
            errs.append(f"{name}:{i}: confirmed-2027 needs date_basis starting 'announced'")
    return errs


def _check_accounts(name: str, rows: list[dict[str, str]]) -> list[str]:
    errs = []
    for i, r in enumerate(rows, start=2):
        if not HANDLE.match(r["handle"]):
            errs.append(f"{name}:{i}: handle must look like @name")
        if r["account_type"] == "personal":
            errs.append(f"{name}:{i}: personal accounts are never written here, in any status (public repo, rule 2); "
                        "delete the row and use the console's opt-out list")
    return errs


def _check_sources(name: str, rows: list[dict[str, str]]) -> list[str]:
    errs = []
    for i, r in enumerate(rows, start=2):
        if r["founders_risk"] == "yes" and r["switch"] != "off":
            errs.append(f"{name}:{i}: founder's-risk sources stay off until Nilay switches them on in writing "
                        "(DECISIONS.md)")
        if r["founders_risk"] == "yes" and r["risk_tier"] != "4":
            errs.append(f"{name}:{i}: founder's-risk sources are risk tier 4")
    return errs


def _span(part: str) -> tuple[dt.date, dt.date]:
    if len(part) == 4:
        y = int(part)
        return dt.date(y, 1, 1), dt.date(y, 12, 31)
    if len(part) == 7:
        y, mo = map(int, part.split("-"))
        nxt = dt.date(y + (mo == 12), mo % 12 + 1, 1)
        return dt.date(y, mo, 1), nxt - dt.timedelta(days=1)
    d = dt.date.fromisoformat(part)
    return d, d


def parse_window(v: str) -> tuple[dt.date, dt.date]:
    """'2027', '2027-03', '2027-03-12', '2027-03-12/2027-03-14' or '2027-04/2027-05' to (start, end)."""
    m = DATE_2027.match(v)
    if not m:
        raise ValueError(f"{v!r} must be YYYY, YYYY-MM, YYYY-MM-DD or a range FROM/TO of those")
    try:
        start, end = _span(m.group(1))
        if m.group(2):
            end = _span(m.group(2))[1]
    except ValueError as e:
        raise ValueError(f"{v!r}: {e}") from None
    if end < start:
        raise ValueError(f"{v!r} ends before it starts")
    return start, end


# ---------------------------------------------------------------------------------------------
# validate
# ---------------------------------------------------------------------------------------------

def cmd_validate(root: Path) -> int:
    errs: list[str] = []
    for rel, spec in SPECS.items():
        p = root / rel
        if not p.exists():
            errs.append(f"{rel}: missing")
            continue
        header, rows = read_csv(p)
        errs += check_rows(rel, spec, header, rows)
    for p in sorted(root.rglob("*.csv")):
        rel = p.relative_to(root).as_posix()
        if rel in SELF_CHECKED:
            for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), start=1):
                for prob in personal_data_problems(line):
                    errs.append(f"{rel}:{n}: {prob}")
        elif rel not in SPECS and "/tests/" not in f"/{rel}":
            errs.append(f"{rel}: unknown CSV (add it to SPECS or SELF_CHECKED in ops/tools/opscheck.py)")
    for p in sorted(list(root.rglob("*.toml")) + list(root.rglob("*.md"))):
        if "/tests/" in p.as_posix():
            continue
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), start=1):
            for prob in personal_data_problems(line):
                errs.append(f"{p.relative_to(root).as_posix()}:{n}: {prob}")
    errs += _check_collections(root / "collections/collections.toml")
    errs += _check_quotas(root / "venues/quotas.toml")
    for e in errs:
        print(e)
    print(f"{'OK' if not errs else 'FIX'}: {len(SPECS)} data files checked, {len(errs)} problem(s)")
    return 1 if errs else 0


def load_quotas(path: Path) -> dict:
    return tomllib.loads(path.read_text(encoding="utf-8"))


def _check_quotas(path: Path) -> list[str]:
    q = load_quotas(path)
    errs = []
    if sum(q["areas"].values()) != q["total"]:
        errs.append(f"venues/quotas.toml: areas add up to {sum(q['areas'].values())}, not {q['total']}")
    if abs(sum(q["categories"].values()) - 1.0) > 1e-6:
        errs.append("venues/quotas.toml: category shares must add up to 1.0")
    if max(q["targets"].values()) != q["total"]:
        errs.append("venues/quotas.toml: the last weekly target must equal total")
    return errs


# ---------------------------------------------------------------------------------------------
# checklist: build or top up the top-500 list from a candidate export
# ---------------------------------------------------------------------------------------------

def split_quota(n: int, shares: dict[str, float]) -> dict[str, int]:
    """Largest-remainder split of n by shares (sums to n exactly)."""
    raw = {k: n * s for k, s in shares.items()}
    out = {k: int(v) for k, v in raw.items()}
    left = n - sum(out.values())
    for k in sorted(raw, key=lambda k: (-(raw[k] - out[k]), k))[:left]:
        out[k] += 1
    return out


def select_venues(candidates: list[dict[str, str]], existing: list[dict[str, str]], quotas: dict) -> list[dict[str, str]]:
    """Keep every existing row; add the best candidates until each area's active count meets its quota."""
    areas = quotas["areas"]
    shares = quotas["categories"]
    have = {r["place_id"] for r in existing}

    def area_of(r: dict[str, str]) -> str:
        return r["area"] if r["area"] in areas and r["area"] != "other" else "other"

    active = [r for r in existing if r["status"] not in DROPPED]
    count: dict[tuple[str, str], int] = {}
    for r in active:
        key = (area_of(r), r["category"])
        count[key] = count.get(key, 0) + 1

    pool = sorted((c for c in candidates if c["place_id"] not in have and c["category"] in shares),
                  key=lambda c: (-float(c.get("score") or 0), c["name"].lower(), c["place_id"]))
    added: list[dict[str, str]] = []
    taken: set[str] = set()

    for area, aq in areas.items():
        want = split_quota(aq, shares)
        in_area = [c for c in pool if area_of(c) == area]
        for cat, n in want.items():
            need = n - count.get((area, cat), 0)
            for c in in_area:
                if need <= 0:
                    break
                if c["category"] == cat and c["place_id"] not in taken:
                    added.append(c)
                    taken.add(c["place_id"])
                    need -= 1
        # Fill an area's gaps with its best other venues, whatever the category.
        short = aq - sum(v for (a, _), v in count.items() if a == area) - sum(1 for c in added if area_of(c) == area)
        for c in in_area:
            if short <= 0:
                break
            if c["place_id"] not in taken:
                added.append(c)
                taken.add(c["place_id"])
                short -= 1

    rows = [dict(r) for r in existing]
    start = max([int(r["rank"]) for r in rows if r["rank"].isdigit()] or [0])
    for i, c in enumerate(sorted(added, key=lambda c: -float(c.get("score") or 0)), start=1):
        rows.append({"rank": str(start + i), "place_id": c["place_id"], "name": c["name"], "category": c["category"],
                     "subcategory": c.get("subcategory", ""), "area": c["area"], "score": c.get("score", ""),
                     "status": "todo"})
    return rows


def cmd_checklist(path: Path, src: Path, quotas_path: Path) -> int:
    existing = read_csv(path)[1] if path.exists() else []
    _, cands = read_csv(src)
    for c in cands:
        c["category"] = c.get("category", "").split("-")[0]
    rows = select_venues(cands, existing, load_quotas(quotas_path))
    write_csv(path, CHECKLIST.columns, rows)
    print(f"{path}: {len(existing)} kept, {len(rows) - len(existing)} added, {len(rows)} rows")
    return 0


# ---------------------------------------------------------------------------------------------
# progress: where the hand-check stands against the weekly targets
# ---------------------------------------------------------------------------------------------

def progress_report(rows: list[dict[str, str]], quotas: dict, today: dt.date) -> tuple[str, bool]:
    done = [r for r in rows if r["status"] in DONE]
    dropped = [r for r in rows if r["status"] in DROPPED]
    total = quotas["total"]
    targets = sorted((dt.date.fromisoformat(k), v) for k, v in quotas["targets"].items())
    due = 0
    for day, v in targets:
        if day <= today:
            due = v
    nxt = next(((d, v) for d, v in targets if d > today), None)
    behind = len(done) < due
    lines = [f"Top-500 hand-check, {today.isoformat()}",
             f"Done {len(done)} of {total} ({100 * len(done) // max(total, 1)}%). Target by now: {due}."
             + (f" Behind by {due - len(done)}." if behind else " On track."),
             ]
    if nxt:
        lines.append(f"Next target: {nxt[1]} by {nxt[0].isoformat()} ({nxt[1] - len(done)} to go).")
    week_ago = today - dt.timedelta(days=7)
    last7 = sum(1 for r in done if r.get("checked_on") and _is_date(r["checked_on"])
                and week_ago < dt.date.fromisoformat(r["checked_on"]) <= today)
    lines.append(f"Checked in the last 7 days: {last7}.")
    if dropped:
        lines.append(f"Dropped (closed, not found, duplicate, skipped): {len(dropped)}; run `checklist` again to top up.")
    lines.append("")
    lines.append(_table("By status", _count(rows, "status")))
    lines.append(_table("Done by area", _count(done, "area"), _count(rows, "area")))
    lines.append(_table("Done by category", _count(done, "category"), _count(rows, "category")))
    claims = _count(rows, "claim_status")
    lines.append(_table("Claim messages", {k or "not sent": v for k, v in claims.items()}))
    wa = _count(rows, "whatsapp_booking")
    lines.append(_table("WhatsApp booking opt-in", {k or "not asked": v for k, v in wa.items()}))
    yes = wa.get("yes", 0)
    lines.append(f"Opted in to WhatsApp booking: {yes} of the 20 needed by 28 Feb (B38).")
    stale = [r for r in done if r["status"] not in DROPPED and r.get("checked_on") and _is_date(r["checked_on"])
             and (today - dt.date.fromisoformat(r["checked_on"])).days > 30]
    if stale:
        lines.append(f"Checked more than 30 days ago (re-check before beta): {len(stale)}.")
    return "\n".join(lines), behind


def _count(rows: list[dict[str, str]], col: str) -> dict[str, int]:
    out: dict[str, int] = {}
    for r in rows:
        out[r.get(col, "")] = out.get(r.get(col, ""), 0) + 1
    return dict(sorted(out.items(), key=lambda kv: (-kv[1], kv[0])))


def _table(title: str, counts: dict[str, int], of: dict[str, int] | None = None) -> str:
    lines = [f"{title}:"]
    keys = list(of) if of else list(counts)
    for k in keys:
        lines.append(f"  {k or '(empty)':<22} {counts.get(k, 0):>4}" + (f" / {of[k]}" if of else ""))
    return "\n".join(lines)


def cmd_progress(path: Path, quotas_path: Path, today: dt.date) -> int:
    _, rows = read_csv(path)
    text, behind = progress_report(rows, load_quotas(quotas_path), today)
    print(text)
    return 1 if behind else 0


# ---------------------------------------------------------------------------------------------
# recurring events: what to look for soon, and the admin console's series.save shape
# ---------------------------------------------------------------------------------------------

def due_report(rows: list[dict[str, str]], today: dt.date, weeks: int) -> list[str]:
    """Series whose look-out window opens within `weeks`: start looking 8 weeks before (business
    events and fairs announce 2-12 months ahead; research 29 Nov, section C1)."""
    out = []
    horizon = today + dt.timedelta(weeks=weeks)
    for r in rows:
        try:
            start, end = parse_window(r["date_2027"])
        except ValueError:
            continue
        look_from = start - dt.timedelta(weeks=8)
        if end >= today and look_from <= horizon:
            flag = "CONFIRM DATE" if r["confidence"] != "confirmed-2027" and r["confidence"] != "fixed-by-law" else "ok"
            out.append(f"{start.isoformat()}  {r['id']:<8} {r['name']}  [{r['confidence']}] {flag}")
    return sorted(out)


def cmd_due(path: Path, today: dt.date, weeks: int) -> int:
    _, rows = read_csv(path)
    lines = due_report(rows, today, weeks)
    print(f"Recurring events to look for between {today.isoformat()} and "
          f"{(today + dt.timedelta(weeks=weeks)).isoformat()} (window opens 8 weeks before):")
    print("\n".join(lines) if lines else "  none")
    return 0


def series_fields(r: dict[str, str]) -> dict:
    start, end = parse_window(r["date_2027"])
    f = {"title": r["name"], "next_window_start": start.isoformat(), "next_window_end": end.isoformat()}
    if len(r["date_2027"]) > 4:          # a bare year says nothing about the usual month
        f["usual_month"] = start.month
    if r.get("organiser"):
        f["organiser_name"] = r["organiser"]
    if r["category"] != "holiday":
        f["recurrence_rule"] = "FREQ=YEARLY"
    return f


def cmd_series(path: Path) -> int:
    _, rows = read_csv(path)
    out = [{"ops_id": r["id"], "action": "series.save", "fields": series_fields(r), "source_url": r["source_url"],
            "confidence": r["confidence"]} for r in rows if r["category"] != "holiday"]
    json.dump(out, sys.stdout, indent=2, ensure_ascii=False)
    print()
    return 0


# ---------------------------------------------------------------------------------------------
# collections: does each of the 12 have enough checked venues?
# ---------------------------------------------------------------------------------------------

def load_collections(path: Path) -> list[dict]:
    return tomllib.loads(path.read_text(encoding="utf-8"))["collection"]


def _check_collections(path: Path) -> list[str]:
    errs = []
    if not path.exists():
        return ["collections/collections.toml: missing"]
    cols = load_collections(path)
    if len(cols) != 12:
        errs.append(f"collections/collections.toml: {len(cols)} collections, B38 asks for 12")
    ids = set()
    for c in cols:
        for k in ("id", "title", "occasion", "promise", "min_items", "max_items", "kind", "must", "never",
                  "recheck_days", "publish_by"):
            if k not in c:
                errs.append(f"collections/collections.toml: {c.get('id', '?')} has no {k}")
        if c.get("id") in ids:
            errs.append(f"collections/collections.toml: duplicate id {c['id']}")
        ids.add(c.get("id"))
        if len(c.get("title", "")) > 80:
            errs.append(f"collections/collections.toml: {c['id']} title over 80 characters")
    return errs


def collections_report(rows: list[dict[str, str]], cols: list[dict], today: dt.date) -> tuple[str, bool]:
    lines = ["Collections (venues the curator tagged in the checklist `collections` column):"]
    short = False
    for c in cols:
        members = [r for r in rows if c["id"] in [x.strip() for x in r.get("collections", "").split(";")]]
        good = [r for r in members if r["status"] in {"checked", "fixed"} and r.get("checked_on")
                and _is_date(r["checked_on"])
                and (today - dt.date.fromisoformat(r["checked_on"])).days <= int(c["recheck_days"])]
        bad = [r for r in members if r["status"] in DROPPED]
        if c["kind"] == "events":
            state = "events: filled from the events feed, not the checklist"
        else:
            state = "ready" if len(good) >= int(c["min_items"]) else f"needs {int(c['min_items']) - len(good)} more"
            short = short or len(good) < int(c["min_items"])
        extra = f"; {len(bad)} tagged but dropped" if bad else ""
        lines.append(f"  {c['id']:<22} {len(good):>3} fresh / {len(members):>3} tagged  {state}{extra}")
    return "\n".join(lines), short


def cmd_collections(path: Path, cols_path: Path, today: dt.date) -> int:
    _, rows = read_csv(path)
    text, short = collections_report(rows, load_collections(cols_path), today)
    print(text)
    return 1 if short else 0


# ---------------------------------------------------------------------------------------------
# hotel offers: hide what has expired, flag what needs a re-check
# ---------------------------------------------------------------------------------------------

def offers_report(rows: list[dict[str, str]], today: dt.date) -> list[str]:
    out = []
    for r in rows:
        if r["status"] != "live":
            continue
        if not r.get("valid_to"):
            out.append(f"{r['id']}: live with no end date; hide it or ask the hotel for one (research 29 Nov, B3)")
        elif dt.date.fromisoformat(r["valid_to"]) < today:
            out.append(f"{r['id']}: ended {r['valid_to']}; set status expired")
        checked = r.get("checked_on") or r.get("seen_on")
        if checked and (today - dt.date.fromisoformat(checked)).days > 7:
            out.append(f"{r['id']}: last checked {checked}; re-check this week (weekly rule)")
        if not r.get("booking_url"):
            out.append(f"{r['id']}: no booking link; a deal without one stays hidden")
    return out


def cmd_offers(path: Path, today: dt.date) -> int:
    _, rows = read_csv(path)
    out = offers_report(rows, today)
    print("\n".join(out) if out else "All live offers are in date, checked this week and bookable.")
    return 1 if out else 0


# ---------------------------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today(), help="YYYY-MM-DD (default: today)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    v = sub.add_parser("validate", help="check every ops data file")
    v.add_argument("--root", type=Path, default=OPS)
    c = sub.add_parser("checklist", help="build or top up the top-500 checklist from a candidate export")
    c.add_argument("checklist", type=Path)
    c.add_argument("--from", dest="src", type=Path, required=True)
    c.add_argument("--quotas", type=Path, default=OPS / "venues/quotas.toml")
    p = sub.add_parser("progress", help="hand-check progress against the weekly targets")
    p.add_argument("checklist", type=Path)
    p.add_argument("--quotas", type=Path, default=OPS / "venues/quotas.toml")
    d = sub.add_parser("due", help="recurring events to look for soon")
    d.add_argument("recurring", type=Path)
    d.add_argument("--weeks", type=int, default=6)
    s = sub.add_parser("series", help="recurring events as series.save fields (JSON)")
    s.add_argument("recurring", type=Path)
    k = sub.add_parser("collections", help="is each collection full of fresh, checked venues?")
    k.add_argument("checklist", type=Path)
    k.add_argument("--collections", type=Path, default=OPS / "collections/collections.toml")
    o = sub.add_parser("offers", help="hotel offers to expire or re-check")
    o.add_argument("offers", type=Path)
    a = ap.parse_args(argv)
    if a.cmd == "validate":
        return cmd_validate(a.root)
    if a.cmd == "checklist":
        return cmd_checklist(a.checklist, a.src, a.quotas)
    if a.cmd == "progress":
        return cmd_progress(a.checklist, a.quotas, a.today)
    if a.cmd == "due":
        return cmd_due(a.recurring, a.today, a.weeks)
    if a.cmd == "series":
        return cmd_series(a.recurring)
    if a.cmd == "collections":
        return cmd_collections(a.checklist, a.collections, a.today)
    if a.cmd == "offers":
        return cmd_offers(a.offers, a.today)
    return 2


if __name__ == "__main__":
    sys.exit(main())
