"""Venue facts by rules: schema.org first, then the page's own text. No model, no guessing.

Kept: opening hours, the menu link, menu items (name, section, price, currency), and a price band when
the page says it plainly. Never kept: descriptions, photos, staff or people's names, reviews, phone
numbers, emails. A price that cannot be read with certainty (no currency, a range, "from", "market
price") is left out. Prices are in minor units (KES 350 -> 35000).

Hours use the places.hours shape: {"0": ["10:00-22:00"], ...} with 0 = Monday.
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

_TIME = r"(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm)?"
TIME_RANGE = re.compile(rf"{_TIME}\s*(?:-|–|—|to)\s*{_TIME}", re.IGNORECASE)
DAY_WORD = r"(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|mo|tu|we|th|fr|sa|su)"
DAY_SPAN = re.compile(rf"\b{DAY_WORD}\b(?:\s*(?:-|–|—|to|through)\s*\b{DAY_WORD}\b)?", re.IGNORECASE)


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


def _span(a: str, b: str | None) -> list[int]:
    start, end = DAYS[a.lower()], DAYS[(b or a).lower()]
    return [(start + i) % 7 for i in range(((end - start) % 7) + 1)]


def _add(hours: dict[str, list[str]], days: list[int], rng: str) -> None:
    for d in days:
        slot = hours.setdefault(str(d), [])
        if rng not in slot:
            slot.append(rng)


def hours_from_line(line: str) -> dict[str, list[str]]:
    """'Mon-Fri 10am - 11pm' or 'Mo-Fr 10:00-22:00' -> {"0": ["10:00-23:00"], ...}. Needs days and times."""
    out: dict[str, list[str]] = {}
    days_m = list(DAY_SPAN.finditer(line))
    times = list(TIME_RANGE.finditer(line))
    if not days_m or not times:
        return out
    days: list[int] = []
    for m in days_m:
        days += [d for d in _span(m.group(1), m.group(2)) if d not in days]
    for t in times:
        a, b = _hhmm(t.group(1), t.group(2), t.group(3) or t.group(6)), _hhmm(t.group(4), t.group(5), t.group(6))
        if a and b and a != b:
            _add(out, days, f"{a}-{b}")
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
        if not a or not b or a == b:
            continue
        days = s.get("dayOfWeek") or []
        for d in days if isinstance(days, list) else [days]:
            key = str(d).rstrip("/").split("/")[-1].lower()
            if key in DAYS:
                _add(out, [DAYS[key]], f"{a}-{b}")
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
            for k, v in hours_from_line(str(line)).items():
                for r in v:
                    _add(found, [int(k)], r)
        for k, v in found.items():
            for r in v:
                _add(facts.hours, [int(k)], r)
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
            for k, v in hours_from_line(s).items():
                for r in v:
                    _add(facts.hours, [int(k)], r)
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
    return facts


def merge(a: Facts, b: Facts) -> Facts:
    """schema.org (a) wins; the text (b) fills only what a lacks."""
    return Facts(a.hours or b.hours, a.menu_url or b.menu_url, a.items or b.items,
                 a.price_band or b.price_band, a.left_out + b.left_out)


def extract(html: str, markdown: str, url: str, kind: str) -> Facts:
    return merge(from_jsonld(html, url), from_text(markdown, kind))
