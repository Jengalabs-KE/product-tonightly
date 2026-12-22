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
    python3 ops/tools/opscheck.py source-health

Each command prints plain text (or JSON for `series`) and exits 1 when something needs fixing.

Known limit of `source-health`: it does not see a changed writer that puts a fixed value into its insert or binds
`source_kind` again later. All its limits are listed above CONFIG_TO_LIST.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import re
import sys
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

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
# source-health: the source list, the database's sources and the city config must agree (pex17)
# ---------------------------------------------------------------------------------------------
#
# Three places name our sources, each in its own words:
#   the list        ops/sources/sources.csv (what we plan; `switch` says on, waiting or off)
#   the database    the rows migrations put in `public.sources` (key, type, licence class, risk tier)
#   the config      services/discovery/config/cities/*.toml (what the night run reads; `enabled = false` is off)
# The keys differ (`luma-nairobi`, `luma:nairobi`), so the two tables below say which list row each config
# source and each database seed stands for. A source the tables do not name fails the check: whoever adds a
# source to the config or a migration adds its list row and its line here.
#
# Known limits (each needs a change that code review should see; none is caught by this command):
#   the writer      only source_kind, SOURCE_KIND, RISK and the line that takes them are read. A fixed value put
#                   straight into the insert, or `source_kind` bound to something else later, is not seen.
#   the migrations  a call of a function that changes sources (`select private.x()`), or a write through a view,
#                   does not name the table. The discovery database test (test_source_health.py, on a database built
#                   from the migrations) compares the rows really left there, which covers both.

CONFIG_TO_LIST: dict[str, str] = {
    "luma:nairobi": "luma-nairobi",
    "ticketing:ticketsasa": "ticketsasa",
    "ticketing:mookh": "mookh",
    "ticketing:quicket": "quicket",
    "ig:business_discovery": "ig-business-discovery",
    "ig:connected": "venue-connected",
    "fb_page_connected:nairobi": "venue-connected",
    "tiktok_connected:nairobi": "venue-connected",
    "ical:venues": "ical-venues",
    "rss:organisers": "ical-venues",
    "jsonld:seeds": "jsonld-seeds",
    "vendor:apify": "fr-a-vendor-google",
    "poster:whatsapp": "submissions",
    "poster:inbox": "submissions",
    "submissions:form": "submissions",
    "ig:hashtag": "ig-hashtags",
    "venue_events:nairobi": "venue-sites",
}

DB_TO_LIST: dict[str, str] = {
    "overture": "overture",
    "osm": "osm",
    "google": "google-places-ids",
    "venue": "claims",
    "user": "user-signals",
    "staff": "staff",
    "submissions": "submissions",
    "vendor.apify": "fr-a-vendor-google",
    "fsq": "fsq-os",
    "venue_site": "venue-sites",
    "google_maps_web": "fr-b-google-pages",
}

