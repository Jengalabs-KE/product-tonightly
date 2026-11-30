"""Cleaning at the door: review excerpts, contact details inside text, phones, web addresses, dates."""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import UTC, date, datetime
from urllib.parse import urlsplit

from .model import MAX_EXCERPT_CHARS, MAX_EXCERPTS, Excerpt

REMOVED = "[removed]"

# Contact details a reviewer may have typed into a review: e-mail addresses, web links, social
# handles and phone numbers (seven or more digits, with the usual separators). They are someone's
# personal data or an advert, never part of an honest excerpt.
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_URL = re.compile(r"(?:https?://|www\.)\S+", re.I)
_HANDLE = re.compile(r"(?<![\w@])@[A-Za-z0-9_.]{2,30}")
_PHONE = re.compile(r"(?<!\w)\+?\d(?:[\s().-]*\d){6,}(?!\w)")
_SPACE = re.compile(r"\s+")


def scrub(text: str) -> str:
    """Removes contact details from free text and tidies the spacing."""
    out = _EMAIL.sub(REMOVED, text)
    out = _URL.sub(REMOVED, out)
    out = _HANDLE.sub(REMOVED, out)
    out = _PHONE.sub(REMOVED, out)
    return _SPACE.sub(" ", out).strip()


def cut(text: str, limit: int = MAX_EXCERPT_CHARS) -> str:
    """Cuts at a word boundary so the result, with its ellipsis, is at most `limit` characters."""
    if len(text) <= limit:
        return text
    room = text[: limit - 1]
    space = room.rfind(" ")
    if space >= limit // 2:
        room = room[:space]
    return room.rstrip(" ,.;:-") + "…"


def excerpt(text: str | None, rating: float | None, review_date: date | None) -> Excerpt | None:
    """One review's text made safe to show, or None if nothing worth showing is left."""
    if not text or not isinstance(text, str):
        return None
    cleaned = scrub(text)
    # Only the removal marks (or a word or two) left: not worth showing.
    if len(cleaned.replace(REMOVED, "").strip(" .,!?-")) < 12:
        return None
    return Excerpt(text=cut(cleaned), rating=rating, review_date=review_date)


def pick_excerpts(candidates: Iterable[Excerpt | None]) -> list[Excerpt]:
    """The newest five, one per distinct text (vendors repeat reviews across pages)."""
    seen: set[str] = set()
    kept = []
    for e in candidates:
        if e is None or e.text in seen:
            continue
        seen.add(e.text)
        kept.append(e)
    kept.sort(key=lambda e: e.review_date or date.min, reverse=True)
    return kept[:MAX_EXCERPTS]


def stars(value: object) -> float | None:
    """A star rating between 0 and 5, or None."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    v = float(value)
    return round(v, 2) if 0 <= v <= 5 else None


def count(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
        return None
    return int(value)


def parse_time(value: object) -> datetime | None:
    """An ISO time from a vendor file (Apify writes `2026-11-28T10:00:00.000Z`), as UTC."""
    if not isinstance(value, str) or not value.strip():
        return None
    v = value.strip().replace("Z", "+00:00")
    try:
        t = datetime.fromisoformat(v)
    except ValueError:
        try:
            t = datetime.fromisoformat(v[:10])
        except ValueError:
            return None
    if t.tzinfo is None:
        t = t.replace(tzinfo=UTC)
    return t.astimezone(UTC)


def parse_day(value: object) -> date | None:
    t = parse_time(value)
    return t.date() if t else None


def text(value: object, limit: int = 300) -> str | None:
    """A short single-line text field, or None."""
    if not isinstance(value, str):
        return None
    v = _SPACE.sub(" ", value).strip()
    return v[:limit] or None


_DIGITS = re.compile(r"\D")


def phone(value: object) -> str | None:
    """A business phone as published, lightly normalised (+254... when it is clearly Kenyan)."""
    if not isinstance(value, str):
        return None
    raw = value.strip()
    digits = _DIGITS.sub("", raw)
    if len(digits) < 7 or len(digits) > 15:
        return None
    if raw.startswith("+"):
        return "+" + digits
    if digits.startswith("254") and len(digits) == 12:
        return "+" + digits
    if digits.startswith("0") and len(digits) == 10:
        return "+254" + digits[1:]
    return digits


def phone_key(value: str | None) -> str | None:
    """The last nine digits: the same number however it was written."""
    if not value:
        return None
    digits = _DIGITS.sub("", value)
    return digits[-9:] if len(digits) >= 9 else None


def website(value: object) -> str | None:
    """An http(s) web address, or None. Google Maps links are not the venue's website."""
    if not isinstance(value, str):
        return None
    v = value.strip()
    if not v:
        return None
    if not re.match(r"^https?://", v, re.I):
        v = "https://" + v
    try:
        host = urlsplit(v).hostname or ""
    except ValueError:
        return None
    if "." not in host or host.endswith(("google.com", "goo.gl", "g.page")):
        return None
    return v[:500]


def domain(url: str | None) -> str | None:
    """The site's host without `www.`, for matching and opt-out checks."""
    if not url:
        return None
    try:
        host = (urlsplit(url if "://" in url else "https://" + url).hostname or "").lower()
    except ValueError:
        return None
    host = host.removeprefix("www.")
    return host or None
