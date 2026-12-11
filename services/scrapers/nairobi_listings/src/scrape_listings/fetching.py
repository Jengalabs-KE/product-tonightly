"""The only way this job reaches the web: discovery's PoliteFetcher, scoped to one site.

`SiteFetcher` wraps one PoliteFetcher per site (so each site has its own gap, robots.txt and block state) and
adds this job's own limits: the site's hosts only, its start URLs only for a feed-only site, the request cap, and
a stop for the rest of the run after any block. `NoFetch` stands in wherever nothing may be fetched.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from urllib.parse import urlsplit

from discovery import sites as discovery_sites
from discovery.fetch import (
    MAX_CRAWL_DELAY,
    ROBOTS_AGENT,
    Blocked,
    FetchError,
    PoliteFetcher,
    Response,
    SourceBlocked,
)

from .config import SiteConfig


class SiteStopped(Blocked):
    """This site is stopped for the rest of the run (a block, robots.txt, or the cap)."""


class NoFetch:
    """A fetcher that refuses everything: used where the pipeline might otherwise reach out (link checks)."""

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        raise Blocked(f"{url}: this job fetches only through a site's own gated fetcher")


@dataclass
class SiteFetcher:
    site: SiteConfig
    polite: PoliteFetcher
    requested: list[str] = field(default_factory=list)
    stopped: str = ""  # why the site stopped this run, once it has

    def __post_init__(self) -> None:
        # The site's gap is the floor; robots.txt Crawl-delay can only make it longer (PoliteFetcher).
        self.polite.min_interval = max(self.polite.min_interval, self.site.gap_seconds)

    def stop(self, reason: str) -> None:
        if not self.stopped:
            self.stopped = reason

    def _check(self, url: str) -> None:
        if self.stopped:
            raise SiteStopped(f"{url}: {self.site.name} stopped earlier this run ({self.stopped})")
        if not self.site.host_allowed(url):
            raise Blocked(f"{url}: not on {self.site.name}'s hosts; never fetched by this job")
        if self.site.feed_only and url not in self.site.start_urls:
            raise Blocked(f"{url}: {self.site.name} is read from its feed only; its pages are never requested")
        never = discovery_sites.no_parser_site(url)
        if never is not None:
            raise Blocked(f"{url}: {never.name} is never read ({never.why_not})")
        if len(self.requested) >= self.site.max_requests:
            raise SiteStopped(f"{url}: request cap of {self.site.max_requests} reached for {self.site.name}")

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        self._check(url)
        self.requested.append(url)
        try:
            return self.polite.get(url, headers=headers)
        except SourceBlocked as e:
            self.stop(str(e))
            raise SiteStopped(str(e)) from e
        except Blocked as e:
            # robots.txt disallow, unreadable robots.txt, opt-out, private address: stop the site, no retry.
            self.stop(str(e))
            raise SiteStopped(str(e)) from e

    def robots_check(self, url: str) -> str | None:
        """Read the host's robots.txt (through the PoliteFetcher, which fails closed when it cannot be read) and
        say why `url` may not be fetched, or None. No listing page is requested."""
        parts = urlsplit(url)
        try:
            # PoliteFetcher keeps robots.txt per host; it has no public method that reads it without a page.
            rp = self.polite._robots_for(parts.scheme, parts.netloc)  # noqa: SLF001
        except FetchError as e:
            return f"robots.txt could not be read ({e})"
        if rp is None or not rp.can_fetch(ROBOTS_AGENT, url):
            return f"robots.txt does not allow {url} (or could not be read)"
        delay = rp.crawl_delay(ROBOTS_AGENT)
        if delay and delay > MAX_CRAWL_DELAY:
            return f"robots.txt asks for {delay:.0f} s between requests"
        host = parts.hostname or ""
        if host.removeprefix("www.") in {h.removeprefix("www.") for h in self.polite._blocked_hosts}:  # noqa: SLF001
            return f"{host} pushed back while robots.txt was read"
        return None
