"""schema.org JSON-LD on public pages: Event, LocalBusiness, Restaurant and friends.

Reads only pages on a seed list, through the polite fetcher (robots.txt, rate
limit, logged out). Parsed by code, no model. Facts only: we keep names, dates,
places, prices and links, never the page's description or images.
"""

from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from dataclasses import dataclass
from typing import Any, Iterable

from .. import taxonomy
from ..models import ItemKind, RawItem, stable_id
from .base import BaseAdapter
from .feeds import _parse_any_date, short_text, text_flags
from ..privacy import safe_link


def _reserve_url(node: dict[str, Any]) -> str | None:
    """schema.org: `acceptsReservations` as a link, or a ReserveAction's target."""
    acc = node.get("acceptsReservations")
    if isinstance(acc, str) and acc.lower().startswith(("http://", "https://")):
        return acc.strip()
    acts = node.get("potentialAction") or []
    for a in acts if isinstance(acts, list) else [acts]:
        if isinstance(a, dict) and "ReserveAction" in types_of(a):
            t = _url_of(a.get("target"))
            if t:
                return t
    return None


def _booking_method(node: dict[str, Any]) -> str | None:
    """online (a booking link), phone (takes bookings, no link, a phone listed), walk_in (says no bookings)."""
    if _reserve_url(node):
        return "online"
    acc = node.get("acceptsReservations")
    if acc in (False, "false", "False", "No", "no"):
        return "walk_in"
    if acc in (True, "true", "True", "Yes", "yes") and node.get("telephone"):
        return "phone"
    return None


class _LdScripts(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.blocks: list[str] = []
        self._in = False
        self._buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag == "script" and any(k == "type" and (v or "").lower().startswith("application/ld+json") for k, v in attrs):
            self._in, self._buf = True, []

    def handle_endtag(self, tag):
        if tag == "script" and self._in:
            self.blocks.append("".join(self._buf))
            self._in = False

    def handle_data(self, data):
        if self._in:
            self._buf.append(data)


def extract_jsonld(html: str) -> list[dict[str, Any]]:
    """Every JSON-LD node on the page, with @graph and lists flattened."""
    p = _LdScripts()
    p.feed(html)
    nodes: list[dict[str, Any]] = []
    for block in p.blocks:
        block = re.sub(r"^\s*(?:<!--|<!\[CDATA\[)|(?:-->|\]\]>)\s*$", "", block.strip())
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        nodes.extend(_flatten(data))
    return nodes


def _flatten(data: Any) -> Iterable[dict[str, Any]]:
    if isinstance(data, list):
        for d in data:
            yield from _flatten(d)
    elif isinstance(data, dict):
        if "@graph" in data:
            yield from _flatten(data["@graph"])
        if "@type" in data:
            yield data


def types_of(node: dict[str, Any]) -> list[str]:
    t = node.get("@type", [])
    t = t if isinstance(t, list) else [t]
    return [str(x).rsplit("/", 1)[-1] for x in t]


def _text(v: Any) -> str | None:
    if v is None:
        return None
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get("name") or v.get("@value")
    return str(v).strip() if v is not None and str(v).strip() else None


def _address(v: Any) -> str | None:
    if isinstance(v, str):
        return v.strip() or None
    if isinstance(v, dict):
        parts = [v.get(k) for k in ("streetAddress", "addressLocality", "addressRegion", "addressCountry")]
        parts = [_text(p) for p in parts if p]
        return ", ".join(p for p in parts if p) or None
    return None


def _geo(v: Any) -> tuple[float | None, float | None]:
    if isinstance(v, dict):
        try:
            return float(v.get("latitude")), float(v.get("longitude"))
        except (TypeError, ValueError):
            return None, None
    return None, None


def _offers(v: Any) -> dict[str, Any]:
    offers = v if isinstance(v, list) else ([v] if v else [])
    prices, currency, url, sold_out = [], None, None, bool(offers)
    for o in offers:
        if not isinstance(o, dict):
            continue
        for key in ("price", "lowPrice", "highPrice"):
            if o.get(key) not in (None, ""):
                try:
                    prices.append(float(str(o[key]).replace(",", "")))
                except ValueError:
                    pass
        currency = currency or _text(o.get("priceCurrency"))
        url = url or _text(o.get("url"))
        avail = str(o.get("availability", "")).rsplit("/", 1)[-1]
        if avail not in ("SoldOut", "OutOfStock"):
            sold_out = False
    return {
        "price_min": min(prices) if prices else None,
        "price_max": max(prices) if prices else None,
        "currency": currency,
        "offer_url": url,
        "sold_out": sold_out,
    }


EVENT_STATUS = {
    "EventCancelled": "cancelled",
    "EventPostponed": "postponed",
    "EventRescheduled": "moved",
    "EventMovedOnline": "online",
    "EventScheduled": "scheduled",
}


SEED_KINDS = ("page", "menu", "hours", "events")


@dataclass
class Seed:
    """One venue page to read: its address, what kind of page it is, and the venue it belongs to."""

    url: str
    kind: str = "page"  # an old one-URL line
    venue: str = ""


def parse_seed_line(line: str) -> Seed | None:
    """`https://... `, or `https://... | menu | Venue name` (kind: menu, hours, events). `#` starts a note.
    An unknown kind is read as a plain page."""
    line = line.split("#", 1)[0].strip()
    if not line:
        return None
    parts = [p.strip() for p in line.split(" | ")]
    url = parts[0].split()[0] if parts[0] else ""
    if not url:
        return None
    kind = parts[1].lower() if len(parts) > 1 and parts[1] else "page"
    return Seed(url=url, kind=kind if kind in SEED_KINDS else "page", venue=parts[2] if len(parts) > 2 else "")


# Words that mark a link as the venue's menu or its booking route. Links only: no text around them is kept.
_MENU_WORDS = re.compile(r"\b(menu|menus|food|drinks list|wine list)\b", re.I)
_BOOK_WORDS = re.compile(r"\b(book a table|book now|reserve|reservations?|booking)\b", re.I)
BOOKING_HOSTS = ("opentable.com", "sevenrooms.com", "resdiary.com", "eatapp.co", "tablein.com", "quandoo.com",
                 "thefork.com", "resy.com", "tock.com")


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, str]] = []  # (href, link words)
        self._href: str | None = None
        self._buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            a = dict(attrs)
            self._href, self._buf = (a.get("href") or "").strip(), [a.get("title") or "", a.get("aria-label") or ""]

    def handle_endtag(self, tag):
        if tag == "a" and self._href is not None:
            self.links.append((self._href, " ".join(" ".join(self._buf).split())[:80]))
            self._href = None

    def handle_data(self, data):
        if self._href is not None:
            self._buf.append(data)


