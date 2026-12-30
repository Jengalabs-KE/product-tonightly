"""Venues' own event pages (plan/19 P2 items 2.5 and 2.6; DECISIONS 46).

A seed list names one venue's own public event page per line, with the date its robots.txt and terms
were read and the verdict. Only a line whose verdict is exactly "allowed" is ever fetched.

Crawlee for Python runs the queue: one page at a time, no retries, no session pool, no proxy, in-memory
storage. Crawlee never fetches anything itself. Every request goes through our `PoliteFetcher`
(`ctx.fetcher`), so robots.txt (RFC 9309, unreadable means nothing), the 5 s gap per host, Crawl-delay,
opt-outs, held and private hosts and block-stops all apply. Crawlee is not a dependency of discovery (it
pulls in an impersonation client): `services/scrapers/venue-events` installs it. Crawlee is handed an HTTP client that refuses
every call, its own robots.txt reader is off, and its public-suffix list is pinned to the bundled copy so
it never downloads one.

Extraction is by rules only: schema.org JSON-LD, iCal and RSS, with the parsers we already have. No model.
From a seed page we follow only links on the same host that look like event pages or feeds, up to a page
cap. Records keep facts and links only: title, start, end, venue, price, the event or ticket page. Never a
person organiser, performers, phone numbers, emails or images.
"""

from __future__ import annotations

import asyncio
import re
import uuid
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, timedelta
from html.parser import HTMLParser
from importlib.util import find_spec
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urljoin, urlsplit, urlunsplit

from .. import privacy, taxonomy
from ..fetch import Blocked, FetchError, ReadRecently, SourceBlocked, _login_path, is_social_host
from ..models import ItemKind, RawItem
from ..pages import dated, read_time
from .base import BaseAdapter
from .feeds import FeedAdapter
from .jsonld import JsonLdAdapter, extract_jsonld, types_of

ALLOWED = "allowed"
DEFAULT_EVENT_LINK = r"(?i)/(events?|whats-?on|what-s-on|calendar|shows?|gigs?|programme|program|tickets?|agenda)(/|$|\?)"
FEED_LINK = re.compile(r"(?i)(\.ics$|[?&](ical|outlook-ical)=1|/feed/?$|\.rss$|/rss/?$|\.atom$)")
# Facts we keep from any parser. Everything else (performers, descriptions, images) is dropped here.
KEEP_FIELDS = (
    "title", "start", "end", "all_day", "venue_name", "address", "lat", "lng", "price_min", "price_max",
    "currency", "is_free", "sold_out", "schema_status", "ical_status", "online", "location_hidden",
    "series_id", "schema_types", "source_categories", "age_range",
)


@dataclass
class Seed:
    """One venue's own event page, as cleared by a person."""

    url: str
    venue: str
    checked: date | None
    verdict: str
    link_pattern: str = ""
    line: int = 0

    @property
    def host(self) -> str:
        return _bare_host(self.url)


def _bare_host(url: str) -> str:
    return (urlsplit(url).hostname or "").lower().rstrip(".").removeprefix("www.")


def parse_seed_line(line: str, number: int = 0) -> Seed | None:
    """`url | venue name | checked YYYY-MM-DD | verdict [| links=<regex>]`. Comments start with `#`."""
    text = line.strip()
    if not text or text.startswith("#"):
        return None
    parts = [p.strip() for p in text.split("|")]
    url = parts[0] if parts else ""
    venue = parts[1] if len(parts) > 1 else ""
    checked = None
    if len(parts) > 2:
        m = re.fullmatch(r"(?:checked\s+)?(\d{4}-\d{2}-\d{2})", parts[2], re.I)
        if m:
            try:
                checked = date.fromisoformat(m.group(1))
            except ValueError:
                checked = None
    verdict = parts[3].lower() if len(parts) > 3 else ""
    pattern = ""
    for extra in parts[4:]:
        if extra.startswith("links="):
            pattern = extra[len("links="):].strip()
    return Seed(url=url, venue=venue, checked=checked, verdict=verdict, link_pattern=pattern, line=number)


def read_seed_lines(opt: dict, path: Callable[[str], Path], on_error: Callable[[str], None] | None = None,
                    source_id: str = "venue_events") -> list[Seed]:
    """Every seed line of a source: its `seeds_file` (resolved by `path`) and its inline `seeds`."""
    raw: list[Seed] = []
    if opt.get("seeds_file"):
        p = path(opt["seeds_file"])
        if not p.exists():
            if on_error:
                on_error(f"{source_id}: seed list {p} not found")
        else:
            for i, line in enumerate(p.read_text().splitlines(), 1):
                s = parse_seed_line(line, i)
                if s is not None:
                    raw.append(s)
    for i, line in enumerate(opt.get("seeds") or [], 1):
        s = parse_seed_line(str(line), -i)
        if s is not None:
            raw.append(s)
    return raw


