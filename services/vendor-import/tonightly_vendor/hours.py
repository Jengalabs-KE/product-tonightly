"""Opening hours from Google Maps text ("12 PM to 11 PM", "11 AM–3 PM, 6–10 PM") to ours.

Ours: {"0": ["12:00-23:00"], ...} with 0 = Monday, as the API and ranking read them. A range that
ends after midnight is written as it is ("18:00-02:00"). A closed day is an empty list. If any day
cannot be read, no hours are kept at all: half-read hours would be worse than none.
"""

from __future__ import annotations

import re

DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

_DASH = re.compile(r"\s*(?:\bto\b|–|—|-)\s*", re.I)
_TIME = re.compile(r"^(?P<h>\d{1,2})(?::(?P<m>\d{2}))?\s*(?P<ap>a\.?m\.?|p\.?m\.?)?$", re.I)


def _norm(s: str) -> str:
    # Google writes a narrow no-break space before AM/PM.
    return s.replace(" ", " ").replace(" ", " ").replace(" ", " ").strip()


def _clock(token: str) -> tuple[int, int, str | None] | None:
    t = _norm(token).lower()
    if t == "noon":
        return 12, 0, "pm"
    if t == "midnight":
        return 12, 0, "am"
    m = _TIME.match(t)
    if not m:
        return None
    h, mi = int(m["h"]), int(m["m"] or 0)
    ap = m["ap"].replace(".", "") if m["ap"] else None
    if mi > 59 or h > 24 or (ap and not 1 <= h <= 12):
        return None
    return h, mi, ap


def _to24(h: int, mi: int, ap: str | None) -> str:
    if ap == "am":
        h = 0 if h == 12 else h
    elif ap == "pm":
        h = 12 if h == 12 else h + 12
    return f"{h:02d}:{mi:02d}"


def _range(part: str) -> str | None:
    pieces = _DASH.split(_norm(part))
    if len(pieces) != 2:
        return None
    a, b = _clock(pieces[0]), _clock(pieces[1])
    if not a or not b:
        return None
    # "6 to 10 PM": the start takes the end's AM/PM unless that makes it end before it starts
    # on the same day ("11 to 2 AM" means 11 PM).
    if a[2] is None and b[2] is not None:
        same = _to24(a[0], a[1], b[2])
        end = _to24(*b)
        if same > end and a[0] != 12:
            a = (a[0], a[1], "pm" if b[2] == "am" else "am")
        else:
            a = (a[0], a[1], b[2])
    start, end = _to24(*a), _to24(*b)
    if start == end:
        return None
    if end == "00:00":
        end = "24:00"
    return f"{start}-{end}"


def parse_day(value: str) -> list[str] | None:
    """One day's text to a list of ranges; [] for closed; None if it cannot be read."""
    v = _norm(value).lower()
    if not v:
        return None
    if v in ("closed", "closed all day"):
        return []
    if v in ("open 24 hours", "24 hours", "open all day"):
        return ["00:00-24:00"]
    out = []
    for part in re.split(r"\s*[,;]\s*", v):
        r = _range(part)
        if r is None:
            return None
        out.append(r)
    return out


def parse_week(items: object) -> dict[str, list[str]] | None:
    """Apify's `openingHours` list ([{"day": "Monday", "hours": "12 PM to 11 PM"}, ...])."""
    if not isinstance(items, list) or not items:
        return None
    week: dict[str, list[str]] = {}
    for item in items:
        if not isinstance(item, dict):
            return None
        day = str(item.get("day") or "").strip().lower()
        if day not in DAYS:
            return None
        ranges = parse_day(str(item.get("hours") or ""))
        if ranges is None:
            return None
        week.setdefault(str(DAYS.index(day)), []).extend(ranges)
    return week or None