def _url_of(v: Any) -> str | None:
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get("url") or v.get("@id") or v.get("urlTemplate")
    return str(v).strip() if isinstance(v, str) and v.strip() else None


def venue_links(page: str, html: str) -> dict[str, str]:
    """Menu and booking links on a venue page, by rules: the link's own words or a known booking host.
    Only http(s) links that `privacy.safe_link` accepts (never phone, WhatsApp or e-mail links)."""
    from urllib.parse import urljoin, urlsplit

    from ..privacy import safe_link

    p = _Links()
    p.feed(html)
    found: dict[str, str] = {}
    for href, words in p.links:
        if not href or href.startswith(("#", "javascript:", "mailto:", "tel:", "sms:")):
            continue
        link = safe_link(urljoin(page, href))
        if not link:
            continue
        host = (urlsplit(link).hostname or "").lower()
        path = urlsplit(link).path.lower()
        if "booking_url" not in found and (any(host == b or host.endswith("." + b) for b in BOOKING_HOSTS)
                                           or _BOOK_WORDS.search(words)):
            found["booking_url"] = link
        elif "menu_url" not in found and (_MENU_WORDS.search(words) or "/menu" in path):
            found["menu_url"] = link
    return found


class JsonLdAdapter(BaseAdapter):
    """Options: `seeds_file` (one page per line, `#` for comments) or `seeds` (list); `clearance_file`
    (default: `<city>-clearance.toml` next to the seed list, or `config/seeds/` under the data folder).

    Venue pages are read only for sites on the clearance list (clearance.py). An uncleared page is
    skipped before any request, counted in `not_cleared` and named in the run report; it is not an error."""

    name = "jsonld"

    def __init__(self, source, ctx):
        super().__init__(source, ctx)
        self.not_cleared: list[tuple[str, str]] = []  # (url, why) skipped: not on the clearance list
        self.clearance = None
        self.notes: list[str] = []

    def seed_pages(self) -> list[Seed]:
        out = [s for s in (parse_seed_line(str(u)) for u in self.opt.get("seeds", [])) if s]
        if self.opt.get("seeds_file"):
            p = self.path(self.opt["seeds_file"])
            if p.exists():
                out.extend(s for s in (parse_seed_line(line) for line in p.read_text().splitlines()) if s)
            else:
                self.errors.append(f"{self.source.id}: seed list {p} not found")
        return out

    def seeds(self) -> list[str]:
        return [s.url for s in self.seed_pages()]

    def clearance_path(self):
        if self.opt.get("clearance_file"):
            return self.path(self.opt["clearance_file"])
        name = f"{self.ctx.city.id}-clearance.toml"
        if self.opt.get("seeds_file"):
            return self.path(self.opt["seeds_file"]).parent / name
        return self.path("config/seeds") / name

    def fetch(self) -> list[RawItem]:
        from dataclasses import replace

        from ..clearance import GatedFetcher, NotCleared, load_clearance

        items: list[RawItem] = []
        seeds = self.seed_pages()
        if not seeds:
            return items
        clearance = load_clearance(self.clearance_path())
        self.clearance = clearance  # the run's link checks use it too
        gated = GatedFetcher(self.ctx.fetcher, clearance)
        outer, self.ctx = self.ctx, replace(self.ctx, fetcher=gated)
        try:
            browser = self.ctx.browser
            if browser is not None and getattr(browser, "note", ""):
                self.notes.append(f"{self.source.id}: {browser.note}")
            for seed in seeds:
                why = clearance.why_not(seed.url)
                if why:
                    self.not_cleared.append((seed.url, why))
                    continue
                try:
                    items.extend(self.read(seed.url, lambda resp, seed=seed: self.parse_page(seed.url, resp.text, seed=seed)))
                except NotCleared as e:
                    self.not_cleared.append((seed.url, e.why))
                except Exception as e:  # noqa: BLE001
                    self.errors.append(f"{self.source.id}: {e}")
        finally:
            self.ctx = outer
        return items

    def parse_page(self, url: str, html: str, rendered: bool = False, seed: Seed | None = None) -> list[RawItem]:
        """Rules first: schema.org markup. A page with none goes to the model reader when one is set.
        A page on the browser allow-list (empty by default) whose text only appears after its scripts run
        is opened once in the headless browser and read again by the same rules."""
        items: list[RawItem] = []
        browser = self.ctx.browser
        if not rendered and browser is not None and browser.allowed(url) and browser.renderer is not None:
            from ..fetch import Response
            from ..pages import main_text

            first = Response(url=url, status=200, text=html, content_type="text/html", final_url=url)
            if not extract_jsonld(html) and browser.needs_browser(url, first, main_text(html)):
                return self.parse_page(url, browser.render(url, fetcher=self.ctx.fetcher, first=first), rendered=True, seed=seed)
        links = venue_links(url, html) if seed is not None and seed.kind != "page" else {}
        for node in extract_jsonld(html):
            types = types_of(node)
            if set(types) & taxonomy.EVENT_TYPES:
                item = self._event(url, node, types)
            elif set(types) & taxonomy.PLACE_TYPES:
                item = self._place(url, node, types)
                if item is not None:
                    for k, v in links.items():
                        if not item.fields.get(k):
                            item.fields[k] = v
                    if item.fields.get("booking_url") and not item.fields.get("booking_method"):
                        item.fields["booking_method"] = "online"
            else:
                continue
            if item:
                items.append(item)
        if seed is not None and seed.venue and links and not any(i.kind == ItemKind.PLACE for i in items):
            items.append(self._venue_links_only(url, seed, links))
        if not items and self.ctx.extractor is not None and self.opt.get("model_fallback", True):
            items.extend(self.ctx.extractor.read_page(self.source, url, html, self.ctx.now))
        return items

    def _venue_links_only(self, page: str, seed: Seed, links: dict[str, str]) -> RawItem:
        """A venue page with no schema.org place markup: the venue's name from the seed list and the links the
        rules found. No page text."""
        fields = {"name": seed.venue, "schema_types": [], "website": page, "hours": [], "menu_url": None,
                  "booking_url": None, "booking_method": None, "lat": None, "lng": None}
        fields.update(links)
        if links.get("booking_url"):
            fields["booking_method"] = "online"
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=page,
            licence=self.source.licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.PLACE,
            fields=fields,
            evidence={k: f"page-link:{k}" for k in links},
            external_id=stable_id("ldv", page, seed.venue),
        )

    def _event(self, page: str, node: dict[str, Any], types: list[str]) -> RawItem | None:
        tz = self.ctx.city.tz
        name = _text(node.get("name"))
        start = _parse_any_date(_text(node.get("startDate")) or "", tz)
        end = _parse_any_date(_text(node.get("endDate")) or "", tz)
        if not name:
            return None
        if start and (end or start) < self.ctx.now:
            return None
        loc = node.get("location")
        loc = loc[0] if isinstance(loc, list) and loc else loc
        venue = address = None
        lat = lng = None
        online = False
        if isinstance(loc, dict):
            if "VirtualLocation" in types_of(loc):
                online = True
            venue = _text(loc.get("name"))
            address = _address(loc.get("address"))
            lat, lng = _geo(loc.get("geo"))
        elif isinstance(loc, str):
            venue = loc
        status = EVENT_STATUS.get(str(node.get("eventStatus", "")).rsplit("/", 1)[-1])
        if str(node.get("eventAttendanceMode", "")).endswith("OnlineEventAttendanceMode"):
            online = True
        offers = _offers(node.get("offers"))
        organiser = node.get("organizer")
        organiser = organiser[0] if isinstance(organiser, list) and organiser else organiser
        org_name = None
        if isinstance(organiser, dict) and "Person" not in types_of(organiser):
            org_name = _text(organiser.get("name"))
        performers = node.get("performer") or []
        performers = performers if isinstance(performers, list) else [performers]
        perf_names = [_text(p) for p in performers if _text(p)]
        description = _text(node.get("description")) or ""
        fields = {
            "title": name,
            "start": start,
            "end": end,
            "venue_name": venue,
            "address": address,
            "lat": lat,
            "lng": lng,
            "ticket_url": offers["offer_url"] or _text(node.get("url")) or page,
            "price_min": offers["price_min"],
            "price_max": offers["price_max"],
            "currency": offers["currency"],
            "is_free": node.get("isAccessibleForFree") in (True, "true", "True"),
            "sold_out": offers["sold_out"],
            "schema_status": status,
            "online": online or status == "online",
            "organiser": org_name,
            "organiser_is_org": bool(org_name),
            "performers": perf_names[:10],
            "age_range": _text(node.get("typicalAgeRange")),
            "schema_types": types,
            "_text": short_text(description),
        }
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=page,
            licence=self.source.licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.EVENT,
            fields=fields,
            evidence={k: f"jsonld:{k}" for k in ("title", "start", "end", "venue_name", "ticket_url", "price_min")},
            flags=text_flags(name, description),
            external_id=_text(node.get("@id")) or stable_id("ld", page, name, start),
        )

    def _place(self, page: str, node: dict[str, Any], types: list[str]) -> RawItem | None:
        name = _text(node.get("name"))
        if not name:
            return None
        lat, lng = _geo(node.get("geo"))
        hours = node.get("openingHours") or []
        hours = hours if isinstance(hours, list) else [hours]
        spec = node.get("openingHoursSpecification") or []
        spec = spec if isinstance(spec, list) else [spec]
        for s in spec:
            if isinstance(s, dict):
                days = s.get("dayOfWeek")
                days = days if isinstance(days, list) else [days]
                days = ",".join(str(d).rsplit("/", 1)[-1][:3] for d in days if d)
                hours.append(f"{days} {s.get('opens', '')}-{s.get('closes', '')}".strip())
        same_as = node.get("sameAs") or []
        same_as = same_as if isinstance(same_as, list) else [same_as]
        instagram = next((u for u in same_as if "instagram.com" in str(u)), None)
        fields = {
            "name": name,
            "schema_types": types,
            "address": _address(node.get("address")),
            "lat": lat,
            "lng": lng,
            "phone": _text(node.get("telephone")),
            "website": _text(node.get("url")) or page,
            "instagram": instagram,
            "hours": [str(h) for h in hours if h],
            "price_level": _text(node.get("priceRange")),
            "cuisine": _text(node.get("servesCuisine")),
            # Links and a booking method, never menu text. Kept on the raw record: the place store has no
            # field for them yet (see the README, "Facts with no field yet").
            "menu_url": safe_link(_url_of(node.get("hasMenu") or node.get("menu"))),
            "booking_url": safe_link(_reserve_url(node)),
            "booking_method": _booking_method(node),
        }
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=page,
            licence=self.source.licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.PLACE,
            fields=fields,
            evidence={k: f"jsonld:{k}" for k in ("name", "address", "lat", "phone", "hours")},
            external_id=_text(node.get("@id")) or stable_id("ldp", page, name),
        )

