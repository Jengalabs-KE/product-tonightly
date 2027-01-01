"""Crawlee as the queue and run loop only. Every request goes through discovery's PoliteFetcher.

Crawlee for Python is unsafe by default (its robots check reads only the `*` group and fails open, it sends
browser fingerprints, impersonates Firefox, retries around bot blocks and rotates sessions). So:
- `crawlee_settings()` is the one place that holds its settings: no proxy, no session pool, no block retries,
  no retries at all, its own robots check off (the fetcher's RFC 9309 check is the one that counts),
  one request at a time, in-memory storage only;
- its HTTP client is `RefusingHttpClient`, which fails on any use, so Crawlee cannot send a request itself;
- the handler calls the PoliteFetcher (honest user agent, robots.txt, the gap between requests, opt-outs,
  stop on 401, 403, 429, bot check or login redirect) and stops the whole run on any block.
"""

from __future__ import annotations

import asyncio
import re
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any
from urllib.parse import urljoin, urlsplit

from crawlee import ConcurrencySettings, Request
from crawlee.crawlers import BasicCrawler, BasicCrawlingContext
from crawlee.http_clients import HttpClient
from crawlee.storage_clients import MemoryStorageClient
from crawlee.storages import RequestQueue
from discovery.fetch import Blocked, FetchError, ReadRecently, Response, SourceBlocked

from .config import JobConfig, is_meetup

EVENT_PATH = re.compile(r"^/[^/?#]+/events/\d+/?$")
GROUP_EVENTS_PATH = re.compile(r"^/[^/?#]+/events/?$")
_HREF = re.compile(r"""href=["']([^"'#?]+)""", re.I)


class CrawleeHttpRefused(RuntimeError):
    """Crawlee tried to send a request itself. Only discovery's PoliteFetcher may."""


class RefusingHttpClient(HttpClient):
    """Stands in for Crawlee's own HTTP client (impit by default) and refuses every request."""

    def __init__(self) -> None:
        super().__init__(persist_cookies_per_session=False)

    async def crawl(self, *args: Any, **kwargs: Any):  # noqa: ANN201
        raise CrawleeHttpRefused("Crawlee's HTTP client is never used; requests go through PoliteFetcher")

    async def send_request(self, *args: Any, **kwargs: Any):  # noqa: ANN201
        raise CrawleeHttpRefused("Crawlee's HTTP client is never used; requests go through PoliteFetcher")

    def stream(self, *args: Any, **kwargs: Any):  # noqa: ANN201
        raise CrawleeHttpRefused("Crawlee's HTTP client is never used; requests go through PoliteFetcher")

    async def cleanup(self) -> None:
        return None


def crawlee_settings(cfg: JobConfig) -> dict[str, Any]:
    """The one place that sets Crawlee up. Tests check every value here."""
    return {
        "proxy_configuration": None,
        "use_session_pool": False,
        "retry_on_blocked": False,
        "max_request_retries": 0,
        "max_session_rotations": 0,
        "respect_robots_txt_file": False,  # the PoliteFetcher reads robots.txt (RFC 9309, fails closed)
        "max_requests_per_crawl": cfg.max_requests,
        # One request at a time. The gap between requests is the PoliteFetcher's (min_interval = gap_seconds,
        # or robots.txt's Crawl-delay if longer), so the spacing has one owner.
        "concurrency_settings": ConcurrencySettings(min_concurrency=1, max_concurrency=1, desired_concurrency=1),
        "http_client": RefusingHttpClient(),
        "storage_client": MemoryStorageClient(),
        "request_handler_timeout": timedelta(seconds=cfg.gap_seconds + 120),
        "configure_logging": False,
        "abort_on_error": False,
    }


def page_kind(url: str) -> str:
    path = urlsplit(url).path
    if EVENT_PATH.match(path):
        return "event"
    if GROUP_EVENTS_PATH.match(path):
        return "group_events"
    return "other"


def event_links(base: str, html: str) -> list[str]:
    """Event-page links on a group's own event list: same site, /<group>/events/<number>/ only."""
    out: list[str] = []
    for href in _HREF.findall(html or ""):
        url = urljoin(base, href)
        if urlsplit(url).scheme == "https" and is_meetup(url) and page_kind(url) == "event":
            out.append(url.split("#", 1)[0])
    return list(dict.fromkeys(out))


@dataclass
class CrawlOutcome:
    requests: int = 0                       # page requests handed to the fetcher (robots.txt not counted)
    requested: list[str] = field(default_factory=list)
    stopped: str = ""                       # why the whole run stopped early, if it did
    errors: list[str] = field(default_factory=list)
    event_pages: int = 0


class Getter:
    """What the crawl calls for a page: discovery's PoliteFetcher live, or the offline fixture reader."""

    def get(self, url: str) -> Response: ...  # pragma: no cover


def crawl(cfg: JobConfig, getter: Getter, start: list[str], on_event_page: Callable[[str, str], None],
          outcome: CrawlOutcome | None = None) -> CrawlOutcome:
    """Run the Crawlee loop over `start`. `on_event_page(url, html)` parses each event page."""
    outcome = outcome or CrawlOutcome()
    if not start:
        return outcome
    asyncio.run(_crawl(cfg, getter, start, on_event_page, outcome))
    return outcome


async def _crawl(cfg: JobConfig, getter: Getter, start: list[str], on_event_page: Callable[[str, str], None],
                 outcome: CrawlOutcome) -> None:
    settings = crawlee_settings(cfg)
    # A fresh in-memory queue for every run: Crawlee would otherwise reuse its default queue within a process
    # and treat this run's pages as already handled.
    queue = await RequestQueue.open(alias=f"meetup-{uuid.uuid4().hex}", storage_client=settings["storage_client"])
    crawler = BasicCrawler(request_manager=queue, **settings)

    @crawler.router.default_handler
    async def handler(context: BasicCrawlingContext) -> None:
        url = context.request.url
        if outcome.stopped:
            return
        kind = page_kind(url)
        if kind == "other" or not is_meetup(url):
            outcome.errors.append(f"{url}: not a Meetup event page or a group's event list; not read")
            return
        if outcome.requests >= cfg.max_requests:
            outcome.stopped = f"request cap of {cfg.max_requests} reached"
            crawler.stop(outcome.stopped)
            return
        outcome.requests += 1
        outcome.requested.append(url)
        try:
            # On the loop's own thread, on purpose: one request at a time, and the fetcher's pushback record
            # (store.block_host) writes to a SQLite connection that belongs to this thread.
            resp = getter.get(url)
        except ReadRecently as e:
            outcome.errors.append(str(e))  # another job read it within the hour: this page is left out, nobody said no
            return
        except (SourceBlocked, Blocked) as e:
            # A pushback (401, 403, 429, bot check, login redirect) or a page robots.txt bars: stop everything.
            outcome.stopped = f"stopped, not retried: {e}"
            crawler.stop(outcome.stopped)
            return
        except FetchError as e:
            outcome.errors.append(str(e))
            return
        if kind == "event":
            outcome.event_pages += 1
            on_event_page(url, resp.text)
        else:
            links = event_links(resp.final_url or url, resp.text)
            if links:
                await context.add_requests([Request.from_url(u) for u in links])

    try:
        await crawler.run([Request.from_url(u) for u in start])
    finally:
        await queue.drop()