# Mismatches this tool's own files cannot fix (the list, the config and the migrations are owned elsewhere).
# Each is printed on every run with its reason and does not fail the check. When one is fixed, the check fails
# until its line is removed here, so this list cannot go stale. Keys are the problem ids the check prints.
KNOWN_GAPS: dict[str, str] = {
    "db-no-list-row:partner": (
        "migration b08_03 seeds a catch-all 'partner' source (partner feeds, unspecified). The list has no row for "
        "it; partner-hotels is not the same thing. Fix: add a sources.csv row, then map it in DB_TO_LIST"),
    "db-no-list-row:tilly_finder": (
        "migration b28_01 seeds 'tilly_finder' (live finds from Tilly's web reads). The list has no row for it. "
        "Fix: add a sources.csv row, then map it in DB_TO_LIST"),
    "db-differs:submissions:licence_class": (
        "migration b31_02 files submissions as public_page on purpose (one user's word must not outrank open "
        "data); the list says venue. Fix: change the sources.csv row to public_page"),
    "db-differs:submissions:risk_tier": (
        "migration b31_02 gives submissions risk tier 2; the list says 1. Fix: change the sources.csv row to 2"),
    **{f"writer-differs:{sid}:risk_tier": (
        f"writer.py maps risk word 'medium' to tier 2 (and 'high' to 3), so the row it makes for {sid} is softer than "
        f"the list's tier {tier}. Fix: in the config, change risk_tier to 'medium-high' (the writer maps it to 3), then "
        "remove this line")
       for sid, tier in (("ticketing:ticketsasa", 3), ("ticketing:mookh", 3), ("ticketing:quicket", 3))},
    "writer-differs:vendor:apify:risk_tier": (
        "the config says 'high', which the writer maps to tier 3; the list says tier 4 (founder's risk). "
        "Fix: raise the writer's RISK for 'high' to 4, or lower the list row to 3"),
    **{f"writer-differs:{sid}:{col}": (
        f"{sid}'s adapter has no entry in writer.py SOURCE_KIND, so the writer files it as site/public_page; the "
        "list row 'venue-connected' says venue/venue (a venue's own connected account). "
        "Fix: add the adapter to SOURCE_KIND as ('venue', 'venue'), then remove this line")
       for sid in ("ig:connected", "fb_page_connected:nairobi", "tiktok_connected:nairobi")
       for col in ("db_type", "licence_class")},
    "writer-differs:ig:business_discovery:db_type": (
        "no SOURCE_KIND entry for the 'ig_business_discovery' adapter, so the writer files it as 'site'; the list says "
        "social_account. Fix: add it to SOURCE_KIND as ('social_account', 'public_page'), then remove this line"),
    **{f"writer-differs:{sid}:licence_class": (
        f"{sid} is a submissions form: the writer files it as public_page (like seed 'submissions', on purpose); "
        "the list row 'submissions' says venue. Fix: change the sources.csv row to public_page (same fix as the "
        "'submissions' seed gap), then remove this line")
       for sid in ("poster:inbox", "poster:whatsapp", "submissions:form")},
    # Added by main after this check was written. None is approved by being here: each waits for its list row.
    **{f"config-no-list-row:{sid}": (
        f"main added config source {sid!r} (switched off) with no row in sources.csv. "
        "Fix: add its row and its CONFIG_TO_LIST line, then remove this line")
       for sid in ("eventbrite:nairobi", "reddit:nairobi", "gtrends:nairobi")},
    **{f"db-no-list-row:{key}": (
        f"a migration on main seeds {key!r} (paused) with no row in sources.csv. "
        "Fix: add its row and its DB_TO_LIST line, then remove this line")
       for key in ("wikidata", "eventbrite:nairobi")},
    # Sources that have a list row, mapped to it, where the two do not say the same.
    "writer-differs:ig:hashtag:db_type": (
        "no SOURCE_KIND entry for the 'ig_hashtag' adapter, so the writer files it as 'site'; the list row "
        "'ig-hashtags' says social_account. Fix: add it to SOURCE_KIND as ('social_account', 'public_page'), then "
        "remove this line"),
    "writer-differs:venue_events:nairobi:risk_tier": (
        "the config says 'low-medium', which the writer maps to tier 2; the list row 'venue-sites' says 3. Fix: in "
        "the config, raise risk_tier to 'medium-high' (or lower the list row to 2), then remove this line"),
    "db-differs:venue_site:risk_tier": (
        "the migration pdven_venue_site_source seeds 'venue_site' with tier 2; the list row 'venue-sites' says 3. "
        "Fix: a new migration that sets tier 3 (or lower the list row), then remove this line"),
    "switch:venue-sites": (
        "the list says venue sites are on, but their one config source is off. Fix: set the sources.csv row to "
        "waiting (or switch the source on with Nilay's yes), then remove this line"),
    **{f"db-differs:{key}:paused": (
        f"migrations seed {key!r} unpaused, but the list row is not switched on. Fix: pause it in a new migration, "
        "or set the sources.csv row to on, then remove this line")
       for key in ("google", "osm")},
    "switch:luma-nairobi": (
        "the config switched the Luma feed off until Nilay's yes (plan/18 2c); the list still says on. "
        "Fix: set the sources.csv row to waiting, then remove this line"),
    "switch:ical-venues": (
        "both calendar feed sources are off until feeds are cleared one by one (plan/18 2c); the list still says on. "
        "Fix: set the sources.csv row to waiting, then remove this line"),
    "spelling:vendor.apify:vendor:apify": (
        "the vendor importer and migration b27_01 use 'vendor.apify'; the discovery config and its purge command "
        "use 'vendor:apify', so the writer would make a second row. Fix: one spelling in the config and its CLI help"),
}

# Every gap above is pinned to the values it is about, as (what the writer, database or config makes, what it is
# held against). Rows read type/licence/tier; a database seed adds its `paused` value. A change to either value,
# however small, is a new mismatch and fails the check; the pin has to be changed on purpose.
KNOWN_GAP_VALUES: dict[str, tuple[str, str]] = {
    "db-differs:submissions:licence_class": ("public_page", "venue"),
    "db-differs:submissions:risk_tier": ("2", "1"),
    "writer-differs:ticketing:ticketsasa:risk_tier": ("2", "3"),
    "writer-differs:ticketing:mookh:risk_tier": ("2", "3"),
    "writer-differs:ticketing:quicket:risk_tier": ("2", "3"),
    "writer-differs:vendor:apify:risk_tier": ("3", "4"),
    "writer-differs:ig:connected:db_type": ("site", "venue"),
    "writer-differs:ig:connected:licence_class": ("public_page", "venue"),
    "writer-differs:fb_page_connected:nairobi:db_type": ("site", "venue"),
    "writer-differs:fb_page_connected:nairobi:licence_class": ("public_page", "venue"),
    "writer-differs:tiktok_connected:nairobi:db_type": ("site", "venue"),
    "writer-differs:tiktok_connected:nairobi:licence_class": ("public_page", "venue"),
    "writer-differs:ig:business_discovery:db_type": ("site", "social_account"),
    "writer-differs:poster:inbox:licence_class": ("public_page", "venue"),
    "writer-differs:poster:whatsapp:licence_class": ("public_page", "venue"),
    "writer-differs:submissions:form:licence_class": ("public_page", "venue"),
    "db-no-list-row:partner": ("partner/partner/2/-", "no list row"),
    "db-no-list-row:tilly_finder": ("site/public_page/3/-", "no list row"),
    "db-no-list-row:wikidata": ("dataset/open/1/true", "no list row"),
    "db-no-list-row:eventbrite:nairobi": ("site/partner/2/true", "no list row"),
    "writer-differs:ig:hashtag:db_type": ("site", "social_account"),
    "writer-differs:venue_events:nairobi:risk_tier": ("2", "3"),
    "db-differs:venue_site:risk_tier": ("2", "3"),
    "switch:venue-sites": ("off: venue_events:nairobi", "on"),
    "db-differs:google:paused": ("paused false", "waiting"),
    "db-differs:osm:paused": ("paused false", "waiting"),
    "config-no-list-row:eventbrite:nairobi": ("site/public_page/2 off", "no list row"),
    "config-no-list-row:reddit:nairobi": ("feed/public_page/2 off", "no list row"),
    "config-no-list-row:gtrends:nairobi": ("feed/public_page/1 off", "no list row"),
    "switch:luma-nairobi": ("off: luma:nairobi", "on"),
    "switch:ical-venues": ("off: ical:venues, rss:organisers", "on"),
    "spelling:vendor.apify:vendor:apify": ("vendor/vendor/4/true", "vendor/vendor/3"),
}

