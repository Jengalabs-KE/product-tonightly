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

from ..budget import BudgetSpent
from ..fetch import Blocked, ReadRecently, SourceBlocked, is_private_host
from ..models import RawItem
from ..sites import permission_problem
from .jsonld import JsonLdAdapter, extract_jsonld, types_of
from .. import taxonomy

ELSEWHERE = (
    "mombasa", "nyali", "kilifi", "diani", "malindi", "watamu", "lamu", "naivasha", "nakuru", "kisumu", "eldoret",
    "nanyuki", "homa bay", "homabay", "kakamega", "nyeri", "meru", "machakos", "kigali", "kampala", "entebbe",
    "dar es salaam", "zanzibar", "arusha", "cape town", "johannesburg", "durban", "lagos", "accra", "addis ababa",
    "thika", "kiambu", "narok", "maasai mara", "masai mara", "kajiado", "nanyuki", "kericho", "kisii", "migori",
    "kehancha", "bungoma", "embu", "kitale", "naro moru", "voi", "kitui", "garissa", "isiolo", "laikipia", "south coast",
    "north coast", "coast", "mt kenya", "mount kenya", "rwanda", "uganda", "tanzania", "ethiopia", "south africa",
)


def _words(text: str) -> str:
    return " " + re.sub(r"[^a-z0-9]+", " ", text.lower()) + " "


ROADS = ("road", "rd", "street", "st", "avenue", "ave", "house", "mall", "highway", "hwy", "superhighway", "super",
         "bypass", "way", "bus", "stage", "lane", "drive", "towers", "plaza", "centre", "center", "bar", "grill", "lounge",
         "restaurant", "hotel", "club", "cafe")


def _has_word(text: str, names, skip_roads: bool = False) -> bool:
    """A whole-word match. With skip_roads, "Mombasa Road", "Thika Road Mall" or "Uganda House" are
    Nairobi places, not the towns they are named after."""
    w = _words(text)
    for n in names:
        at = w.find(f" {n} ")
        while at >= 0:
            after = w[at + len(n) + 2:].split(" ", 1)[0]
            if not (skip_roads and after in ROADS):
                return True
            at = w.find(f" {n} ", at + 1)
    return False


# Never read, on any ticket site: APIs and the buying path (Mookh's robots.txt disallows them too).
NEVER_PATHS = re.compile(r"^/(?:[^/]+/)*?(?:api|ticket|tickets|checkout|embed)(?:/|$)", re.I)
_VISIBLE_DROP = re.compile(r"<(script|style|head|footer|nav)\b.*?</\1>", re.S | re.I)
_KES_AMOUNT = re.compile(r"\b(?:KES|KSh|Kshs?)\.?\s?(\d{1,3}(?:,\d{3})+|\d{2,6})(?![\d,])", re.I)


_NOT_THIS_EVENT = re.compile(r"related|similar|recommend|also[-_ ]?like|more[-_ ]events|upcoming|trending|carousel|sidebar", re.I)
_NOT_A_TICKET = re.compile(r"sold[ -]?out|minimum spend|min\.? spend|table for|bottle", re.I)
_TICKET_BLOCK = re.compile(r"ticket", re.I)


def _ticket_text(html: str) -> str:
    """The text where this event's ticket prices are: the ticket block (an element whose id or class says
    "ticket") inside <main>, else the <main> area, else the body. Other events' strips ("you may also
    like"), asides, table minimum spends and sold-out tiers are left out."""
    from lxml import html as lh

    try:
        doc = lh.fromstring(html)
    except Exception:  # noqa: BLE001 (unreadable markup: no price rather than a wrong one)
        return ""
    for bad in doc.xpath("//script|//style|//head|//footer|//nav|//aside|//template|//noscript"):
        bad.drop_tree()

    def tag(e) -> str:
        return f"{e.get('id') or ''} {e.get('class') or ''}"

    for e in list(doc.iter()):
        if not isinstance(e.tag, str) or e.getparent() is None:
            continue
        if _NOT_THIS_EVENT.search(tag(e)) or (e.tag in ("li", "tr", "p", "div", "section")
                                              and _NOT_A_TICKET.search(" ".join(e.itertext())[:300])
                                              and not len(e.xpath(".//li|.//tr|.//p|.//div|.//section"))):
            e.drop_tree()
    mains = doc.xpath("//main") or [doc]
    root = mains[0]
    blocks = [e for e in root.iter() if isinstance(e.tag, str) and _TICKET_BLOCK.search(tag(e))
              and not any(_TICKET_BLOCK.search(tag(a)) for a in e.iterancestors() if a is not root)]
    parts = blocks or [root]
    return " ".join(" ".join(b.itertext()) for b in parts)


