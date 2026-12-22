"""Venue facts by rules: schema.org first, then the page's own text. No model, no guessing.

Kept: opening hours, the menu link, menu items (name, section, price, currency), and a price band when
the page says it plainly. Never kept: descriptions, photos, staff or people's names, reviews, phone
numbers, emails. A price that cannot be read with certainty (no currency, a range, "from", "market
price") is left out. Prices are in minor units (KES 350 -> 35000).

Hours use the places.hours shape: {"0": ["10:00-22:00"], ...} with 0 = Monday. In Facts, a day the site
says is closed is [], and a day that was not read has no key (load.py stores it as null, "not known").
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterator
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin

from discovery import privacy

DAYS = {
    "mo": 0, "mon": 0, "monday": 0, "tu": 1, "tue": 1, "tues": 1, "tuesday": 1, "we": 2, "wed": 2, "wednesday": 2,
    "th": 3, "thu": 3, "thur": 3, "thurs": 3, "thursday": 3, "fr": 4, "fri": 4, "friday": 4,
    "sa": 5, "sat": 5, "saturday": 5, "su": 6, "sun": 6, "sunday": 6,
}
CURRENCIES = {"kes": "KES", "ksh": "KES", "kshs": "KES", "ksh.": "KES", "usd": "USD", "us$": "USD"}
MAX_NAME = 80  # longer than this is a description, not a dish name
MAX_ITEMS = 400


@dataclass
class MenuItem:
    name: str
    section: str | None
    price_minor: int
    currency: str


@dataclass
class Facts:
    hours: dict[str, list[str]] = field(default_factory=dict)
    menu_url: str | None = None
    items: list[MenuItem] = field(default_factory=list)
    price_band: int | None = None
    left_out: int = 0  # items or prices dropped because they could not be read with certainty

    def empty(self) -> bool:
        return not (self.hours or self.menu_url or self.items or self.price_band)


# Prices ------------------------------------------------------------------------------------------

_NUM = r"(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?"
_CUR = r"(KES|KShs?\.?|Ksh\.?|KSH|US\$|USD)"
PRICE_BEFORE = re.compile(rf"^\s*{_CUR}\s*{_NUM}\s*/?-?\s*$", re.IGNORECASE)
PRICE_AFTER = re.compile(rf"^\s*{_NUM}\s*{_CUR}\s*$", re.IGNORECASE)
RANGE_WORDS = re.compile(r"\b(from|to|upwards|market|ask|varies|each|per)\b|[–—~]|\d\s*-\s*\d", re.IGNORECASE)


def _minor(whole: str, cents: str | None) -> int:
    return int(whole.replace(",", "")) * 100 + int((cents or "0").ljust(2, "0"))


def parse_price(text: str | None) -> tuple[int, str] | None:
    """(minor units, ISO currency) for one plain price with its currency, else None."""
    if not text:
        return None
    t = " ".join(str(text).split())
    if RANGE_WORDS.search(t.replace("/-", "")):
        return None
    m = PRICE_BEFORE.match(t)
    if m:
        cur, whole, cents = m.group(1), m.group(2), m.group(3)
    else:
        m = PRICE_AFTER.match(t)
        if not m:
            return None
        whole, cents, cur = m.group(1), m.group(2), m.group(3)
    code = CURRENCIES.get(cur.lower().rstrip("."), CURRENCIES.get(cur.lower()))
    return (_minor(whole, cents), code) if code else None


def _price_from_offer(offer: Any, fallback_currency: str | None = None) -> tuple[int, str] | None:
    if isinstance(offer, list):
        offer = offer[0] if len(offer) == 1 else None
    if not isinstance(offer, dict):
        return None
    price, cur = offer.get("price"), offer.get("priceCurrency") or fallback_currency
    if price is None or not cur or not re.fullmatch(r"[A-Za-z]{3}", str(cur)):
        return None
    m = re.fullmatch(_NUM, str(price).strip())
    return (_minor(m.group(1), m.group(2)), str(cur).upper()) if m else None


# Names ------------------------------------------------------------------------------------------


def clean_name(name: Any) -> str | None:
    """A dish or section name, or None when it is too long, empty, or carries contact details."""
    if not isinstance(name, str):
        return None
    n = " ".join(re.sub(r"[*_`#|]", " ", name).split()).strip(" -:")
    if not n or len(n) > MAX_NAME or "@" in n or privacy.has_phone(n) or re.search(r"https?://|www\.", n, re.IGNORECASE):
        return None
    return n


# Hours ------------------------------------------------------------------------------------------

# A time is never read out of a longer digit run (a phone number, a year, an id).
_TIME = r"(?<![\d:.])(\d{1,2})(?:[:.])?(\d{2})?\s*(am|pm)?(?![\d])"
TIME_RANGE = re.compile(rf"{_TIME}\s*(?:-|–|—|to)\s*{_TIME}", re.IGNORECASE)
_LONG_DAY = r"mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?"
_SHORT_DAY = r"mo|tu|we|th|fr|sa|su"
EVERY_DAY = r"every\s*day|daily|7\s*days(?:\s*a\s*week)?"
CLOSED = re.compile(r"\bclosed\b", re.IGNORECASE)
DAY_JOIN = re.compile(r"^\s*(?:,|&|/|\+|and)?\s*$", re.IGNORECASE)
MAX_OPEN_HOURS = 18  # a longer stretch is a misread, not an opening time ("9-5" with no am/pm)


def _day_span(schema: bool) -> re.Pattern[str]:
    word = rf"({_LONG_DAY}|{_SHORT_DAY})" if schema else rf"({_LONG_DAY})"
    return re.compile(rf"\b{word}\b(?:\s*(?:-|–|—|to|through)\s*\b{word}\b)?|\b({EVERY_DAY})\b", re.IGNORECASE)


DAY_SPAN_TEXT = _day_span(False)
DAY_SPAN_SCHEMA = _day_span(True)


def _hhmm(h: str, m: str | None, ampm: str | None) -> str | None:
    hour, minute = int(h), int(m or 0)
    if ampm:
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if ampm.lower() == "pm" else 0)
    if hour == 24 and minute == 0:
        return "24:00"
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        return None
    return f"{hour:02d}:{minute:02d}"


def _mins(hhmm: str) -> int:
    return int(hhmm[:2]) * 60 + int(hhmm[3:])


def _sane(a: str | None, b: str | None) -> str | None:
    if not a or not b or a == b:
        return None
    length = (_mins(b) - _mins(a)) % 1440
    if a == "00:00" and b in ("24:00", "23:59"):
        return f"{a}-{b}"
    if a == "24:00" or length > MAX_OPEN_HOURS * 60:
        return None
    return f"{a}-{b}"


def _range(t: re.Match[str]) -> str | None:
    """One time range as 'HH:MM-HH:MM', or None when it cannot be read with certainty."""
    h1, m1, ap1, h2, m2, ap2 = t.groups()
    b = _hhmm(h2, m2, ap2)

    def strong(h: str, m: str | None, ap: str | None) -> bool:
        # a side that is clearly a clock time: am/pm, or a two-digit hour with minutes ("18:00")
        return bool(ap) or bool(m and len(h) == 2)

    def same_day(c: str | None) -> bool:
        return bool(c) and c.split("-")[0] < c.split("-")[1]

    if ap1 or not ap2:
        c = _sane(_hhmm(h1, m1, ap1), b)
        if not c or c.endswith("-24:00") or c == "00:00-23:59":
            return c
        if strong(h1, m1, ap1) and strong(h2, m2, ap2):
            return c  # an overnight stretch is kept only when both sides are plainly clock times
        if not same_day(c):
            return None  # "Sat 10-4": a bare hour never reads as an overnight stretch
        if not (ap1 or ap2 or m1 or m2) and int(h2) < 13:
            return None  # "Sun 1-6": no am/pm and no minutes, so only 24-hour style ("9-17") is certain
        return c
    # "11 - 3pm": the start borrows the end's am/pm; only a start before the end on the same day is read
    same, other = ap2.lower(), "am" if ap2.lower() == "pm" else "pm"
    for x in (same, other):
        c = _sane(_hhmm(h1, m1, x), b)
        if same_day(c):
            return c
    return None


def _span(a: str, b: str | None) -> list[int]:
    start, end = DAYS[a.lower()], DAYS[(b or a).lower()]
    return [(start + i) % 7 for i in range(((end - start) % 7) + 1)]


def _add(hours: dict[str, list[str]], days: list[int], rng: str) -> None:
    for d in days:
        slot = hours.setdefault(str(d), [])
        if rng not in slot:
            slot.append(rng)


def _combine(into: dict[str, list[str]], found: dict[str, list[str]]) -> None:
    """Add one read's days. A closed day ([]) is kept; times read elsewhere for that day win."""
    for day, ranges in found.items():
        into.setdefault(day, [])
        for r in ranges:
            _add(into, [int(day)], r)