# List rows that are switched on but that no config source and no migration seed stands for, each with the reason.
# A hand-run row is done by a person in the console; a not-built row waits for a reader. Any other row that is
# on and that nothing maps to fails the check: it would say "on" while nothing reads it.
LIST_ONLY: dict[str, str] = {
    "ig-watch-list": "hand work: the curator types new events and openings into the console with the post link",
    "partner-hotels": "hand work: the curator enters brunch, day-pass and staycation offers by hand",
    "business-events": "hand work: the curator enters expos, conferences and networking events by hand",
    "aggregators": "hand work: the curator reads aggregator leads and confirms them with the organiser",
    "press": "hand work: the curator reads the press for openings and festivals",
}

FEED_ADAPTERS = {"ical", "rss"}
WRITER_PATH = "services/discovery/src/discovery/writer.py"


# The migrations are read token by token, never by wording: comments, strings, quoted names and dollar-quoted
# bodies are each one token, so a ';' or a keyword inside them changes nothing. A statement that names the
# `sources` table is then either one the check can read (a plain insert of literal values, an update of
# harmless columns, a few statements that cannot change a row's values) or it fails the check.
_SQL_TOKEN = re.compile(
    r"""(?P<space>\s+|--[^\n]*)
      | (?P<comment>/\*)
      | (?P<estr>[eE]'(?:\\.|''|[^'\\])*')
      | (?P<str>'(?:''|[^'])*')
      | (?P<qident>"(?:""|[^"])*")
      | (?P<body>(?P<tag>\$(?:[A-Za-z_]\w*)?\$).*?(?P=tag))
      | (?P<num>\d+(?:\.\d+)?)
      | (?P<word>[^\W\d][\w$]*)
      | (?P<punct>::|.)""", re.S | re.X)

# What a source is, and whether it may run: a change to any of these after the seed is never applied by this check.
WATCHED_COLUMNS = {"id", "key", "type", "licence_class", "risk_tier", "paused", "opted_out"}


# Statements a person has read and found to leave every source row as it was, though the check cannot: by the
# hash of their tokens, so any change to one (or a new one like it) fails until it is read again.
READ_BY_HAND: dict[str, str] = {
    "01b221581ec45917": "b26_01: a `do` block that only creates the writer's row-level policies, `sources` among the tables",
}


# Seeds that a trigger pauses while the migrations run, which no statement on `sources` shows. The discovery
# database test compares these with the rows really left in the database.
PAUSED_AFTER_SEED: dict[str, str] = {
    "vendor.apify": "b27_01: the vendor flag starts false, and its trigger pauses every vendor source",
}


def _statement_hash(tokens: list) -> str:
    return hashlib.sha256(repr(tokens).encode()).hexdigest()[:16]


def _sql_tokens(sql: str) -> list[tuple[str, str]]:
    """(kind, text) tokens. Words and quoted names are lower case; strings and bodies are their contents."""
    out: list[tuple[str, str]] = []
    i = 0
    while i < len(sql):
        m = _SQL_TOKEN.match(sql, i)
        kind, text, i = m.lastgroup, m.group(), m.end()
        if kind == "comment":  # /* ... */ nests in PostgreSQL
            depth = 1
            while depth and i < len(sql):
                step = 2 if sql[i:i + 2] in ("/*", "*/") else 1
                depth += {"/*": 1, "*/": -1}.get(sql[i:i + 2], 0)
                i += step
        elif kind == "str":
            out.append(("str", text[1:-1].replace("''", "'")))
        elif kind == "estr":
            out.append(("str", text[2:-1]))
        elif kind == "qident":
            out.append(("word", text[1:-1].replace('""', '"').lower()))
        elif kind == "body":
            n = len(m.group("tag"))
            out.append(("body", text[n:-n]))
        elif kind == "word":
            out.append(("word", text.lower()))
        elif kind != "space":
            out.append((kind, text))
    return out


def _split(tokens: list, sep: str) -> list[list]:
    """The tokens cut at every `sep` that is not inside brackets."""
    parts: list[list] = [[]]
    depth = 0
    for t in tokens:
        if t[0] == "punct" and t[1] in "()[]":
            depth += 1 if t[1] in "([" else -1
        if depth == 0 and t == ("punct", sep):
            parts.append([])
        else:
            parts[-1].append(t)
    return [p for p in parts if p]


def _names_sources(tokens: list) -> bool:
    """Whether the statement names the table: `sources` or `public.sources`, not another schema's or a column."""
    return any(t == ("word", "sources") and (i == 0 or tokens[i - 1] != ("punct", ".")
                                             or (i > 1 and tokens[i - 2] == ("word", "public")))
               for i, t in enumerate(tokens))