def _when_ticketsasa(value: str, tz) -> datetime | None:
    for fmt in ("%a %d %b %Y %I:%M %p", "%d %b %Y %I:%M %p", "%a %d %b %Y"):
        try:
            return datetime.strptime(value.strip(), fmt).replace(tzinfo=tz)
        except (ValueError, AttributeError):
            continue
    return None


class TicketingAdapter(JsonLdAdapter):
    name = "ticketing"
    parser_version = "7"  # listing pages through the change checks too (plb26b)

    @property
    def site(self) -> str:
        return str(self.opt.get("site", "")).lower()

    def fetch(self) -> list[RawItem]:
        items: list[RawItem] = []
        pages: list[tuple[str, str | None]] = []
        why = permission_problem("ticketing", self.source.enabled, self.opt)
        if why:  # plan/18 2c: a ticket site is read only after Nilay's recorded yes (D5)
            self.errors.append(f"{self.source.id}: refused, {why}; nothing fetched")
            return items
        for listing in self.opt.get("listing_urls", []):
            try:
                found, links = self.read_listing(listing)
            except SourceBlocked as e:
                self.errors.append(f"{self.source.id}: {e}")
                return items  # the site pushed back: stop this source for tonight
            except Exception as e:  # noqa: BLE001
                self.errors.append(f"{self.source.id}: {e}")
                continue
            items.extend(found)
            pages.extend((u, None) for u in links)
        if self.opt.get("sitemap_url"):
            pages.extend(self.from_sitemap(self.opt["sitemap_url"]))
        limit = int(self.opt.get("max_pages", 150))
        fetched = 0
        left = 0
        for url, lastmod in self._in_turn(pages):
            if fetched >= limit:
                left += 1
                continue
            before = self._fetch_count()
            asked = False
            try:
                items.extend(self.read(url, lambda resp, url=url: self.parse_page(url, resp.text), lastmod=lastmod))
            except SourceBlocked as e:
                self.errors.append(f"{self.source.id}: {e}")
                break  # the site pushed back: stop this source for tonight, never work around it
            except Exception as e:  # noqa: BLE001 (one page must not stop the site)
                self.errors.append(f"{self.source.id}: {e}")
                asked = not isinstance(e, (Blocked, BudgetSpent))
            fetched += max(self._fetch_count() - before, 1 if asked else 0)  # a failed request counts too
        if left:
            self.errors.append(f"{self.source.id}: {left} event pages left for the next run (read in turn)")
        return items

    def read_listing(self, listing: str) -> tuple[list[RawItem], list[str]]:
        """A listing page through the change checks: unchanged (a 304) gives last time's events and event
        links from memory, with no body fetched or parsed; changed gives fresh ones, and the links are kept."""
        seen: dict[str, list[str]] = {}

        def parse(resp) -> list[RawItem]:
            seen["links"] = self.event_links(listing, resp.text)
            return self.parse_page(listing, resp.text, listing_page=True)

        found = self.read(listing, parse)
        if "links" in seen:
            if self.ctx.pages is not None:
                self.ctx.pages.remember_links(self.source.id, listing, seen["links"], self.ctx.now)
            return found, seen["links"]
        return found, (self.ctx.pages.links(listing) if self.ctx.pages is not None else [])

    def _fetch_count(self) -> int:
        pages = self.ctx.pages
        if pages is None:
            return len(getattr(self.ctx.fetcher, "log", [])) or 0
        return pages.counts.get(self.source.id, {}).get("fetched", 0)

    def _in_turn(self, pages: list[tuple[str, str | None]]) -> list[tuple[str, str | None]]:
        """Pages never read first, then the ones read longest ago, so a limit rotates through the site.
        Pages whose sitemap date has not moved cost nothing and do not use up the limit."""
        uniq = list(dict.fromkeys(pages))
        if self.ctx.pages is None:
            return uniq
        from ..pages import url_key

        seen: dict[str, str] = {}
        for url, _ in uniq:
            r = self.ctx.pages.db.execute("select checked_at from discovery_page_state where url_hash = ?",
                                          (url_key(url),)).fetchone()
            if r:
                seen[url] = str(r[0])
        return sorted(uniq, key=lambda p: (p[0] in seen, seen.get(p[0], "")))

    # -------------------------------------------------------------- finding event pages

    def _wanted(self, url: str) -> bool:
        if NEVER_PATHS.search(urlsplit(url).path):
            return False  # our own rule, whatever the site's robots.txt says today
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
        pages = self.ctx.pages
        try:
            resp = self.ctx.fetcher.get(url)
            root = ET.fromstring(resp.text.encode())
        except ReadRecently as e:  # a retry within the hour: the event pages it named then
            kept = pages.links(url) if pages is not None and e.last.answered else []
            if not kept:
                self.errors.append(f"{self.source.id}: sitemap {e}")
            return [(u, None) for u in kept if self._wanted(u)]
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
            if pages is not None:
                pages.remember_links(self.source.id, url, [u for u, _ in out], self.ctx.now)
            return out
        for u in root.findall("s:url", ns):
            loc = u.findtext("s:loc", default="", namespaces=ns).strip()
            lastmod = (u.findtext("s:lastmod", default="", namespaces=ns) or "").strip() or None
            if loc and self._wanted(loc):
                out.append((loc, lastmod))
        if pages is not None:
            pages.remember_links(self.source.id, url, [u for u, _ in out], self.ctx.now)
        return out

    # -------------------------------------------------------------- reading a page by rules

    def parse_page(self, url: str, html: str, listing_page: bool = False) -> list[RawItem]:
        items: list[RawItem] = []
        for node in extract_jsonld(html):
            types = types_of(node)
            if not set(types) & taxonomy.EVENT_TYPES:
                continue
            page = url
            if listing_page:  # a listing's block names its own event page, on the same site
                own = node.get("url")
                if not isinstance(own, str):
                    continue
                own = urljoin(url, own.split("#", 1)[0])
                host = urlsplit(own).hostname or ""
                if urlsplit(own).scheme not in ("http", "https") or is_private_host(host) or host != urlsplit(url).hostname:
                    continue
                page = own
            fixed = self._fix_node(dict(node))
            item = self._event(page, fixed, types)
            if item is None:
                continue
            self._fix_fields(item, node, page)
            if self.site == "ticketsasa" and not listing_page:
                self._ticketsasa_price(item, html)
            items.append(item)
        if not items and not listing_page and self.ctx.extractor is not None:
            items.extend(self.ctx.extractor.read_page(self.source, url, html, self.ctx.now))
        return items

    def _ticketsasa_price(self, item: RawItem, html: str) -> None:
        """Ticketsasa's markup offer is a placeholder, so the price comes from the event page's own visible
        text: every "KES 1,000" / "KSh 1,500" in it gives the lowest and highest ticket price. The
        markup's description (the organiser's words) is not read; amounts outside 50 to 300,000 are ignored."""
        if item.fields.get("price_min") is not None:
            return
        text = _ticket_text(html)
        amounts = []
        for m in _KES_AMOUNT.finditer(text):
            try:
                v = float(m.group(1).replace(",", ""))
            except ValueError:
                continue
            if 50 <= v <= 300_000:
                amounts.append(v)
        if amounts:
            item.fields.update(price_min=min(amounts), price_max=max(amounts), currency="KES")
            item.evidence["price_min"] = "ticketsasa:page text"

    def _fix_node(self, node: dict[str, Any]) -> dict[str, Any]:
        tz = self.ctx.city.tz
        if self.site == "ticketsasa":
            for key in ("startDate", "endDate"):
                v = node.get(key)
                if isinstance(v, str) and not re.match(r"\d{4}-\d{2}-\d{2}", v):
                    d = _when_ticketsasa(v, tz)
                    node[key] = d.isoformat() if d else None
                    if key == "startDate" and d is not None and not re.search(r"\d{1,2}:\d{2}", v):
                        node["_date_only"] = True
            node.pop("organizer", None)  # always empty
            node.pop("offers", None)     # a development-server link and a placeholder price
        elif self.site == "mookh":
            org = node.get("organizer")
            if isinstance(org, dict) and str(org.get("name", "")).strip().lower() == "mookh":
                node.pop("organizer", None)  # the platform, not the organiser
        elif self.site == "quicket":
            offers = node.get("offers")
            offers = offers if isinstance(offers, list) else [offers] if offers else []

            def placeholder(o) -> bool:
                if not isinstance(o, dict) or o.get("priceCurrency"):
                    return False
                try:
                    return float(str(o.get("price") or 0).replace(",", "")) == 0
                except ValueError:
                    return True  # "TBA" and the like: no price given
            # Each offer with no currency and a price of 0 (or no number) means "price not given".
            node["offers"] = [{k: v for k, v in o.items() if k not in ("price", "priceCurrency")} if placeholder(o) else o
                              for o in offers if isinstance(o, dict)]
        return node

    def _fix_fields(self, item: RawItem, node: dict[str, Any], page: str) -> None:
        f = item.fields
        ticket = f.get("ticket_url")
        host = urlsplit(ticket).hostname if isinstance(ticket, str) else None
        if not ticket or not host or is_private_host(host) or host != urlsplit(page).hostname:
            f["ticket_url"] = page  # the public event page is the ticket link
        else:
            f["ticket_url"] = ticket.split("#", 1)[0]
        # Anyone can sell on these sites and every seller is marked "Organization" in the markup, so the
        # markup type proves nothing: the name itself must read as a business, or it is withheld.
        f["organiser_is_org"] = False
        if node.get("_date_only"):
            f["all_day"] = True  # no time given: "time unknown", not midnight
        where = " ".join(str(x) for x in (f.get("venue_name"), f.get("address")) if x)
        city = self.ctx.city
        here = [_words(city.name).strip()] + [_words(a).strip() for a in city.areas]
        in_box = f.get("lat") is not None and f.get("lng") is not None and city.in_bbox(f.get("lat"), f.get("lng"))
        if f.get("lat") is not None and f.get("lng") is not None and not in_box:
            item.flags.add("outside_city")  # only a map point outside the box rejects outright
        elif in_box:
            pass
        else:
            # "Nairobi-Nakuru Highway" names the city only as a road: that is no evidence it is here.
            city_named = _has_word(where, here[:1]) and not re.search(
                rf"{re.escape(here[0])}\s*-\s*\w+", where, re.I)
            town = _has_word(where, ELSEWHERE, skip_roads=True)  # roads and buildings named after towns skipped
            area = _has_word(where, here[1:])
            if town and not city_named and not area:
                item.flags.add("outside_city")  # "Nyali, Mombasa": another town and nothing of Nairobi
            elif town:
                item.flags.add("location_unconfirmed")  # both ("Kasarani" and "Thika"): a person checks
            elif not (city_named or area):
                # These sites list the whole country: no Nairobi word and no map point means a person checks.
                item.flags.add("location_unconfirmed")
        item.evidence["ticket_url"] = f"{self.site}:event page"