def _any_open(hours: dict[str, list[str]]) -> dict[str, list[str]]:
    """A week with no opening time at all ("Sunday closed" and nothing else) is not stored."""
    return hours if any(hours.values()) else {}


def hours_from_line(line: str, *, schema: bool = False) -> dict[str, list[str]]:
    """'Mon-Fri 10am - 11pm' -> {"0": ["10:00-23:00"], ...}. Each day group takes the time ranges that follow
    it; a group followed by "closed" gets [] (closed). Two-letter days (Mo, Tu) are read only with schema=True
    (schema.org openingHours strings). A line that does not read cleanly gives nothing, never a guess."""
    pattern = DAY_SPAN_SCHEMA if schema else DAY_SPAN_TEXT
    tokens: list[tuple[int, str, Any]] = []
    for m in pattern.finditer(line):
        days = list(range(7)) if m.group(3) else _span(m.group(1), m.group(2))
        tokens.append((m.start(), "days", (days, m.end())))
    for t in TIME_RANGE.finditer(line):
        tokens.append((t.start(), "time", _range(t)))
    for c in CLOSED.finditer(line):
        tokens.append((c.start(), "closed", None))
    tokens.sort(key=lambda x: x[0])
    out: dict[str, list[str]] = {}
    groups: list[dict[str, Any]] = []  # {"days", "ranges", "closed"}
    lead: list[str] = []
    cur: dict[str, Any] | None = None
    last_end = -1
    for pos, kind, val in tokens:
        if kind == "days":
            days, end = val
            if cur is not None and not cur["ranges"] and not cur["closed"] and DAY_JOIN.match(line[last_end:pos]):
                cur["days"] += [d for d in days if d not in cur["days"]]
            else:
                cur = {"days": list(days), "ranges": [], "closed": False}
                groups.append(cur)
            last_end = end
        elif kind == "time":
            if val is None:
                return {}  # a time that cannot be read: the line is not read at all
            if cur is None:
                lead.append(val)
            elif cur["closed"]:
                return {}
            else:
                cur["ranges"].append(val)
        else:  # closed
            if cur is None or cur["ranges"]:
                return {}
            cur["closed"] = True
    if not groups:
        return out
    if lead:
        if len(groups) != 1 or groups[0]["ranges"] or groups[0]["closed"]:
            return {}
        groups[0]["ranges"] = lead
    for g in groups:
        if not g["ranges"] and not g["closed"]:
            return {}  # days with no time after them: not a clean line
    for g in groups:
        if g["closed"]:
            _combine(out, {str(d): [] for d in g["days"]})
        for rng in g["ranges"]:
            _add(out, g["days"], rng)
    return out