def _table_at(tokens: list, i: int) -> tuple[bool, int]:
    """The table name at tokens[i] (after `if exists`, `only`): is it `sources`, and where the rest begins."""
    while i < len(tokens) and tokens[i][1] in ("if", "exists", "only", "table"):
        i += 1
    schema = "public"
    if tokens[i + 1:i + 2] == [("punct", ".")]:
        schema, i = tokens[i][1], i + 2
    return tokens[i:i + 1] == [("word", "sources")] and schema == "public", i + 1


def _set_columns(tokens: list) -> list[str] | None:
    """The columns of `set a = .., b = ..` (tokens start after `set`), or None for any other form."""
    end, depth = len(tokens), 0
    for i, (_, text) in enumerate(tokens):
        depth += {"(": 1, ")": -1}.get(text, 0)
        if depth == 0 and text in ("where", "from", "returning"):
            end = i
            break
    cols = []
    for item in _split(tokens[:end], ","):
        if len(item) < 3 or item[0][0] != "word" or item[1] != ("punct", "="):
            return None
        cols.append(item[0][1])
    return cols or None


def _literal(item: list) -> str | None:
    """A plain literal, with or without a cast: a string, a number, true, false or null. None for anything else."""
    if ("punct", "::") in item:
        at = item.index(("punct", "::"))
        if not all(kind == "word" or text in ".[]" for kind, text in item[at + 1:]):
            return None
        item = item[:at]
    if len(item) == 2 and item[0] == ("punct", "-") and item[1][0] == "num":
        return "-" + item[1][1]
    if len(item) == 1 and (item[0][0] in ("str", "num") or item[0][1] in ("true", "false", "null")):
        return item[0][1]
    return None


def _group(tokens: list, i: int) -> tuple[list | None, int]:
    """The contents of the bracketed group that starts at tokens[i], and where it ends."""
    if tokens[i:i + 1] != [("punct", "(")]:
        return None, i
    depth = 0
    for j in range(i, len(tokens)):
        depth += {"(": 1, ")": -1}.get(tokens[j][1], 0) if tokens[j][0] == "punct" else 0
        if depth == 0:
            return tokens[i + 1:j], j + 1
    return None, i


def _read_insert(tokens: list, i: int) -> tuple[list[dict[str, str]], list[str]] | None:
    """`(columns) values (..), (..) [on conflict ..]` from tokens[i]: the rows, and the columns an
    `on conflict do update` sets. None when it is any other form."""
    cols, i = _group(tokens, i)
    if not cols or tokens[i:i + 1] != [("word", "values")]:
        return None
    cols = [c[0][1] for c in _split(cols, ",")]
    rows, i = [], i + 1
    while True:
        items, i = _group(tokens, i)
        if items is None:
            return None
        values = [_literal(v) for v in _split(items, ",")]
        if len(values) != len(cols) or None in values or "key" not in cols:
            return None
        rows.append(dict(zip(cols, values)))
        if tokens[i:i + 1] != [("punct", ",")]:
            break
        i += 1
    rest = tokens[i:]
    words = [t[1] for t in rest]
    if not rest or words[0] == "returning":
        return rows, []
    if words[:2] != ["on", "conflict"] or "do" not in words:
        return None
    action = words.index("do") + 1
    if words[action:action + 1] == ["nothing"]:
        return rows, []
    if words[action:action + 2] != ["update", "set"]:
        return None
    cols = _set_columns(rest[action + 2:])
    return None if cols is None else (rows, cols)


def _alter_is_harmless(action: list) -> bool:
    """One `alter table public.sources` action that cannot change what an existing row says."""
    words = [t[1] for t in action]
    if words[:2] in (["enable", "row"], ["force", "row"], ["drop", "constraint"], ["validate", "constraint"],
                     ["owner", "to"], ["add", "constraint"]):
        return True
    if words[:1] != ["add"]:
        return False
    name = [w for w in words[1:] if w not in ("column", "if", "not", "exists")][:1]
    return bool(name) and name[0] not in WATCHED_COLUMNS


def _read_statement(tokens: list) -> tuple[list[dict[str, str]], list[str]] | None:
    """One statement: (rows it seeds, columns of `sources` it updates), or None if the check cannot read it."""
    words = [t[1] if t[0] == "word" else "" for t in tokens] + ["", "", "", ""]
    nothing: tuple[list, list] = ([], [])
    if words[0] == "create" and ("function" in words[1:4] or "procedure" in words[1:4]):
        return nothing  # its body runs when called (a staff edit), not when the migration is applied
    if words[0] == "do":  # a block can build any statement: it must not name the table at all
        bodies = [t[1] for t in tokens if t[0] in ("body", "str")]
        for body in bodies:
            inner = _sql_tokens(body)
            if _names_sources(inner) or any(k in ("str", "body") and re.search(r"\bsources\b", v, re.I)
                                            for k, v in inner):
                return None
        return nothing
    if not _names_sources(tokens):
        return nothing
    if words[0] in ("select", "grant", "revoke", "comment"):
        return nothing
    if words[0] == "create":
        return None if "rule" in words[1:4] else nothing
    if words[0] == "delete" and words[1] == "from":
        return None if _table_at(tokens, 2)[0] else nothing
    if words[0] == "drop":
        return nothing if words[1] in ("trigger", "policy", "index") else None
    if words[0] == "insert" and words[1] == "into":
        ours, i = _table_at(tokens, 2)
        return _read_insert(tokens, i) if ours else nothing
    if words[0] == "update":
        ours, i = _table_at(tokens, 1)
        if not ours:
            return nothing
        if ("word", "set") not in tokens[i:]:
            return None
        cols = _set_columns(tokens[tokens.index(("word", "set"), i) + 1:])
        return None if cols is None else ([], cols)
    if words[0] == "alter":
        if words[1] in ("publication", "policy", "function", "default"):
            return nothing
        if words[1] != "table":
            return None
        ours, i = _table_at(tokens, 2)
        return nothing if not ours or all(map(_alter_is_harmless, _split(tokens[i:], ","))) else None
    return None


