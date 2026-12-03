"""schema.org JSON-LD on public pages: Event, LocalBusiness, Restaurant and friends.

Reads only pages on a seed list, through the polite fetcher (robots.txt, rate
limit, logged out). Parsed by code, no model. Facts only: we keep names, dates,
places, prices and links, never the page's description or images.
"""

from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from typing import Any, Iterable

from .. import taxonomy
from ..models import ItemKind, RawItem, stable_id
from .base import BaseAdapter
from .feeds import _parse_any_date, short_text, text_flags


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


class JsonLdAdapter(BaseAdapter):
    """Options: `seeds_file` (one URL per line, `#` for comments) or `seeds` (list)."""

    name = "jsonld"

    def seeds(self) -> list[str]:
        urls = list(self.opt.get("seeds", []))
        if self.opt.get("seeds_file"):
            p = self.path(self.opt["seeds_file"])
            if p.exists():
                for line in p.read_text().splitlines():
                    line = line.split("#", 1)[0].strip()
                    if line:
                        urls.append(line)
            else:
                self.errors.append(f"{self.source.id}: seed list {p} not found")
        return urls

    def fetch(self) -> list[RawItem]:
        items: list[RawItem] = []
        for url in self.seeds():
            try:
                items.extend(self.read(url, lambda resp, url=url: self.parse_page(url, resp.text)))
            except Exception as e:  # noqa: BLE001
                self.errors.append(f"{self.source.id}: {e}")
        return items

    def parse_page(self, url: str, html: str, rendered: bool = False) -> list[RawItem]:
        """Rules first: schema.org markup. A page with none goes to the model reader when one is set.
        A page on the browser allow-list (empty by default) whose text only appears after its scripts run
        is opened once in the headless browser and read again by the same rules."""
        items: list[RawItem] = []
        browser = self.ctx.browser
        if not rendered and browser is not None and browser.allowed(url) and browser.renderer is not None:
            from ..fetch import Response
            from ..pages import main_text

            if not extract_jsonld(html) and browser.needs_browser(url, Response(url=url, status=200, text=html, final_url=url), main_text(html)):
                return self.parse_page(url, browser.render(url), rendered=True)
        for node in extract_jsonld(html):
            types = types_of(node)
            if set(types) & taxonomy.EVENT_TYPES:
                item = self._event(url, node, types)
            elif set(types) & taxonomy.PLACE_TYPES:
                item = self._place(url, node, types)
            else:
                continue
            if item:
                items.append(item)
        if not items and self.ctx.extractor is not None and self.opt.get("model_fallback", True):
            items.extend(self.ctx.extractor.read_page(self.source, url, html, self.ctx.now))
        return items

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