def _seed_host(s: Seed) -> str:
    try:
        parts = urlsplit(s.url) if s.url else None
    except ValueError:
        return ""
    if parts is None or parts.scheme not in ("http", "https") or not parts.hostname:
        return ""
    return _bare_host(s.url)


def classify_seeds(raw: list[Seed], today: date, max_age: int) -> tuple[list[Seed], list[tuple[str, str]]]:
    """(seeds that may be fetched, [(line, why not)] for the rest). A host with any line that is not
    cleared is not fetched at all, even if another line for it says `allowed`: the stricter rule wins."""
    ok: list[Seed] = []
    skipped: list[tuple[str, str]] = []
    for s in raw:
        why = None
        if not _seed_host(s):
            why = "not an http(s) page address"
        elif not s.venue:
            why = "no venue name"
        elif s.verdict != ALLOWED:
            why = f"verdict is {s.verdict or 'missing'!r}, not 'allowed'"
        elif s.checked is None:
            why = "no date for the robots.txt and terms check"
        elif s.checked > today:
            why = "check date is in the future"
        elif (today - s.checked).days > max_age:
            why = f"robots.txt and terms were checked more than {max_age} days ago; check again"
        if why:
            skipped.append((s.url or f"line {s.line}", why))
        else:
            ok.append(s)
    cleared = {id(s) for s in ok}
    denied = {h for h in (_seed_host(s) for s in raw if id(s) not in cleared) if h}
    for s in [s for s in ok if s.host in denied]:
        ok.remove(s)
        skipped.append((s.url, "another line for this host is not cleared; the stricter line wins"))
    return ok, skipped


def denied_seed_hosts(opt: dict, data_dir: Path, today: date) -> set[str]:
    """Hosts of seed lines that are not cleared (refused, ask-founder, stale, undated, ...). Nothing may
    fetch them, by any path: CityConfig.held_hosts() adds them to every fetcher's never-fetch set."""
    def path(v: str) -> Path:
        p = Path(v)
        return p if p.is_absolute() else data_dir / p

    raw = read_seed_lines(opt, path)
    ok, _ = classify_seeds(raw, today, int(opt.get("verdict_max_age_days", 365)))
    cleared = {id(s) for s in ok}
    return {h for h in (_seed_host(s) for s in raw if id(s) not in cleared) if h}


@contextmanager
def only_host(fetcher: Any, host: str):
    """While inside, the fetcher follows no redirect (nor robots.txt redirect) off `host` (www. ignored).
    A fetcher without the feature (a test double) is used as it is."""
    scope = getattr(fetcher, "only_host", None)
    if scope is None:
        yield
        return
    with scope(host):
        yield


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.hrefs: list[str] = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a" and a.get("href"):
            self.hrefs.append(a["href"])
        elif tag == "link" and a.get("href") and (a.get("rel") or "").lower() == "alternate" and (
                (a.get("type") or "").lower() in ("text/calendar", "application/rss+xml", "application/atom+xml")):
            self.hrefs.append(a["href"])


def same_host_event_links(page_url: str, html: str, seed: Seed, pattern: str, limit: int) -> list[str]:
    """Links on the seed's own host that look like an event page or a calendar feed. No social or login
    pages, no fragments, no repeats, at most `limit`."""
    p = _Links()
    try:
        p.feed(html)
    except Exception:  # noqa: BLE001 (broken markup: no links)
        return []
    rx = re.compile(pattern or DEFAULT_EVENT_LINK)
    out: list[str] = []
    seen = {seed.url.rstrip("/"), page_url.rstrip("/")}
    for href in p.hrefs:
        try:
            u = urljoin(page_url, href.strip())
            parts = urlsplit(u)
        except ValueError:
            continue
        if parts.scheme not in ("http", "https") or not parts.hostname:
            continue
        if _bare_host(u) != seed.host or is_social_host(parts.hostname) or _login_path(parts.path):
            continue
        u = urlunsplit((parts.scheme, parts.netloc, parts.path, parts.query, ""))
        if u.rstrip("/") in seen:
            continue
        target = parts.path + ("?" + parts.query if parts.query else "")
        if not (rx.search(target) or FEED_LINK.search(target)):
            continue
        seen.add(u.rstrip("/"))
        out.append(u)
        if len(out) >= limit:
            break
    return out


def _crawlee_offline() -> None:
    """Make sure Crawlee never reaches the network on its own: its public-suffix list (used only for the
    'same-domain' strategy, which we never use) is pinned to the copy bundled with the package."""
    from crawlee._utils import public_suffix as ps

    lst = ps.public_suffix_list
    if "_rules" not in lst.__dict__:
        lst.__dict__["_rules"] = ps.PublicSuffixList._parse_rules(ps.PUBLIC_SUFFIX_LIST_SNAPSHOT.read_text(encoding="utf-8"))