def _clock(value: Any) -> str | None:
    m = re.fullmatch(r"\s*(\d{1,2}):?(\d{2})?(?::\d{2})?\s*", str(value or ""))
    return _hhmm(m.group(1), m.group(2), None) if m else None


def _hours_spec(spec: Any) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for s in spec if isinstance(spec, list) else [spec]:
        if not isinstance(s, dict):
            continue
        a, b = _clock(s.get("opens")), _clock(s.get("closes"))
        if not a or not b:
            continue
        # schema.org's way to say "closed all day" is opens and closes both 00:00. With dates it is
        # a holiday or a season, not the weekly answer.
        closed = a == b == "00:00" and not (s.get("validFrom") or s.get("validThrough"))
        if a == b and not closed:
            continue
        days = s.get("dayOfWeek") or []
        for d in days if isinstance(days, list) else [days]:
            key = str(d).rstrip("/").split("/")[-1].lower()
            if key in DAYS:
                _combine(out, {str(DAYS[key]): [] if closed else [f"{a}-{b}"]})
    return out


# schema.org JSON-LD ---------------------------------------------------------------------------------


class _LdParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.blocks: list[str] = []
        self._in = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "script" and any(k == "type" and (v or "").lower() == "application/ld+json" for k, v in attrs):
            self._in = True
            self.blocks.append("")

    def handle_endtag(self, tag: str) -> None:
        if tag == "script":
            self._in = False

    def handle_data(self, data: str) -> None:
        if self._in:
            self.blocks[-1] += data


