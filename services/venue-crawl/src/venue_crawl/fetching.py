"""The network belongs to discovery's polite fetcher; this module only narrows it to cleared pages.

Every request (the page, each redirect hop and robots.txt) goes through `gated`, which refuses any
address the site list does not clear before the transport is called. The fetcher itself keeps its own
rules: honest user agent, 5 s per-host gap, RFC 9309 robots.txt with nothing fetched if it cannot be
read, a stop at 401, 403, 429, a bot check or a login redirect, no private addresses, opt-outs.

Weekly, change-checked first: the last ETag, Last-Modified and a hash of each page are kept in a small
JSON file; a 304 or an unchanged hash means the page is not parsed again.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from discovery.fetch import USER_AGENT, Blocked, PoliteFetcher, Response, Transport, urllib_transport
from discovery.optout import OptOutList, norm_url

from .sites import SiteList


class CaseBlindOptOutList(OptOutList):
    """The admin console stores a URL opt-out in lower case; a page's path may have capitals. The fetcher asks
    `url_blocked` before every request and every redirect hop, so comparing the lower-cased URL here covers
    both. (The same gap is in `discovery.optout`; that is a follow-up, this job does not edit discovery.)"""

    def url_blocked(self, url: str | None) -> bool:
        if super().url_blocked(url):
            return True
        nu = norm_url(url).lower() if url else ""
        return bool(nu) and any(nu == u.lower() or nu.startswith(u.lower() + "/") for u in self.urls)


class NotCleared(Blocked):
    """The address is not cleared on the site list: never asked for."""


def gated(inner: Transport, sites: SiteList) -> Transport:
    def transport(url: str, headers: dict[str, str], timeout: float) -> Response:
        ok, why = sites.check(url)
        if not ok:
            raise NotCleared(f"{url}: {why}; not read")
        return inner(url, headers, timeout)

    return transport


def make_fetcher(sites: SiteList, *, transport: Transport = urllib_transport, optout: OptOutList | None = None,
                 sleep: Callable[[float], None] | None = None) -> PoliteFetcher:
    kw = {"sleep": sleep} if sleep is not None else {}
    return PoliteFetcher(transport=gated(transport, sites), optout=optout or OptOutList(), user_agent=USER_AGENT,
                         cache=False, **kw)


@dataclass
class Fetched:
    url: str
    status: str  # "changed" | "unchanged"
    html: str = ""
    page_hash: str = ""


class PageMemory:
    """url -> {etag, last_modified, hash}. Facts about our requests only, never page text."""

    def __init__(self, path: Path | None):
        self.path = Path(path) if path else None
        self.data: dict[str, dict[str, str]] = {}
        if self.path and self.path.exists():
            try:
                self.data = json.loads(self.path.read_text())
            except (OSError, ValueError):
                self.data = {}

    def save(self) -> None:
        if not self.path:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".part")
        tmp.write_text(json.dumps(self.data, sort_keys=True))
        tmp.replace(self.path)

    def forget_host(self, host: str) -> None:
        self.data = {u: v for u, v in self.data.items() if f"//{host}/" not in u and not u.endswith(f"//{host}")}


def page_hash(html: str) -> str:
    return hashlib.sha256(html.encode("utf-8", "replace")).hexdigest()


def fetch_if_changed(fetcher: PoliteFetcher, url: str, memory: PageMemory) -> Fetched:
    """GET with If-None-Match / If-Modified-Since; a 304 or the same hash is `unchanged`.
    Raises the fetcher's errors (Blocked, SourceBlocked, FetchError) for the caller to report."""
    seen = memory.data.get(url, {})
    headers = {}
    if seen.get("etag"):
        headers["If-None-Match"] = seen["etag"]
    if seen.get("last_modified"):
        headers["If-Modified-Since"] = seen["last_modified"]
    resp = fetcher.get(url, headers=headers or None)
    if resp.not_modified:
        return Fetched(url, "unchanged", page_hash=seen.get("hash", ""))
    h = page_hash(resp.text or "")
    memory.data[url] = {k: v for k, v in {"etag": resp.headers.get("etag", ""),
                                            "last_modified": resp.headers.get("last-modified", ""),
                                            "hash": h}.items() if v}
    if seen.get("hash") == h:
        return Fetched(url, "unchanged", page_hash=h)
    return Fetched(url, "changed", resp.text or "", h)
