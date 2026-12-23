"""The only shape a Google Maps place page may take once it is read, and its provenance.

A reader returns a plain dict. `shape()` keeps the listed venue facts and drops everything else:
there is no field for review text, reviewer names, photos, posts or questions and answers, so none
of that can reach the database whatever a page carried. Every text value is scanned for phone
numbers and email addresses (discovery's privacy rules); a name that carries one refuses the whole
record, any other field that carries one is dropped. A business phone is kept only in its normalised
form, a website only if it is a safe link (the same rules as discovery and the vendor import).
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from urllib.parse import quote_plus, urlsplit

from ._reuse import categories, hours, pii, price, privacy

SOURCE = "google_maps_web"
LICENCE_CLASS = "public_page"
CREDIT = "Google Maps"
EXTRACT_VERSION = "gmaps-shape-1"
STATUSES = ("open", "closed_temporarily", "closed_permanently")
# A Google place ID ("ChIJ..."), or, when a page shows none, its feature ID ("0x1a2b:0x3c4d").
PLACE_ID = re.compile(r"^(?:[A-Za-z0-9_-]{10,300}|0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16})$")
HOST = "www.google.com"
PLACE_PATH = "/maps/place/"
SEARCH_PATH = "/maps/search/"


def place_url(google_place_id: str) -> str:
    """The public place page for an ID, used when we have no page link of our own."""
    return f"https://{HOST}{PLACE_PATH}?q=place_id:{google_place_id}"


def search_url(name: str, area: str | None, city: str | None, lat: float, lng: float) -> str:
    """One search by our place's name and area, centred on where we have it. Always under
    /maps/search/, which robots.txt allows. "?" and "#" in a name cannot change the path."""
    words = " ".join(x for x in (name, area, city) if x)
    return f"https://{HOST}{SEARCH_PATH}{quote_plus(words)}/@{lat:.6f},{lng:.6f},17z?hl=en"


def page_url(url: object) -> str | None:
    """A place page link we will open or store: https, on www.google.com, under /maps/place/, with
    the query and fragment removed. Anything else is None."""
    if not isinstance(url, str):
        return None
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https" or parts.hostname != HOST or parts.username or port not in (None, 443):
        return None
    if not parts.path.startswith(PLACE_PATH) or len(parts.path) == len(PLACE_PATH) or "/../" in parts.path:
        return None
    return f"https://{HOST}{parts.path}"


@dataclass(frozen=True)
class Provenance:
    source: str
    external_id: str
    url: str
    licence_class: str
    credit: str
    fetched_at: str  # ISO 8601, UTC
    extract_version: str


@dataclass
class GmapsPlace:
    google_place_id: str
    name: str
    lat: float
    lng: float
    provenance: Provenance
    address: str | None = None
    category: str | None = None  # one of our top-level categories
    subcategory: str | None = None  # Google's own label, kept so a remap loses nothing
    hours: dict[str, list[str]] | None = None  # {"0": ["12:00-23:00"]}, 0 = Monday
    price_band: int | None = None
    rating: float | None = None
    rating_count: int | None = None
    status: str | None = None
    phone: str | None = None
    website: str | None = None
    dropped: list[str] = field(default_factory=list)  # field names dropped by the privacy scan

    def facts(self) -> dict:
        """Venue facts and counts only, as kept in place_sources.raw_facts."""
        d = asdict(self)
        d.pop("provenance")
        d.pop("dropped")
        d.pop("phone")  # load_rows adds the normalised business phone to raw_facts itself
        return d


class Refused(ValueError):
    """The record cannot be kept (no ID, no name, no location, or personal data in the name)."""


_OBFUSCATED_EMAIL = pii.OBFUSCATED_EMAIL
_SPACED_PHONE = pii.SPACED_PHONE


def personal(text: str) -> bool:
    """Does this text carry a phone number or an email address?"""
    return bool(
        privacy.has_phone(text)
        or _SPACED_PHONE.search(text)
        or privacy._EMAIL.search(text)
        or _OBFUSCATED_EMAIL.search(text)
    )


def _text(raw: dict, key: str, limit: int = 300) -> str | None:
    v = raw.get(key)
    if not isinstance(v, str):
        return None
    v = " ".join(v.split())
    return v[:limit] or None


def _num(v: object) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    return float(v)


def shape(raw: dict, fetched_at: datetime | None = None) -> GmapsPlace:
    """Map one page's dict to a GmapsPlace. Raises Refused when it cannot be kept."""
    if not isinstance(raw, dict):
        raise Refused("not a record")
    gid = raw.get("place_id")
    if not isinstance(gid, str) or not PLACE_ID.match(gid):
        raise Refused("no valid Google place ID")
    name = _text(raw, "name", 200)
    if not name:
        raise Refused(f"{gid}: no name")
    if personal(name):
        raise Refused(f"{gid}: the name carries a phone number or email address")
    lat, lng = _num(raw.get("lat")), _num(raw.get("lng"))
    if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180) or (lat == 0 and lng == 0):
        raise Refused(f"{gid}: no valid location")

    when = (fetched_at or datetime.now(UTC)).astimezone(UTC).isoformat(timespec="seconds")
    prov = Provenance(SOURCE, gid, page_url(raw.get("url")) or place_url(gid), LICENCE_CLASS, CREDIT, when,
                      EXTRACT_VERSION)
    rec = GmapsPlace(google_place_id=gid, name=name, lat=lat, lng=lng, provenance=prov)

    address = _text(raw, "address")
    if address and personal(address):
        rec.dropped.append("address")
    else:
        rec.address = address

    main = _text(raw, "category", 80)
    others = [x for x in (raw.get("categories") or []) if isinstance(x, str)][:10]
    labels = [x for x in [main, *others] if x]
    clean = [x for x in labels if not personal(x)]
    if len(clean) < len(labels):
        rec.dropped.append("category")
    if clean:
        rec.category, rec.subcategory = categories.classify(clean[0], clean[1:])

    rec.hours = hours.parse_week(raw.get("opening_hours"))
    rec.price_band = price.band(raw.get("price"))

    rating = _num(raw.get("rating"))
    rec.rating = round(rating, 2) if rating is not None and 0 <= rating <= 5 else None
    count = raw.get("rating_count")
    rec.rating_count = count if isinstance(count, int) and not isinstance(count, bool) and count >= 0 else None

    status = raw.get("status")
    rec.status = status if status in STATUSES else None

    phone = raw.get("phone")
    rec.phone = privacy.normalise_business_phone(phone) if isinstance(phone, str) else None
    site = raw.get("website")
    link = privacy.safe_link(site) if isinstance(site, str) else None
    host = (urlsplit(link).hostname or "") if link else ""
    if link and (personal(link) or re.search(r"(^|\.)(google\.[a-z.]+|goo\.gl|g\.page)$", host)):
        link = None  # a Google link is not the venue's own website
    rec.website = link
    return rec