def parse_db_sources(migrations: Path, clashes: set[str] | None = None,
                     problems: list[tuple[str, str]] | None = None) -> dict[str, dict[str, str]]:
    """The rows the migrations seed into `sources`, by key. The first insert of a key wins (a later one does
    nothing in the database); a later one with other values is added to `clashes`. Every statement on the table
    that changes what a source is, or that the check cannot read, is added to `problems` as (id, message)."""
    seeds: dict[str, dict[str, str]] = {}
    for path in sorted(migrations.glob("*.sql")):
        for n, tokens in enumerate(_split(_sql_tokens(path.read_text(encoding="utf-8")), ";"), 1):
            read = ([], []) if _statement_hash(tokens) in READ_BY_HAND else _read_statement(tokens)
            if read is None:
                if problems is not None:
                    start = " ".join(t[1] for t in tokens[:8] if t[0] in ("word", "punct"))
                    problems.append((f"db-unreadable:{path.name}:{n}",
                                     f"{path.name} statement {n} ({start} ...) is on `sources` in a form this check "
                                     "cannot read: write a plain `insert ... values` of literals, or teach "
                                     "_read_statement in ops/tools/opscheck.py the form"))
                continue
            rows, updated = read
            for row in rows:
                first = seeds.setdefault(row["key"], row)
                if clashes is not None and any(first.get(c) != row.get(c)
                                               for c in ("type", "licence_class", "risk_tier", "paused")):
                    clashes.add(row["key"])
            for col in updated:
                if col in WATCHED_COLUMNS and problems is not None:
                    problems.append((f"db-update:{path.name}:{col}",
                                     f"{path.name} changes `{col}` on sources after the seed, which this check does "
                                     "not apply: teach parse_db_sources the change"))
    for key in PAUSED_AFTER_SEED:
        if key in seeds:
            seeds[key]["paused"] = "true"
    return seeds


def writer_tables(repo: Path) -> tuple[dict[str, tuple[str, str]], dict[str, int], tuple[str, str], tuple[str, str]]:
    """What the writer does, read from its own file (never imported, never changed): SOURCE_KIND, RISK, the
    (type, licence) of an adapter SOURCE_KIND does not list, and the (type, licence) of a partner feed.
    A known gap is pinned to what these produce, so any other way of changing them fails here: a second write
    to a table, or a `source_kind` or risk line of another shape."""
    import ast

    def fail(what: str):
        raise ValueError(f"{WRITER_PATH} {what}: update writer_tables in opscheck.py")

    tree = ast.parse((repo / WRITER_PATH).read_text(encoding="utf-8"))
    found: dict[str, Any] = {}
    allowed: set[int] = set()  # the table names that are the one definition or a `.get(...)` read
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) \
                and node.targets[0].id in ("SOURCE_KIND", "RISK") and node.targets[0].id not in found:
            found[node.targets[0].id] = ast.literal_eval(node.value)
            allowed.add(id(node.targets[0]))
    missing = {"SOURCE_KIND", "RISK"} - set(found)
    if missing:
        fail(f"no longer defines {', '.join(sorted(missing))}")
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "get":
            allowed.add(id(node.func.value))
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id in ("SOURCE_KIND", "RISK") and id(node) not in allowed:
            fail(f"line {node.lineno} uses {node.id} other than by its one definition or .get()")

    funcs = {n.name: n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)}
    if "source_kind" not in funcs or "_ensure_source" not in funcs:
        fail("no longer has source_kind and _ensure_source")
    body = funcs["source_kind"].body
    if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
        body = body[1:]  # the docstring
    try:
        branch, assign, last = body
        assert ast.unparse(branch.test) == "s.source_type == SourceType.PARTNER_FEED" and not branch.orelse
        (partner_return,) = branch.body
        partner = tuple(ast.literal_eval(e) for e in partner_return.value.elts[:2])
        call = assign.value
        assert ast.unparse(assign.targets[0]) == "(stype, licence)" and len(call.args) == 2
        assert ast.unparse(call.func) == "SOURCE_KIND.get" and ast.unparse(call.args[0]) == "s.adapter"
        default = tuple(ast.literal_eval(call.args[1]))
        assert ast.unparse(last).startswith("return (stype, licence, ")
    except (AssertionError, AttributeError, ValueError, TypeError):
        fail("source_kind has a new shape")

    wrote = {"risk": [], "stype": [], "licence": []}
    for node in ast.walk(funcs["_ensure_source"]):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store) and node.id in wrote:
            wrote[node.id].append(node.lineno)
    lines = [ast.unparse(n) for n in funcs["_ensure_source"].body if isinstance(n, ast.Assign)]
    risk_line = re.compile(r"risk = RISK\.get\(s\.risk_tier\.split\(' '\)\[0\]\.lower\(\), \d+\)")
    lines = [x.replace("(stype, licence, name)", "stype, licence, name") for x in lines]
    if "stype, licence, name = source_kind(s)" not in lines \
            or not any(risk_line.fullmatch(x) for x in lines) or any(len(v) != 1 for v in wrote.values()):
        fail("_ensure_source no longer takes type, licence and risk tier straight from source_kind and RISK")
    return found["SOURCE_KIND"], found["RISK"], default, partner


