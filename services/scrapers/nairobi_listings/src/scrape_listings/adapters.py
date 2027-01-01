"""Readers for the listing sites, by rules only, on top of discovery's own readers.

- KenyaBuzz and Myjiji: schema.org `Event` JSON-LD (discovery's JsonLdAdapter rules), start pages plus event
  pages they link to on the same site.
- Nairobi Now: its RSS feed only (discovery's FeedAdapter rules). A post with no event date goes to a person.

Kept: title, start, end, venue name, address, area, coordinates, price, status and the official event link.
Dropped before anything is stored: organisers and performers (they may be people), authors, handles, photos,
descriptions, phones, emails, @handles and till or paybill numbers. The text fields that are kept are cleaned of
those too, a site's own record ids are stored only as hashes, and page memory keeps no copy of a page or feed.
The opt-out check runs on the full record first, so a takedown by organiser still drops it. No browser: a site that
needs scripts to show its events yields nothing, and the run says so.
"""

from __future__ import annotations

import re
from dataclasses import replace
from typing import Any
from urllib.parse import urlsplit

from discovery.adapters import REGISTRY
from discovery.adapters.base import CollectResult
from discovery.adapters.feeds import FeedAdapter
from discovery.adapters.jsonld import JsonLdAdapter, extract_jsonld
from discovery.fetch import FetchError, Response, is_social_host
from discovery.models import RawItem, stable_id
from discovery.pages import PageState, PageStates
from discovery.privacy import safe_link, scrub, ticket_link

from .config import SiteConfig
from .crawl import crawl, event_links
from .fetching import SiteFetcher, SiteStopped

KEEP_FIELDS = {
    "title", "start", "end", "all_day", "venue_name", "address", "area", "lat", "lng",
    "price_min", "price_max", "currency", "is_free", "sold_out", "schema_status", "ical_status",
    "online", "location_hidden", "ticket_url",
    # `_text` is read by discovery's cleaner for price and safety signals only and never stored; it is already
    # scrubbed of phones and emails (feeds.short_text).
    "_text",
}


TEXT_FIELDS = ("title", "venue_name", "address", "area", "currency", "schema_status", "ical_status")

_HANDLE = re.compile(r"(?<![\w.])@[A-Za-z0-9_][A-Za-z0-9_.]{1,29}")
_PAY_NUMBER = re.compile(
    r"\b(?:till|pay\s*bill|buy\s*goods|pochi(?:\s+la\s+biashara)?|m-?pesa|lipa(?:\s+na\s+m-?pesa)?)\b"
    r"[^\d\n]{0,20}\d{4,10}", re.IGNORECASE)
_HASHED_ID = re.compile(r"ls_[0-9a-f]{12}")


def clean_text(value: Any) -> Any:
    """A kept text value without phones, emails, @handles or till and paybill numbers. None if nothing is left."""
    if not isinstance(value, str):
        return value
    out = _PAY_NUMBER.sub("", _HANDLE.sub("", scrub(value) or ""))
    return re.sub(r"\s{2,}", " ", out).strip(" |,-:") or None


def official_link(url: Any) -> str | None:
    """The organiser's or site's event page, or None: never a social profile, WhatsApp, phone, email, shortened
    or link-in-bio link, or a link that carries a phone or till number."""
    link = ticket_link(url if isinstance(url, str) else None)
    if not link or is_social_host(urlsplit(link).hostname or ""):
        return None
    return link


def facts_only(raw: RawItem) -> RawItem:
    f = {k: v for k, v in raw.fields.items() if k in KEEP_FIELDS}
    for k in TEXT_FIELDS:
        if k in f:
            f[k] = clean_text(f[k])
    f["ticket_url"] = official_link(f.get("ticket_url"))
    f["organiser"] = None
    f["performers"] = []
    raw.fields = f
    raw.evidence = {k: clean_text(v) for k, v in raw.evidence.items() if k in KEEP_FIELDS}
    # A site's record id (a JSON-LD @id, a feed guid) is its own text and may hold a name: only a hash is stored.
    if raw.external_id and not _HASHED_ID.fullmatch(raw.external_id):
        raw.external_id = stable_id("ls", raw.external_id)
    return raw


class FactsOnlyPages(PageStates):
    """Discovery's page memory without page bodies: it would otherwise keep a feed's text, post bodies and the
    names in them. An unchanged page is replayed from the cleaned records instead."""

    def __init__(self, inner: PageStates):
        self.db, self.write, self.extractor = inner.db, inner.write, None
        self.counts = inner.counts  # the run report reads these from discovery's own object

    def save(self, st: PageState, now, changed: bool, asked: bool = True) -> None:
        st.body = None
        super().save(st, now, changed, asked)


