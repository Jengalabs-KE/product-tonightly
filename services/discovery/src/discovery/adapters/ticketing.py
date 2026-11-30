"""Ticketing and listing sites, read by rules (plan/10 sections 3 and 6): Ticketsasa, Mookh, Quicket.

Each site publishes schema.org Event markup on its public pages; each has its own quirks, fixed here
so no model is needed. robots.txt was read on 30 Nov 2026 and is read again on every run by the
fetcher; anything it disallows (Mookh's /api/, /ticket/, /checkout/, /embed/ ...) is never fetched.

  ticketsasa  event links from the public /events page; one event page each. Dates are written
              "Fri 11 Dec 2026 07:30 PM" (Nairobi time). The offer link points at the site's own
              development server and the price is 0 for every event: both are ignored.
  mookh       event pages from the public sitemap (no listing page in plain HTML). The organiser is
              always "MOOKH" (the platform), so it is dropped.
  quicket     the public Kenya listing carries one Event block per event; event pages are not needed.
              A price of 0 with no currency means "not given", not free.

Options: `site`, `listing_urls`, `sitemap_url`, `include` and `exclude` (regular expressions for event
URLs), `max_pages` (event pages read per run, default 150). Every event page goes through change
detection (pages.py), so an unchanged page is not parsed again.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Any
from urllib.parse import urljoin, urlsplit

from ..fetch import is_private_host
from ..models import RawItem
from .jsonld import JsonLdAdapter, extract_jsonld, types_of
from .. import taxonomy

ELSEWHERE = (
    "mombasa", "nyali", "kilifi", "diani", "malindi", "watamu", "lamu", "naivasha", "nakuru", "kisumu", "eldoret",
    "nanyuki", "homa bay", "homabay", "kakamega", "nyeri", "meru", "machakos", "kigali", "kampala", "entebbe",
    "dar es salaam", "zanzibar", "arusha", "cape town", "johannesburg", "durban", "lagos", "accra", "addis ababa",
)


def _when_ticketsasa(value: str, tz) -> datetime | None:
    for fmt in ("%a %d %b %Y %I:%M %p", "%d %b %Y %I:%M %p", "%a %d %b %Y"):
        try:
            return datetime.strptime(value.strip(), fmt).replace(tzinfo=tz)
        except (ValueError, AttributeError):
            continue
    return None


class TicketingAdapter(JsonLdAdapter):
    name = "ticketing"

    @property
    def site(self) -> str:
        return str(self.opt.get("site", "")).lower()

    def fetch(self) -> list[RawItem]:
        items: list[RawItem] = []
        pages: list[tuple[str, str | None]] = []
        for listing in self.opt.get("listing_urls", []):
            try:
                resp = self.ctx.fetcher.get(listing)
            except Exception as e:  # noqa: BLE001
                self.errors.append(f"{self.source.id}: {e}")
                continue
            items.extend(self.parse_page(listing, resp.text, listing_page=True))
            pages.extend((u, None) for u in self.event_links(listing, resp.text))
        if self.opt.get("sitemap_url"):
            pages.extend(self.from_sitemap(self.opt["sitemap_url"]))
        seen: set[str] = set()
        limit = int(self.opt.get("max_pages", 150))
        for url, lastmod in pages:
            if url in seen:
                continue
            seen.add(url)
            if len(seen) > limit:
                self.errors.append(f"{self.source.id}: {len(pages) - limit} more event pages left for the next run")
                break
            try:
                items.extend(self.read(url, lambda resp, url=url: self.parse_page(url, resp.text), lastmod=lastmod))
            except Exception as e:  # noqa: BLE001 (one page must not stop the site)
                self.errors.append(f"{self.source.id}: {e}")
        return items

    # -------------------------------------------------------------- finding event pages

    def _wanted(self, url: str) -> bool:
        inc, exc = self.opt.get("include"), self.opt.get("exclude")
        if inc and not re.search(inc, url):
            return False
        return not (exc and re.search(exc, url))

    def event_links(self, base: str, html: str) -> list[str]:
        host = urlsplit(base).hostname
        out = []
        for href in re.findall(r'href="([^"#]+)"', html):
            url = urljoin(base, href)
            if urlsplit(url).hostname == host and url.rstrip("/") != base.rstrip("/") and self._wanted(url):
                out.append(url)
        return list(dict.fromkeys(out))

    def from_sitemap(self, url: str, depth: int = 0) -> list[tuple[str, str | None]]:
        """(page, lastmod) from a sitemap or sitemap index; only pages the include rule wants."""
        try:
            resp = self.ctx.fetcher.get(url)
            root = ET.fromstring(resp.text.encode())
        except Exception as e:  # noqa: BLE001
            self.errors.append(f"{self.source.id}: sitemap {url}: {e}")
            return []
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        out: list[tuple[str, str | None]] = []
        if root.tag.endswith("sitemapindex") and depth < 2:
            for sm in root.findall("s:sitemap", ns):
                loc = sm.findtext("s:loc", default="", namespaces=ns).strip()
                if loc:
                    out.extend(self.from_sitemap(loc, depth + 1))
            return out
        for u in root.findall("s:url", ns):
            loc = u.findtext("s:loc", default="", namespaces=ns).strip()
            lastmod = (u.findtext("s:lastmod", default="", namespaces=ns) or "").strip() or None
            if loc and self._wanted(loc):
                out.append((loc, lastmod))
        return out

    # -------------------------------------------------------------- reading a page by rules

    def parse_page(self, url: str, html: str, listing_page: bool = False) -> list[RawItem]:
        items: list[RawItem] = []
        for node in extract_jsonld(html):
            types = types_of(node)
            if not set(types) & taxonomy.EVENT_TYPES:
                continue
            page = url
            if listing_page:  # a listing's block names its own event page
                own = node.get("url")
                if not (isinstance(own, str) and own.startswith("http")):
                    continue
                page = own.split("#", 1)[0]
            fixed = self._fix_node(dict(node))
            item = self._event(page, fixed, types)
            if item is None:
                continue
            self._fix_fields(item, node, page)
            items.append(item)
        if not items and not listing_page and self.ctx.extractor is not None:
            items.extend(self.ctx.extractor.read_page(self.source, url, html, self.ctx.now))
        return items

    def _fix_node(self, node: dict[str, Any]) -> dict[str, Any]:
        tz = self.ctx.city.tz
        if self.site == "ticketsasa":
            for key in ("startDate", "endDate"):
                v = node.get(key)
                if isinstance(v, str) and not re.match(r"\d{4}-\d{2}-\d{2}", v):
                    d = _when_ticketsasa(v, tz)
                    node[key] = d.isoformat() if d else None
            node.pop("organizer", None)  # always empty
            node.pop("offers", None)     # a development-server link and a placeholder price
        elif self.site == "mookh":
            org = node.get("organizer")
            if isinstance(org, dict) and str(org.get("name", "")).strip().lower() == "mookh":
                node.pop("organizer", None)  # the platform, not the organiser
        elif self.site == "quicket":
            offers = node.get("offers")
            offers = offers if isinstance(offers, list) else [offers] if offers else []
            if offers and all(isinstance(o, dict) and not o.get("priceCurrency") and float(o.get("price") or 0) == 0
                              for o in offers):
                node["offers"] = [{k: v for k, v in o.items() if k not in ("price", "priceCurrency")} for o in offers]
        return node

    def _fix_fields(self, item: RawItem, node: dict[str, Any], page: str) -> None:
        f = item.fields
        ticket = f.get("ticket_url")
        host = urlsplit(ticket).hostname if isinstance(ticket, str) else None
        if not ticket or not host or is_private_host(host) or host != urlsplit(page).hostname:
            f["ticket_url"] = page  # the public event page is the ticket link
        else:
            f["ticket_url"] = ticket.split("#", 1)[0]
        where = " ".join(str(x) for x in (f.get("venue_name"), f.get("address")) if x).lower()
        city = self.ctx.city
        here = [city.name.lower()] + [a.lower() for a in city.areas]
        if where and any(w in where for w in ELSEWHERE) and not any(h in where for h in here):
            item.flags.add("outside_city")
        item.evidence["ticket_url"] = f"{self.site}:event page"
