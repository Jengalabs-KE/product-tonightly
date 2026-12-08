"""The plug-in interface every own-data format implements (as B27's `formats/base.py`).

A plug-in names the keys it reads in `ALLOWED`. `pick()` copies only those keys into a fresh dict
before `parse()` sees the record, so a key that is not listed is never read, never logged and never
stored, whatever it holds (plan/20 section 2.2).
"""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from datetime import UTC, date, datetime, timedelta
from typing import Any, ClassVar
from urllib.parse import urlsplit, urlunsplit

from ..shared import clean


class RecordError(ValueError):
    """A record that cannot be used. The message names the problem, never the record's content."""


class TripwireError(ValueError):
    """A record carries personal data the format forbids. The whole file is refused.
    The message names the key, never its value."""


def pick(record: dict[str, Any], allowed: tuple[str, ...]) -> dict[str, Any]:
    """Only the allow-listed keys, looked up one by one (the record is never iterated)."""
    return {k: record[k] for k in allowed if k in record}


class Plugin(ABC):
    #: The manifest's `format` value.
    name: ClassVar[str]
    #: The manifest's `kind` value.
    kind: ClassVar[str]
    #: The only keys this plug-in reads.
    ALLOWED: ClassVar[tuple[str, ...]]
    #: Keys that must not carry a value at all; a value refuses the whole file (trend files).
    TRIPWIRES: ClassVar[tuple[str, ...]] = ()

    def read(self, record: dict[str, Any]) -> Any:
        for key in self.TRIPWIRES:
            if key in record and record[key] not in (None, "", [], {}):
                raise TripwireError(f"forbidden key {key!r} has a value")
        return self.parse(pick(record, self.ALLOWED))

    @abstractmethod
    def parse(self, rec: dict[str, Any]) -> Any:
        """Maps one allow-listed record. Raises RecordError if it is broken."""


# Shared checks ------------------------------------------------------------------------------------

# Hosts where a page is a person's profile or post more often than a venue's page. A link there is
# dropped (the credit link falls back to the platform's home page).
SOCIAL_HOSTS = (
    "instagram.com",
    "tiktok.com",
    "facebook.com",
    "fb.com",
    "x.com",
    "twitter.com",
    "threads.net",
    "snapchat.com",
    "youtube.com",
    "linkedin.com",
    "wa.me",
    "whatsapp.com",
    "t.me",
)
_TIME_SKEW = timedelta(minutes=10)


def required_text(rec: dict, key: str, limit: int) -> str:
    v = clean.text(rec.get(key), limit)
    if not v:
        raise RecordError(f"no {key}")
    return v


def number(rec: dict, key: str, lo: float, hi: float, *, required: bool = False) -> float | None:
    v = rec.get(key)
    if v is None:
        if required:
            raise RecordError(f"no {key}")
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise RecordError(f"{key} is not a number")
    if not lo <= v <= hi:
        raise RecordError(f"{key} out of range")
    return float(v)


def count(rec: dict, key: str, *, hi: int = 10_000_000, required: bool = False) -> int | None:
    v = rec.get(key)
    if v is None:
        if required:
            raise RecordError(f"no {key}")
        return None
    if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= hi:
        raise RecordError(f"{key} is not a count")
    return v


def when(rec: dict, key: str, *, required: bool = False, now: datetime | None = None) -> datetime | None:
    """A time with its zone. A time without one is refused (we cannot tell when it was)."""
    raw = rec.get(key)
    if raw is None or raw == "":
        if required:
            raise RecordError(f"no {key}")
        return None
    if not isinstance(raw, str) or len(raw) < 16:
        raise RecordError(f"{key} is not a time with a zone")
    try:
        t = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
    except ValueError:
        raise RecordError(f"{key} is not a time with a zone") from None
    if t.tzinfo is None:
        raise RecordError(f"{key} is not a time with a zone")
    return t.astimezone(UTC)


def fetched(rec: dict, now: datetime | None = None) -> datetime:
    t = when(rec, "fetched_at", required=True)
    if t is None or t > (now or datetime.now(UTC)) + _TIME_SKEW:
        raise RecordError("fetched_at is in the future")
    return t


def day(rec: dict, key: str, *, required: bool = False) -> date | None:
    raw = rec.get(key)
    if raw is None or raw == "":
        if required:
            raise RecordError(f"no {key}")
        return None
    if not isinstance(raw, str):
        raise RecordError(f"{key} is not a date")
    try:
        return date.fromisoformat(raw.strip()[:10])
    except ValueError:
        raise RecordError(f"{key} is not a date") from None


def choice(rec: dict, key: str, allowed: tuple[str, ...], *, default: str | None = None) -> str:
    v = rec.get(key, default)
    if v not in allowed:
        raise RecordError(f"{key} is not one of {', '.join(allowed)}")
    return v


def host(url: str) -> str:
    try:
        return (urlsplit(url).hostname or "").lower().removeprefix("www.").removeprefix("m.")
    except ValueError:
        return ""


def is_social(url: str) -> bool:
    h = host(url)
    return any(h == s or h.endswith("." + s) for s in SOCIAL_HOSTS)


def strip_url(value: str) -> str:
    """A web address without its query string and fragment (`?igshid=`, `fbclid`, `utm_*`, `#...`)."""
    try:
        parts = urlsplit(value)
    except ValueError:
        return value.split("?")[0].split("#")[0]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def free_text(value: object, limit: int) -> str | None:
    """Free text as plan/20 section 2.3 wants it: scrubbed of phones, e-mails and handles, then cut.
    Text that is only removed contact details is None."""
    v = clean.text(value, 2000)
    if not v:
        return None
    v = clean.scrub(v)
    if not v.replace(clean.REMOVED, "").strip():
        return None
    return v[:limit].strip() or None


def public_page(value: object) -> str | None:
    """A public page for the place or event (the credit link). Never a person's profile or post:
    anything on a social network is dropped. The query string and fragment are cut."""
    if not isinstance(value, str) or not re.match(r"^https?://", value.strip(), re.I):
        return None
    v = strip_url(value.strip())[:500]
    if is_social(v) or not host(v) or "." not in host(v):
        return None
    return v


def venue_website(value: object) -> str | None:
    """The venue's own site (B27's `clean.website`). Social profile links are dropped; the query
    string and fragment are cut."""
    v = clean.website(value)
    if v and is_social(v):
        return None
    return strip_url(v)[:500] if v else None


_RANGE = re.compile(r"^([01]\d|2[0-4]):[0-5]\d-([01]\d|2[0-4]):[0-5]\d$")


def week_hours(value: object) -> dict[str, list[str]] | None:
    """{"0": ["12:00-23:00"]}, 0 = Monday (B27's shape). Anything else is dropped, not guessed."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise RecordError("hours is not a week")
    out: dict[str, list[str]] = {}
    for d in ("0", "1", "2", "3", "4", "5", "6"):
        if d not in value:
            continue
        ranges = value[d]
        if not isinstance(ranges, list) or not all(isinstance(r, str) and _RANGE.match(r) for r in ranges):
            raise RecordError("hours range is not HH:MM-HH:MM")
        out[d] = list(ranges)
    return out or None
