"""Turn RawItems into clean Event and Place records (docs/product/16 and 08 shapes).

Facts only. Free text from the source is used here to spot price, age limit
and status, then dropped; the short description is written by us.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from . import privacy, taxonomy
from .config import CityConfig, SourceConfig
from .models import (
    ChangeType,
    Event,
    EventStatus,
    Item,
    ItemKind,
    Place,
    PlaceStatus,
    RawItem,
    SourceLink,
    SourceType,
    stable_id,
)

TITLE_MAX = 90
_PRICE = re.compile(r"(?:KES|KSH|KSHS|Ksh|Kshs|KShs|Sh|Shs)\.?\s?(\d[\d,]*)(?:\s?/-)?|(\d[\d,]*)\s?(?:/-|bob|KES|ksh)", re.I)
_USD = re.compile(r"(?:US\$|\$|USD)\s?(\d[\d,]*)")
_FREE = re.compile(r"\bfree (?:entry|admission|event|of charge)\b|\bentry is free\b|\bno cover\b|^free\b|\bfree$", re.I)
_FREE_BEFORE = re.compile(r"free before \d", re.I)
_OUTDOOR = re.compile(r"rooftop|garden|outdoor|open[- ]air|poolside|park\b|beach", re.I)
_STATUS_WORDS = [
    (re.compile(r"\bsold[- ]out\b", re.I), EventStatus.SOLD_OUT),
    (re.compile(r"\bcancel+ed\b", re.I), EventStatus.CANCELLED),
    (re.compile(r"\bpostponed\b", re.I), EventStatus.POSTPONED),
    (re.compile(r"\b(?:moved to|new venue|rescheduled|new date)\b", re.I), EventStatus.MOVED),
]
TRUSTED_ORGANISER_SOURCES = {
    SourceType.CLAIMED_VENUE,
    SourceType.PARTNER_FEED,
    SourceType.VENUE_SUBMISSION,
    SourceType.PROMOTER_SUBMISSION,
}
BUSINESS_PHONE_SOURCES = {
    SourceType.VENDOR,
    SourceType.CLAIMED_VENUE,
    SourceType.VENUE_SUBMISSION,
    SourceType.STRUCTURED_MARKUP,  # LocalBusiness markup on the venue's own page
    SourceType.PARTNER_FEED,
}


def short_title(title: str) -> str:
    t = " ".join((title or "").split())
    if len(t) <= TITLE_MAX:
        return t
    cut = t[:TITLE_MAX].rsplit(" ", 1)[0]
    return cut.rstrip(" ,;:-") + "…"


def parse_price(text: str, default_currency: str) -> tuple[float | None, float | None, str | None]:
    amounts: list[float] = []
    currency = None
    for m in _PRICE.finditer(text or ""):
        num = m.group(1) or m.group(2)
        try:
            amounts.append(float(num.replace(",", "")))
            currency = default_currency
        except ValueError:
            continue
    if not amounts:
        for m in _USD.finditer(text or ""):
            amounts.append(float(m.group(1).replace(",", "")))
            currency = "USD"
    if not amounts:
        return None, None, None
    return min(amounts), max(amounts), currency


def age_limit(fields: dict[str, Any], flags: set[str], text: str) -> str | None:
    explicit = str(fields.get("age_limit") or "").strip().lower()
    rng = str(fields.get("age_range") or "").strip()
    if explicit in ("18+", "21+"):
        return explicit
    if explicit in ("all ages", "all_ages"):
        return "all_ages"
    if explicit == "family":
        return "family"
    if re.fullmatch(r"(\d{2})-", rng):
        n = int(rng[:-1])
        return "21+" if n >= 21 else "18+" if n >= 18 else None
    if re.search(r"\b21\+", text):
        return "21+"
    if "adult" in flags:
        return "18+"
    if "aimed_at_children" in flags or re.search(r"\bfamily\b", text, re.I):
        return "family"
    if re.search(r"\ball ages\b", text, re.I):
        return "all_ages"
    return None


def area_for(city: CityConfig, *texts: str | None) -> str | None:
    joined = " ".join(t for t in texts if t).lower()
    for a in city.areas:
        if re.search(rf"\b{re.escape(a.lower())}\b", joined):
            return a
    return None


def _category_for_event(fields: dict[str, Any], title: str, text: str) -> tuple[str, list[str], bool]:
    """(category, sub-categories, guessed)."""
    explicit = fields.get("category")
    if taxonomy.is_valid(explicit):
        return explicit, [], False
    cat, hits = taxonomy.from_text(title)
    if hits:
        return cat, hits, False
    schema = taxonomy.from_schema_types(fields.get("schema_types") or [])
    if schema:
        return schema, [], False
    for c in fields.get("source_categories") or []:
        cat, hits = taxonomy.from_text(c)
        if hits:
            return cat, hits, False
    cat, hits = taxonomy.from_text(f"{title} {text[:300]}")
    return cat, hits, not hits


def _link(raw: RawItem) -> SourceLink:
    return SourceLink(
        source=raw.source,
        source_type=raw.source_type,
        url=raw.url,
        licence=raw.licence,
        fetched_at=raw.fetched_at,
        external_id=raw.external_id,
    )


def _float(v: Any) -> float | None:
    try:
        return float(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _dt(v: Any, city: CityConfig) -> datetime | None:
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=city.tz)
    return None


def normalise_event(raw: RawItem, city: CityConfig) -> Event:
    f = raw.fields
    flags = set(raw.flags)
    text = str(f.get("_text") or "")
    title = short_title(privacy.scrub(str(f.get("title") or "")) or "")
    # The title as published, when the adapter cut a host's name (and all after it) out of the one we keep. Only
    # the checks below read it: it is never stored.
    said_title = f"{title}\n{f.get('_title') or ''}".strip()
    start = _dt(f.get("start"), city)
    end = _dt(f.get("end"), city)
    if start:
        start = start.astimezone(city.tz)
    if end:
        end = end.astimezone(city.tz)
    if f.get("all_day"):
        flags.add("time_unknown")
    if end and start and end < start:
        flags.add("end_before_start")
        end = None
    venue = privacy.scrub(f.get("venue_name"))
    address = privacy.scrub(f.get("address"))
    lat, lng = _float(f.get("lat")), _float(f.get("lng"))
    if not city.in_bbox(lat, lng):
        flags.add("outside_city")
    # Price: structured first, then the text on the poster or page.
    pmin, pmax = _float(f.get("price_min")), _float(f.get("price_max"))
    currency = f.get("currency")
    price_text = " ".join(str(x) for x in (f.get("price_text"), text) if x)
    if pmin is None and pmax is None:
        pmin, pmax, cur = parse_price(price_text, city.currency)
        currency = currency or cur
    currency = (currency or city.currency).upper()
    if pmin is not None and pmax is None:
        pmax = pmin
    is_free = f.get("is_free")
    if _FREE.search(price_text) or any(_FREE.search(t) for t in said_title.split("\n")):
        is_free = True
    if pmin == 0 and pmax == 0:
        is_free = True
    if is_free is None and pmin is not None:
        is_free = pmin == 0
    category, subs, guessed = _category_for_event(f, title, text)
    if guessed:
        flags.add("category_guessed")
    tags = set()
    if is_free:
        tags.add("free")
    if _FREE_BEFORE.search(price_text):
        tags.add("free_before")
    if _OUTDOOR.search(f"{title} {venue or ''}"):
        tags.add("outdoor")
    # Status
    status = EventStatus.SCHEDULED
    ical = str(f.get("ical_status") or "").upper()
    schema = f.get("schema_status")
    if ical == "CANCELLED" or schema == "cancelled":
        status = EventStatus.CANCELLED
    elif schema == "postponed":
        status = EventStatus.POSTPONED
    elif schema == "moved":
        status = EventStatus.MOVED
    elif f.get("sold_out"):
        status = EventStatus.SOLD_OUT
    else:
        for rx, st in _STATUS_WORDS:
            if rx.search(said_title):
                status = st
                break
    # Organiser: a business name only (docs/product/16).
    organiser = privacy.scrub(f.get("organiser"))
    if any(s.id == raw.source and s.adapter == "luma" for s in city.sources):
        if organiser:
            flags.add("organiser_withheld")
        organiser = None  # a Luma host is often a person: never kept (the adapter drops it too)
    if organiser and not (
        raw.source_type in TRUSTED_ORGANISER_SOURCES or f.get("organiser_is_org") or privacy.looks_like_organisation(organiser)
    ):
        organiser = None
        flags.add("organiser_withheld")
    if not organiser:
        flags.add("no_organiser")
    performers = [p for p in (privacy.scrub(x) for x in f.get("performers") or []) if p][:10]
    area = privacy.scrub(f.get("area")) or area_for(city, address, venue)
    # Official ticket links only (T51): never a phone, WhatsApp, shortener, social profile or a link with a number.
    ticket = privacy.ticket_link(f.get("ticket_url"))
    if f.get("ticket_url") and not ticket:
        flags.add("contact_link_removed")
    # Asking to pay a person, in any field the source gave (posters, forms, feeds): the curator checks it,
    # and with no official ticket page it is stored and shown with no payment route. The number itself is
    # scrubbed from every text field above and is never kept.
    said = "\n".join(str(v) for k, v in f.items() if isinstance(v, str) and k != "ticket_url")
    if "personal_mpesa" in flags or privacy.asks_personal_mpesa(said):
        flags.add("personal_mpesa")
        if not ticket:
            flags.add("no_payment_route")
    ext = raw.external_id or f"{f.get('ticket_url')}|{title}|{start}"
    ev = Event(
        id=stable_id("evt", raw.source, ext),
        title=title,
        start=start,
        end=end,
        timezone=city.timezone,
        category=category,
        subcategories=subs[:5],
        tags=sorted(tags),
        venue_name=venue,
        address=address,
        area=area,
        lat=lat,
        lng=lng,
        price_min=pmin,
        price_max=pmax,
        currency=currency,
        is_free=is_free,
        ticket_url=ticket,
        organiser=organiser,
        performers=performers,
        age_limit=age_limit(f, flags, f"{said_title} {text}"),
        status=status,
        online=bool(f.get("online")),
        series_id=f.get("series_id"),
        sources=[_link(raw)],
        evidence={k: v for k, v in raw.evidence.items() if f.get(k) not in (None, "", [])},
        flags=flags,
        first_seen=raw.fetched_at,
        last_checked=raw.fetched_at,
    )
    if f.get("location_hidden"):
        ev.flags.add("location_hidden")
    claim_text = f"{said_title} {text}".lower()
    if any(w in claim_text for w in city.rules.partnership_words):
        ev.flags.add("claims_partnership")
    if f.get("poster_url"):
        ev.evidence["poster_url"] = f["poster_url"]
    ev.short_description = describe_event(ev)
    return ev


def describe_event(ev: Event) -> str:
    label = ev.category.capitalize()
    where = f" at {ev.venue_name}" if ev.venue_name else ""
    area = f", {ev.area}" if ev.area and ev.area not in (ev.venue_name or "") else ""
    price = " Free entry." if ev.is_free else (f" From {ev.currency} {ev.price_min:,.0f}." if ev.price_min else "")
    return f"{label}{where}{area}.{price}".strip()


def normalise_place(raw: RawItem, city: CityConfig) -> Place:
    f = raw.fields
    flags = set(raw.flags)
    name = short_title(privacy.scrub(str(f.get("name") or "")) or "")
    category = f.get("category") if taxonomy.is_valid(f.get("category")) else None
    category = (
        category
        or taxonomy.from_schema_types(f.get("schema_types") or [])
        or taxonomy.from_google_categories(f.get("google_categories") or [])
        or taxonomy.from_google_categories([name])
    )
    if not category:
        category, hits = taxonomy.from_text(name, default="food")
        if not hits:
            flags.add("category_guessed")
    lat, lng = _float(f.get("lat")), _float(f.get("lng"))
    if not city.in_bbox(lat, lng):
        flags.add("outside_city")
    phone = privacy.normalise_business_phone(f.get("phone")) if raw.source_type in BUSINESS_PHONE_SOURCES else None
    address = privacy.scrub(f.get("address"))
    change = None
    if f.get("change_type"):
        try:
            change = ChangeType(f["change_type"])
        except ValueError:
            flags.add("unknown_change_type")
    status = {
        "closed": PlaceStatus.CLOSED,
        "temporarily_closed": PlaceStatus.TEMPORARILY_CLOSED,
    }.get(f.get("vendor_status") or "", PlaceStatus.OPEN)
    if change == ChangeType.OPENING_SOON:
        status = PlaceStatus.OPENING_SOON
    elif change == ChangeType.PERMANENT_CLOSURE:
        status = PlaceStatus.CLOSED
    elif change == ChangeType.TEMPORARY_CLOSURE:
        status = PlaceStatus.TEMPORARILY_CLOSED
    if status in (PlaceStatus.CLOSED, PlaceStatus.TEMPORARILY_CLOSED):
        flags.add("closure_reported")
    ext = raw.external_id or f"{name}|{lat}|{lng}"
    place = Place(
        id=stable_id("plc" if raw.kind == ItemKind.PLACE else "chg", raw.source, ext),
        name=name,
        category=category,
        lat=lat,
        lng=lng,
        address=address,
        area=f.get("area") or area_for(city, address, name),
        phone=phone,
        website=privacy.safe_link(f.get("website")),
        instagram=f.get("instagram"),
        hours=list(f.get("hours") or []),
        price_level=f.get("price_level"),
        status=status,
        google_place_id=f.get("google_place_id"),
        rating=_float(f.get("rating")),
        review_count=int(f["review_count"]) if f.get("review_count") is not None else None,
        rating_distribution=dict(f.get("rating_distribution") or {}),
        review_excerpts=list(f.get("review_excerpts") or []) if raw.source_type == SourceType.VENDOR and city.vendor_review_text else [],
        change_type=change,
        change_date=_dt(f.get("change_date"), city),
        sources=[_link(raw)],
        evidence={k: v for k, v in raw.evidence.items() if f.get(k) not in (None, "", [])},
        flags=flags,
        first_seen=raw.fetched_at,
        last_checked=raw.fetched_at,
        kind=raw.kind if raw.kind == ItemKind.VENUE_CHANGE else ItemKind.PLACE,
    )
    if f.get("review_dates"):
        place.evidence["review_dates"] = " to ".join(f["review_dates"])
    return place


def normalise(raw: RawItem, city: CityConfig, source: SourceConfig | None = None) -> Item:
    if raw.kind == ItemKind.EVENT:
        return normalise_event(raw, city)
    return normalise_place(raw, city)