def jsonld_nodes(html: str) -> Iterator[dict]:
    p = _LdParser()
    try:
        p.feed(html)
    except Exception:  # noqa: BLE001 (a broken page gives no JSON-LD, not an error)
        return
    for block in p.blocks:
        try:
            data = json.loads(block)
        except ValueError:
            continue
        stack = [data]
        while stack:
            node = stack.pop()
            if isinstance(node, list):
                stack.extend(node)
            elif isinstance(node, dict):
                yield node
                for k in ("@graph", "hasMenuSection", "hasMenuItem", "hasMenu", "mainEntity"):
                    if isinstance(node.get(k), (list, dict)):
                        stack.append(node[k])


def _types(node: dict) -> set[str]:
    t = node.get("@type")
    return {str(x).lower() for x in (t if isinstance(t, list) else [t]) if x}


def _menu_items(menu: dict, section: str | None, currency: str | None, facts: Facts) -> None:
    for sec in menu.get("hasMenuSection") or []:
        if isinstance(sec, dict):
            _menu_items(sec, clean_name(sec.get("name")) or section, currency, facts)
    items = menu.get("hasMenuItem") or []
    for it in items if isinstance(items, list) else [items]:
        if not isinstance(it, dict) or len(facts.items) >= MAX_ITEMS:
            continue
        name, price = clean_name(it.get("name")), _price_from_offer(it.get("offers"), currency)
        if name and price:
            facts.items.append(MenuItem(name, section, price[0], price[1]))
        else:
            facts.left_out += 1


def from_jsonld(html: str, url: str) -> Facts:
    facts = Facts()
    for node in jsonld_nodes(html):
        types = _types(node)
        found = _hours_spec(node.get("openingHoursSpecification"))
        oh = node.get("openingHours")
        for line in oh if isinstance(oh, list) else ([oh] if isinstance(oh, str) else []):
            _combine(found, hours_from_line(str(line), schema=True))
        _combine(facts.hours, found)
        menu = node.get("hasMenu") or node.get("menu")
        if isinstance(menu, str) and menu.strip():
            facts.menu_url = facts.menu_url or privacy.safe_link(urljoin(url, menu.strip()))
        elif isinstance(menu, dict) and isinstance(menu.get("url"), str):
            facts.menu_url = facts.menu_url or privacy.safe_link(urljoin(url, menu["url"]))
        if "menu" in types:
            _menu_items(node, None, None, facts)
        pr = node.get("priceRange")
        if isinstance(pr, str) and re.fullmatch(r"\s*(\$|KSh|KES)?\s*([$]{1,4})\s*", pr):
            facts.price_band = len(re.findall(r"\$", pr))
    facts.hours = _any_open(facts.hours)
    return facts


# The page's own text (Crawl4AI Markdown) --------------------------------------------------------------


def _cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def from_text(markdown: str, kind: str) -> Facts:
    """Hours lines on an hours page; menu rows (a name cell and a price cell) on a menu or prices page."""
    facts = Facts()
    section: str | None = None
    for line in markdown.splitlines():
        s = line.strip()
        if not s:
            continue
        if kind == "hours" or re.search(r"\bopen|hours\b", s, re.IGNORECASE):
            _combine(facts.hours, hours_from_line(s))
        if kind not in ("menu", "prices"):
            continue
        if s.startswith("#"):
            section = clean_name(s.lstrip("#"))
            continue
        if "|" in s and not re.fullmatch(r"[|\-\s:]+", s):
            cells = [c for c in _cells(s) if c]
            if len(cells) < 2:
                continue
            price = parse_price(cells[-1])
            name = clean_name(cells[0])
            if name and price and len(facts.items) < MAX_ITEMS:
                facts.items.append(MenuItem(name, section, price[0], price[1]))
            elif name and re.search(r"\d", cells[-1]):
                facts.left_out += 1  # a price was there but not certain
    facts.hours = _any_open(facts.hours)
    return facts


def merge(a: Facts, b: Facts) -> Facts:
    """schema.org (a) wins; the text (b) fills only what a lacks."""
    return Facts(a.hours or b.hours, a.menu_url or b.menu_url, a.items or b.items,
                 a.price_band or b.price_band, a.left_out + b.left_out)


def extract(html: str, markdown: str, url: str, kind: str) -> Facts:
    return merge(from_jsonld(html, url), from_text(markdown, kind))
