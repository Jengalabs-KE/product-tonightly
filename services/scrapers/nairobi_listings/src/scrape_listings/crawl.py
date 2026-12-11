"""Crawlee as the queue and run loop only. Every Crawlee setting this job uses lives here.

Crawlee's own defaults are unsafe for us (robots check off and fail-open, browser fingerprints, Firefox
impersonation, retries that "bypass bot protections", session rotation). So: a BasicCrawler, never an HTTP or
browser crawler; no proxy; no session pool; no retries, and none on a block; one request at a time; memory
storage only; and an HTTP client that refuses every call, so the only way out is discovery's PoliteFetcher.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Awaitable, Callable
from datetime import timedelta
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, urlunsplit

from crawlee import ConcurrencySettings, Request
from crawlee.crawlers import BasicCrawler, BasicCrawlingContext
from crawlee.http_clients import HttpClient
from crawlee.storage_clients import MemoryStorageClient


class RefusingHttpClient(HttpClient):
    """Crawlee's HTTP client slot, filled with one that never sends anything."""

    def __init__(self) -> None:
        super().__init__(persist_cookies_per_session=False)

    async def crawl(self, *args, **kwargs):
        raise RuntimeError("Crawlee may not fetch: every request goes through discovery's PoliteFetcher")

    async def send_request(self, *args, **kwargs):
        raise RuntimeError("Crawlee may not fetch: every request goes through discovery's PoliteFetcher")

    def stream(self, *args, **kwargs):
        raise RuntimeError("Crawlee may not fetch: every request goes through discovery's PoliteFetcher")

    async def cleanup(self) -> None:
        return None


def crawler_settings(max_requests: int, handler_timeout_s: float) -> dict:
    """The one place that says how Crawlee is set up."""
    return {
        "proxy_configuration": None,
        "use_session_pool": False,
        "retry_on_blocked": False,
        "max_request_retries": 0,
        "max_session_rotations": 0,
        "respect_robots_txt_file": False,  # robots.txt is PoliteFetcher's job (RFC 9309, fails closed)
        "concurrency_settings": ConcurrencySettings(min_concurrency=1, max_concurrency=1, desired_concurrency=1),
        "max_requests_per_crawl": max_requests,
        "request_handler_timeout": timedelta(seconds=handler_timeout_s),
        "http_client": RefusingHttpClient(),
        "storage_client": MemoryStorageClient(),
        "configure_logging": False,
        "abort_on_error": False,
    }


def make_crawler(max_requests: int, handler_timeout_s: float) -> BasicCrawler:
    crawler = BasicCrawler(**crawler_settings(max_requests, handler_timeout_s))
    crawler.log.setLevel(logging.WARNING)
    return crawler


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.hrefs: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            for k, v in attrs:
                if k == "href" and v:
                    self.hrefs.append(v)


def event_links(page_url: str, html: str, follow: str, same_host: Callable[[str], bool]) -> list[str]:
    """Links on a start page to event pages: same site, path matching `follow`, no query or fragment."""
    if not follow:
        return []
    p = _Links()
    p.feed(html)
    out: list[str] = []
    rx = re.compile(follow)
    for href in p.hrefs:
        u = urlsplit(urljoin(page_url, href))
        if u.scheme != "https" or not same_host(u.geturl()) or not rx.search(u.path):
            continue
        clean = urlunsplit((u.scheme, u.netloc, u.path, "", ""))
        if clean not in out and clean != page_url:
            out.append(clean)
    return out


PageHandler = Callable[[str], list[str]]  # fetch and parse one URL; returns more URLs to queue (or [])


def crawl(start_urls: list[str], handle: PageHandler, *, max_requests: int, handler_timeout_s: float,
          is_stopped: Callable[[], bool]) -> None:
    """Run the queue: each URL once, one at a time, through `handle` (which fetches via the PoliteFetcher).

    `handle` must not raise: it records its own errors. When `is_stopped()` turns true (a block), the crawler
    stops and nothing more is requested from this site.
    """
    crawler = make_crawler(max_requests, handler_timeout_s)

    @crawler.router.default_handler
    async def _default(context: BasicCrawlingContext) -> None:
        if is_stopped():
            crawler.stop("site stopped")
            return
        # Called on the loop's own thread: the store (SQLite) may only be used from the thread that opened it, and
        # with one request at a time there is nothing else for the loop to do while the polite gap is waited.
        more = handle(context.request.url)
        if is_stopped():
            crawler.stop("site stopped")
            return
        if more:
            await context.add_requests([Request.from_url(u) for u in more])

    async def _go() -> None:
        # Crawlee's memory storage keeps the default request queue for the whole process: drop it before and
        # after, so a second run in the same process reads its pages again instead of skipping them as seen.
        await (await crawler.get_request_manager()).drop()
        try:
            await crawler.run([Request.from_url(u) for u in start_urls])
        finally:
            await (await crawler.get_request_manager()).drop()

    _run(_go())


def _run(coro: Awaitable) -> None:
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        asyncio.run(coro)
        return
    raise RuntimeError("the listings job runs from synchronous code, not inside an event loop")