def _duplicate_config_sources(cities: Path) -> list[str]:
    """Ids that two [[sources]] blocks define differently: only one of them would be checked."""
    seen: dict[str, set[tuple]] = {}
    for p in sorted(cities.glob("*.toml")):
        for s in tomllib.loads(p.read_text(encoding="utf-8")).get("sources", []):
            seen.setdefault(s["id"], set()).add((s.get("adapter"), s.get("source_type"), str(s.get("risk_tier")),
                                                 s.get("enabled", True)))
    return sorted(sid for sid, v in seen.items() if len(v) > 1)


def _load_config_sources(cities: Path) -> dict[str, dict]:
    """Every [[sources]] block of every city file, by id."""
    out: dict[str, dict] = {}
    for p in sorted(cities.glob("*.toml")):
        for s in tomllib.loads(p.read_text(encoding="utf-8")).get("sources", []):
            out[s["id"]] = s
    return out


def _host(url: str) -> str:
    return (urlsplit(url.strip()).hostname or "").removeprefix("www.")


def _config_reads(disc: Path, sources: dict[str, dict]) -> tuple[dict[str, str], set[str]]:
    """What the enabled config sources read: (feed address -> source id for iCal and RSS, hosts of the JSON-LD seeds)."""
    feeds: dict[str, str] = {}
    hosts: set[str] = set()
    for sid, s in sources.items():
        if not s.get("enabled", True):
            continue
        if s.get("adapter") in FEED_ADAPTERS:
            for u in list(s.get("urls") or []) + ([s["url"]] if s.get("url") else []):
                feeds.setdefault(_bare_url(u), sid)
        if s.get("adapter") == "jsonld":
            seeds = list(s.get("seeds") or [])
            if s.get("seeds_file") and (disc / s["seeds_file"]).exists():
                seeds += [x.strip() for x in (disc / s["seeds_file"]).read_text(encoding="utf-8").splitlines()
                          if x.strip() and not x.strip().startswith("#")]
            hosts |= {_host(u) for u in seeds if _host(u)}
    return feeds, hosts


def source_health_problems(repo: Path, ops: Path, config_map: dict[str, str] | None = None,
                           db_map: dict[str, str] | None = None,
                           list_only: dict[str, str] | None = None) -> list[tuple[str, str]]:
    """Every disagreement as (problem id, plain message). The id is what KNOWN_GAPS names."""
    return [(f[0], f[1]) for f in _source_health_findings(repo, ops, config_map, db_map, list_only)]