class _ListingMixin:
    """Crawlee run loop over the site's gated fetcher. Expects `self.ctx.fetcher` to be a SiteFetcher."""

    site: SiteConfig

    def _crawl(self, parse) -> list[RawItem]:
        fetcher: SiteFetcher = self.ctx.fetcher  # type: ignore[attr-defined]
        items: list[RawItem] = []
        if self.ctx.pages is not None:  # type: ignore[attr-defined]
            self.ctx = replace(self.ctx, pages=FactsOnlyPages(self.ctx.pages))  # type: ignore[attr-defined]

        def handle(url: str) -> list[str]:
            try:
                resp_holder: dict[str, Response] = {}

                def keep(resp: Response) -> list[RawItem]:
                    # Strip to facts here, before discovery's page memory keeps the parsed records. An organiser
                    # opt-out is checked first, while the organiser is still known; the other opt-outs run in
                    # collect() as for every adapter.
                    resp_holder["r"] = resp
                    out = []
                    for raw in parse(url, resp):
                        if self.ctx.optout.organiser_blocked(raw.fields.get("organiser")):  # type: ignore[attr-defined]
                            self.dropped.append((clean_text(raw.fields.get("title")) or url, "opted-out organiser"))
                            continue
                        raw = facts_only(raw)
                        if not raw.fields.get("title"):
                            self.dropped.append((url, "no title left once personal details were removed"))
                            continue
                        out.append(raw)
                    return out

                items.extend(self.read(url, keep))  # type: ignore[attr-defined]
            except SiteStopped as e:
                self.errors.append(f"{self.source.id}: stopped: {e}")  # type: ignore[attr-defined]
                return []
            except FetchError as e:
                self.errors.append(f"{self.source.id}: {e}")  # type: ignore[attr-defined]
                return []
            except Exception as e:  # noqa: BLE001 (one bad page must not stop the run)
                # The type only: an error's text can quote the page, and the run report is logged.
                self.errors.append(f"{self.source.id}: {url}: could not be read ({type(e).__name__})")  # type: ignore[attr-defined]
                return []
            resp = resp_holder.get("r")
            if resp is None or url not in self.site.start_urls:
                return []
            links = event_links(url, resp.text, self.site.follow, self.site.host_allowed)
            return [u for u in links if safe_link(u)]  # an address that carries a phone number is not opened or kept

        timeout = self.site.gap_seconds + fetcher.polite.timeout + 30
        crawl(list(self.site.start_urls), handle, max_requests=self.site.max_requests, handler_timeout_s=timeout,
              is_stopped=lambda: bool(fetcher.stopped))
        return items

    dropped: list[tuple[str, str]]

    def collect(self) -> CollectResult:
        self.dropped = []
        res = super().collect()  # type: ignore[misc]  (the usual opt-out check)
        res.items = [facts_only(r) for r in res.items]  # already stripped; kept as a second guard
        res.dropped.extend(self.dropped)
        return res


class ListingJsonLdAdapter(_ListingMixin, JsonLdAdapter):
    name = "listing_jsonld"
    parser_version = "1"

    def __init__(self, source, ctx):
        super().__init__(source, ctx)
        self.site: SiteConfig = source.options["site"]

    def fetch(self) -> list[RawItem]:
        def parse(url: str, resp: Response) -> list[RawItem]:
            found = self.parse_page(url, resp.text)
            scripted = "<script" in resp.text.lower() and not extract_jsonld(resp.text)
            if not found and scripted and url in self.site.start_urls:
                self.errors.append(f"{self.source.id}: {url} has no schema.org markup; it may need scripts to show "
                                   "its events. No browser is used: nothing read from it")
            return [r for r in found if r.kind == "event"]

        return self._crawl(parse)


class ListingFeedAdapter(_ListingMixin, FeedAdapter):
    name = "listing_rss"
    default_licence = "public-feed-facts"

    def __init__(self, source, ctx):
        super().__init__(source, ctx)
        self.site: SiteConfig = source.options["site"]

    def fetch(self) -> list[RawItem]:
        def parse(url: str, resp: Response) -> list[RawItem]:
            out = self.parse_feed(url, resp.text)
            for r in out:
                if r.fields.get("start") is None:
                    # A post with no event date is a lead for a person, never published by itself.
                    r.flags |= {"social_lead", "date_missing"}
            return out

        return self._crawl(parse)


ADAPTERS = {"jsonld": ListingJsonLdAdapter, "rss": ListingFeedAdapter}


def register() -> None:
    """Add this job's readers to discovery's adapter registry (from this package; discovery is not changed)."""
    for cls in ADAPTERS.values():
        REGISTRY.setdefault(cls.name, cls)