def _refusing_http_client():
    """A Crawlee HTTP client that refuses every call. Passed to the crawler so Crawlee never builds its own
    client (which impersonates a browser) and can never fetch a page: our fetcher does all fetching."""
    from crawlee.http_clients import HttpClient

    class NoFetchHttpClient(HttpClient):
        def __init__(self) -> None:
            super().__init__(persist_cookies_per_session=False)

        async def crawl(self, *a, **k):
            raise RuntimeError("Crawlee may not fetch: every request goes through PoliteFetcher")

        async def send_request(self, *a, **k):
            raise RuntimeError("Crawlee may not fetch: every request goes through PoliteFetcher")

        def stream(self, *a, **k):
            raise RuntimeError("Crawlee may not fetch: every request goes through PoliteFetcher")

        async def cleanup(self) -> None:
            return None

    return NoFetchHttpClient()


class VenueEventsAdapter(BaseAdapter):
    """Options: `seeds_file`, `max_pages` (whole run), `max_pages_per_venue` (seed page included),
    `verdict_max_age_days` (a clearance older than this is not used; default 365)."""

    name = "venue_events"
    parser_version = "1"

    def __init__(self, source, ctx):
        super().__init__(source, ctx)
        self.skipped: list[tuple[str, str]] = []  # (seed line, why it was not fetched)
        self.crawler: Any = None  # the last Crawlee crawler, kept for tests
        self.stopped_hosts: set[str] = set()
        self._feeds = FeedAdapter(source, ctx)
        self._ld = JsonLdAdapter(source, ctx)

    # ------------------------------------------------------------------ seeds

    def seeds(self) -> list[Seed]:
        """Seeds that may be fetched. Every other line is recorded in `skipped` with the reason."""
        raw = read_seed_lines(self.opt, self.path, self.errors.append, self.source.id)
        ok, skipped = classify_seeds(raw, self.ctx.now.date(), int(self.opt.get("verdict_max_age_days", 365)))
        self.skipped.extend(skipped)
        return ok

    # ------------------------------------------------------------------ crawl

    def fetch(self) -> list[RawItem]:
        seeds = self.seeds()
        if not seeds:
            return []
        if find_spec("crawlee") is None:
            self.errors.append(f"{self.source.id}: Crawlee is not installed here, nothing was fetched; "
                               "run this source from services/scrapers/venue-events")
            return []
        return asyncio.run(self._crawl(seeds))

    async def _crawl(self, seeds: list[Seed]) -> list[RawItem]:
        from crawlee import ConcurrencySettings, Request
        from crawlee.configuration import Configuration
        from crawlee.crawlers import BasicCrawler
        from crawlee.events import LocalEventManager
        from crawlee.storage_clients import MemoryStorageClient
        from crawlee.storages import RequestQueue

        _crawlee_offline()
        max_pages = max(1, int(self.opt.get("max_pages", 60)))
        per_venue = max(1, int(self.opt.get("max_pages_per_venue", 10)))
        items: list[RawItem] = []
        meta: dict[str, tuple[Seed, int]] = {}
        for s in seeds:
            meta.setdefault(s.url, (s, 0))

        config, storage = Configuration(), MemoryStorageClient()  # in memory: nothing written to disk
        # A queue of its own for this run, dropped afterwards, so no run inherits another's handled pages.
        queue = await RequestQueue.open(alias=f"venue-events-{uuid.uuid4().hex}", configuration=config,
                                        storage_client=storage)
        crawler = BasicCrawler(
            configuration=config,
            storage_client=storage,
            event_manager=LocalEventManager(),
            request_manager=queue,
            http_client=_refusing_http_client(),
            use_session_pool=False,
            max_request_retries=0,
            retry_on_blocked=False,
            respect_robots_txt_file=False,  # our fetcher reads robots.txt, by RFC 9309, with Crawl-delay
            max_requests_per_crawl=max_pages,
            max_crawl_depth=1,
            max_session_rotations=0,
            concurrency_settings=ConcurrencySettings(min_concurrency=1, max_concurrency=1, desired_concurrency=1,
                                                     max_tasks_per_minute=60),
            request_handler_timeout=timedelta(minutes=10),
            configure_logging=False,
        )
        self.crawler = crawler
        stop = {"now": False}

        @crawler.router.default_handler
        async def handle(context) -> None:
            url = context.request.url
            seed, depth = meta.get(url, (None, 1))
            if seed is None or stop["now"]:
                return
            if seed.host in self.stopped_hosts:
                return  # the host pushed back earlier in this run: nothing more is asked of it
            try:
                if depth == 0:
                    pages = self.ctx.pages
                    try:
                        with only_host(self.ctx.fetcher, seed.host):  # no redirect hop off the venue's host
                            resp = self.ctx.fetcher.get(url)  # the seed: always asked for, its links are needed
                    except ReadRecently as e:  # a retry within the hour: the event pages it named then
                        links = pages.links(url) if pages is not None and e.last.answered else []
                        if not links:
                            raise
                    else:
                        page = resp.final_url or url
                        if _bare_host(page) != seed.host:
                            self.skipped.append((url, f"redirected to another host ({_bare_host(page)}) that was not cleared"))
                            return
                        items.extend(dated(self._parse(page, resp.text, resp.content_type, seed), read_time(resp, self.ctx.now)))
                        links = same_host_event_links(page, resp.text, seed, seed.link_pattern, per_venue - 1)
                        if pages is not None:
                            pages.remember_links(self.source.id, url, links, self.ctx.now)
                    new = [u for u in links if u not in meta]
                    for u in new:
                        meta[u] = (seed, 1)
                    if new:
                        await context.add_requests(new, strategy="same-hostname")
                else:
                    with only_host(self.ctx.fetcher, seed.host):
                        items.extend(self.read(url, lambda r, url=url: self._parse(r.final_url or url, r.text, r.content_type, seed)))
            except SourceBlocked as e:
                self.stopped_hosts.add(seed.host)
                self.errors.append(f"{self.source.id}: {seed.venue}: stopped for this host ({e})")
            except Blocked as e:
                self.errors.append(f"{self.source.id}: {seed.venue}: not fetched ({e})")
            except FetchError as e:
                if type(e).__name__ == "BudgetSpent":
                    stop["now"] = True
                    self.errors.append(f"{self.source.id}: budget spent; stopped ({e})")
                    return
                self.errors.append(f"{self.source.id}: {seed.venue}: {e}")
            except Exception as e:  # noqa: BLE001 (one bad page must not stop the others)
                self.errors.append(f"{self.source.id}: {seed.venue}: {url}: {type(e).__name__}: {e}")

        try:
            await crawler.run([Request.from_url(s.url) for s in seeds])
        finally:
            await queue.drop()
        return items

    # ------------------------------------------------------------------ parse

    def _parse(self, page: str, text: str, content_type: str, seed: Seed) -> list[RawItem]:
        if _bare_host(page) != seed.host:
            self.skipped.append((page, "on another host than the cleared venue page; not read"))
            return []
        body =(text or "").lstrip("﻿ \r\n\t")
        if body.startswith("BEGIN:VCALENDAR") or (body.startswith("<") and re.search(r"<(rss|feed|rdf:RDF)\b", body[:2000])):
            found = self._feeds.parse_feed(page, body)
            self.errors.extend(self._feeds.errors)
            self._feeds.errors.clear()
        else:
            found = []
            for node in extract_jsonld(text or ""):
                types = types_of(node)
                if set(types) & taxonomy.EVENT_TYPES:
                    it = self._ld._event(page, node, types)
                    if it is not None:
                        found.append(it)
        return [self._clean(it, page, seed) for it in found if it.kind == ItemKind.EVENT]

    def _clean(self, raw: RawItem, page: str, seed: Seed) -> RawItem:
        """Facts and links only, with provenance. No person, phone, email or image."""
        f = raw.fields
        kept: dict[str, Any] = {k: f.get(k) for k in KEEP_FIELDS if f.get(k) not in (None, "", [])}
        for k in ("title", "venue_name", "address"):
            if kept.get(k):
                kept[k] = privacy.scrub(str(kept[k]))
        kept["venue_name"] = kept.get("venue_name") or seed.venue
        flags = set(raw.flags)
        ticket = f.get("ticket_url")
        safe = privacy.safe_link(ticket) if ticket else None
        if ticket and not safe:
            flags.add("payment_route_dropped")  # a phone number, M-Pesa till or chat link is not a ticket page
        if safe and _bare_host(safe) != seed.host and _bare_host(safe) != _bare_host(page):
            kept["ticket_url"] = safe  # the organiser's ticket page, as the venue links it
        else:
            kept["ticket_url"] = safe or page
        kept["event_url"] = page
        org = f.get("organiser")
        if org and (f.get("organiser_is_org") or privacy.looks_like_organisation(org)):
            kept["organiser"] = privacy.scrub(org)
            kept["organiser_is_org"] = True
        kept["_text"] = privacy.scrub(f.get("_text") or "") or ""  # detection only; the normaliser never stores it
        evidence = {k: v for k, v in raw.evidence.items() if k in kept}
        evidence["event_url"] = "venue's own page"
        evidence["seed"] = seed.url
        return RawItem(
            source=self.source.id,
            source_type=self.source.source_type,
            url=page,
            licence=self.source.licence,
            fetched_at=self.ctx.now,
            kind=ItemKind.EVENT,
            fields=kept,
            evidence=evidence,
            flags=flags,
            external_id=raw.external_id,
        )