def _source_health_findings(repo: Path, ops: Path, config_map: dict[str, str] | None = None,
                            db_map: dict[str, str] | None = None,
                            list_only: dict[str, str] | None = None) -> list[tuple[str, str, tuple[str, str] | None]]:
    """As source_health_problems, plus the two values a problem is about (ours, theirs), or None for a problem that
    is never named a gap. A known gap is pinned to those values (KNOWN_GAP_VALUES), so a change behind it fails."""
    config_map = CONFIG_TO_LIST if config_map is None else config_map
    db_map = DB_TO_LIST if db_map is None else db_map
    list_only = LIST_ONLY if list_only is None else list_only
    disc = repo / "services/discovery"
    out: list[tuple[str, str, tuple[str, str] | None]] = []
    list_rows = read_csv(ops / "sources/sources.csv")[1]
    listed = {r["key"]: r for r in list_rows}
    config = _load_config_sources(disc / "config/cities")
    clashes: set[str] = set()
    unread: list[tuple[str, str]] = []
    seeds = parse_db_sources(repo / "supabase/migrations", clashes, unread)
    kind, risk_scale, default_kind, partner_kind = writer_tables(repo)

    def risk_word(s: dict) -> str:
        return str(s.get("risk_tier", "")).split(" ")[0].lower()

    def writer_row(s: dict) -> tuple[str, str, int | str]:
        """(type, licence class, risk tier) the writer makes for a config source; the tier is '?' for an unknown word."""
        pair = partner_kind if s.get("source_type") == "partner_feed" else kind.get(s.get("adapter"), default_kind)
        return pair[0], pair[1], risk_scale.get(risk_word(s), "?")

    def shown(row: tuple) -> str:
        return "/".join(str(v) for v in row)

    def seed_row(row: dict) -> tuple:
        return tuple(row.get(c, "-") for c in ("type", "licence_class", "risk_tier", "paused"))

    for key in sorted(k for k in listed if sum(r["key"] == k for r in list_rows) > 1):
        out.append((f"list-duplicate:{key}", f"sources.csv has more than one row for {key!r}: keep one", None))
    for sid in _duplicate_config_sources(disc / "config/cities"):
        out.append((f"config-duplicate:{sid}", f"config source {sid!r} is defined more than once, differently: "
                                               "make the blocks agree or give one its own id", None))
    for key in sorted(clashes):
        out.append((f"db-duplicate:{key}", f"database source {key!r} is inserted twice with different values: the "
                                           "database keeps the first, so make the later one match", None))
    out += [(gid, msg, None) for gid, msg in unread]

    # 1. Each side is named in the crosswalk, and the crosswalk names only what exists.
    for sid in config:
        if sid not in config_map:
            out.append((f"config-no-list-row:{sid}",
                        f"config source {sid!r} has no row in the source list: add its row to ops/sources/sources.csv "
                        "and its line to CONFIG_TO_LIST in ops/tools/opscheck.py",
                        (shown(writer_row(config[sid])) + (" on" if config[sid].get("enabled", True) else " off"),
                         "no list row")))
    for sid in config_map:
        if sid not in config:
            out.append((f"config-stale-map:{sid}", f"the crosswalk names config source {sid!r}, which is no longer "
                                                   "in any city file: remove its line from CONFIG_TO_LIST"))
    for key in seeds:
        if key not in db_map:
            out.append((f"db-no-list-row:{key}",
                        f"database source {key!r} (seeded by a migration) has no row in the source list: add its row "
                        "to ops/sources/sources.csv and its line to DB_TO_LIST in ops/tools/opscheck.py",
                        (shown(seed_row(seeds[key])), "no list row")))
    for key in db_map:
        if key not in seeds:
            out.append((f"db-stale-map:{key}", f"the crosswalk names database source {key!r}, which is no longer "
                                               "seeded by any migration: remove its line from DB_TO_LIST"))
    for src, target in [*config_map.items(), *db_map.items()]:
        if target not in listed:
            out.append((f"map-target-missing:{src}", f"the crosswalk maps {src!r} to {target!r}, which is not in "
                                                     "sources.csv"))

    # 2. The list's switch against the config's `enabled`.
    by_list: dict[str, list[str]] = {}
    for sid, target in config_map.items():
        if sid in config and target in listed:
            by_list.setdefault(target, []).append(sid)
    for target, ids in sorted(by_list.items()):
        switch = listed[target]["switch"]
        on = [i for i in ids if config[i].get("enabled", True)]
        if switch == "on" and not on:
            out.append((f"switch:{target}", f"sources.csv says {target!r} is on, but every config source for it is "
                                            f"off ({', '.join(sorted(ids))}): the night reads nothing from it",
                        ("off: " + ", ".join(sorted(ids)), switch)))
        if switch != "on" and on:
            out.append((f"switch:{target}", f"sources.csv says {target!r} is {switch}, but the config has "
                                            f"{', '.join(sorted(on))} switched on: the night would read it",
                        ("on: " + ", ".join(sorted(on)), switch)))

    # 2b. A list row that is on must be read by something: a config source, a seed, or a LIST_ONLY row with its reason.
    mapped = set(config_map.values()) | set(db_map.values())
    for key, row in sorted(listed.items()):
        if row["switch"] == "on" and key not in mapped and key not in list_only:
            out.append((f"list-only:{key}",
                        f"sources.csv says {key!r} is on, but no config source, no database seed and no LIST_ONLY "
                        "line stands for it: nothing reads it. Map it, or add it to LIST_ONLY in ops/tools/opscheck.py "
                        "with the reason"))
    for key in sorted(list_only):
        if key not in listed:
            out.append((f"list-only-stale:{key}", f"LIST_ONLY names {key!r}, which is not in sources.csv: remove it"))
        elif key in mapped:
            out.append((f"list-only-stale:{key}", f"LIST_ONLY names {key!r}, but a config source or seed now stands "
                                                  "for it: remove it from LIST_ONLY"))
        elif listed[key]["switch"] != "on":
            out.append((f"list-only-stale:{key}", f"LIST_ONLY names {key!r}, which is not switched on: remove it"))

    # 3. The row the writer will make for each config source against its list row. The writer has its own scales
    #    (adapter -> type and licence, risk word -> tier 1 to 3), so what reaches the database is compared, not the
    #    config's words. Type and licence must match; the tier may be stricter than the list, never softer.
    for sid, s in sorted(config.items()):
        target = config_map.get(sid)
        if target not in listed:
            continue
        word = risk_word(s)
        if word not in risk_scale:
            out.append((f"config-risk:{sid}", f"config source {sid!r} has risk_tier {s.get('risk_tier')!r}; "
                                              f"use one of {sorted(risk_scale)}", None))
            continue
        row = writer_row(s)
        row_ref = listed[target]
        for col, ours_row, theirs in (("db_type", row[0], row_ref["db_type"]),
                                      ("licence_class", row[1], row_ref["licence_class"])):
            if ours_row != theirs:
                out.append((f"writer-differs:{sid}:{col}",
                            f"the writer will make config source {sid!r} with {col} {ours_row!r}, but the list row "
                            f"{target!r} has {theirs!r}", (str(ours_row), str(theirs))))
        if row[2] < int(row_ref["risk_tier"]):
            out.append((f"writer-differs:{sid}:risk_tier",
                        f"the writer will make config source {sid!r} (risk {word}) with risk_tier {row[2]}, softer "
                        f"than risk_tier {row_ref['risk_tier']} on the list row {target!r}",
                        (str(row[2]), str(row_ref["risk_tier"]))))

    # 4. The database's seeds against the list row they stand for.
    for key, row in sorted(seeds.items()):
        target = db_map.get(key)
        if target not in listed:
            continue
        for col, theirs in (("db_type", row.get("type", "")), ("licence_class", row.get("licence_class", "")),
                            ("risk_tier", row.get("risk_tier", ""))):
            ours = listed[target][col]
            if theirs != ours:
                out.append((f"db-differs:{key}:{col}",
                            f"database source {key!r} has {col} {theirs!r}, the list row {target!r} has {ours!r}",
                            (str(theirs), str(ours))))
        # A source the list has not switched on starts paused: an insert that says nothing means running.
        switch, paused = listed[target]["switch"], row.get("paused", "false")
        if switch != "on" and paused != "true":
            out.append((f"db-differs:{key}:paused",
                        f"database source {key!r} is seeded unpaused, but the list row {target!r} is {switch}",
                        (f"paused {paused}", switch)))

    # 5. One source, one spelling: the writer makes a database row for each config id, so a seed that spells the
    #    same source differently (vendor.acme and vendor:acme) leaves two rows.
    for sid, target in config_map.items():
        for key, t2 in db_map.items():
            if t2 == target and key != sid and re.sub(r"[.:_-]", "", key) == re.sub(r"[.:_-]", "", sid):
                out.append((f"spelling:{key}:{sid}", f"database source {key!r} and config source {sid!r} are the same "
                                                     "source spelled two ways: the writer will make a second row",
                            (shown(seed_row(seeds[key])) if key in seeds else "no seed",
                             shown(writer_row(config[sid])) if sid in config else "no config source")))

    # 6. Feed seeds (event-feeds.csv) against what the enabled config sources read.
    feeds_path = ops / "sources/event-feeds.csv"
    rows = read_csv(feeds_path)[1] if feeds_path.exists() else []
    reads, hosts = _config_reads(disc, config)
    by_feed = {_bare_url(r["feed_url"]): r for r in rows if r.get("feed_url")}
    for addr, sid in sorted(reads.items()):
        r = by_feed.get(addr)
        if r is None:
            out.append((f"feed:{addr}", f"config source {sid!r} reads {addr}, which has no row in event-feeds.csv"))
        elif r["robots_status"] != "allowed":
            out.append((f"feed:{addr}", f"config source {sid!r} reads {addr}, but its robots.txt result is "
                                        f"{r['robots_status']!r}: it must not be read"))
        elif r["switch"] != "on":
            out.append((f"feed:{addr}", f"config source {sid!r} reads {addr}, but its switch is 'off' in "
                                        "event-feeds.csv"))
    for r in rows:
        if r["switch"] != "on":
            continue
        if r["feed_type"] in FEED_ADAPTERS and _bare_url(r["feed_url"]) not in reads:
            out.append((f"feed:{_bare_url(r['feed_url'])}", f"{r['feed_url']} is switched on in event-feeds.csv, but "
                                                            "no enabled config source reads it"))
        if r["feed_type"] == "schema_org" and _host(r["site_url"]) not in hosts:
            out.append((f"feed:{_bare_url(r['site_url'])}", f"{r['site_url']} is switched on in event-feeds.csv "
                                                            "(schema.org markup), but no enabled config source reads it"))
    return out


def source_health(repo: Path, ops: Path, config_map: dict[str, str] | None = None,
                  db_map: dict[str, str] | None = None,
                  known: dict[str, str] | None = None,
                  list_only: dict[str, str] | None = None,
                  pins: dict[str, tuple[str, str]] | None = None) -> tuple[list[str], list[str]]:
    """(errors, notes). A problem named in `known` is a note with its reason; a name that matches no problem is an error.
    Every gap is pinned to the values it is about (`pins`, default KNOWN_GAP_VALUES for the real list): if either
    value has changed, or a gap has no pin, it is an error. With a made-up `known`, only the pins given apply."""
    strict = known is None
    known = KNOWN_GAPS if known is None else known
    if pins is None:
        pins = KNOWN_GAP_VALUES if strict else {}
    errors: list[str] = []
    notes: list[str] = []
    seen: set[str] = set()
    for gid, msg, *rest in _source_health_findings(repo, ops, config_map, db_map, list_only):
        vals = rest[0] if rest else None
        seen.add(gid)
        if gid in known:
            if gid in pins and vals != pins[gid]:
                errors.append(f"{gid}: the gap is pinned to (ours, theirs) = {pins[gid]}, but it now reads {vals}: {msg}. "
                              "A changed value is a new mismatch: fix it, or re-pin it in KNOWN_GAP_VALUES in "
                              "ops/tools/opscheck.py with the reason")
            elif strict and gid not in pins:
                errors.append(f"{gid}: this gap has no pin (it reads {vals}): add it to KNOWN_GAP_VALUES in "
                              "ops/tools/opscheck.py")
            else:
                notes.append(f"known gap {gid}: {msg} ({known[gid]})")
        else:
            errors.append(f"{gid}: {msg}")
    for gid in sorted(set(known) - seen):
        errors.append(f"{gid}: KNOWN_GAPS names this, but it no longer happens: remove it from KNOWN_GAPS in "
                      "ops/tools/opscheck.py")
    return errors, notes


def cmd_source_health(ops: Path, repo: Path) -> int:
    errors, notes = source_health(repo, ops)
    for n in notes:
        print(n)
    for e in errors:
        print(e)
    listed = len(read_csv(ops / "sources/sources.csv")[1])
    config = len(_load_config_sources(repo / "services/discovery/config/cities"))
    seeds = len(parse_db_sources(repo / "supabase/migrations"))
    print(f"{'OK' if not errors else 'FIX'}: {listed} list rows, {config} config sources, {seeds} database sources "
          f"checked, {len(errors)} problem(s), {len(notes)} known gap(s)")
    return 1 if errors else 0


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
    h = sub.add_parser("source-health", help="the source list, the database's sources and the city config must agree")
    h.add_argument("--root", type=Path, default=OPS, help="the ops folder")
    h.add_argument("--repo", type=Path, default=OPS.parent, help="the repository root (config and migrations)")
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
    if a.cmd == "source-health":
        return cmd_source_health(a.root, a.repo)
    return 2


if __name__ == "__main__":
    sys.exit(main())
