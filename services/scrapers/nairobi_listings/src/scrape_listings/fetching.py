"""The only way this job reaches the web: discovery's PoliteFetcher, scoped to one site.

`SiteFetcher` wraps one PoliteFetcher per site (so each site has its own gap, robots.txt and block state) and
adds this job's own limits: the site's hosts only, its start URLs only for a feed-only site, the request cap, and
a stop for the rest of the run after any block. `NoFetch` stands in wherever nothing may be fetched.

Those limits are checked on the transport, so they hold for every request that leaves: the first one, each
redirect hop, and robots.txt with its redirects.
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
    ReadRecently,
    Response,
    SourceBlocked,
    Transport,
)

from .config import SiteConfig


class SiteStopped(Blocked):
    """This site is stopped for the rest of the run (a block, robots.txt, or the cap)."""


class NoFetch:
    """A fetcher that refuses everything: used where the pipeline might otherwise reach out (link checks)."""

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        raise Blocked(f"{url}: this job fetches only through a site's own gated fetcher")


def never_read(name: str, url: str) -> discovery_sites.Site | None:
    """Discovery's never-read entry for this URL, or for this job's site by name, or None. A site that discovery
    never reads stays unread here whichever of its addresses the config names."""
    never = discovery_sites.no_parser_site(url)
    if never is None:
        entry = discovery_sites.SITES.get(name)
        if entry is not None and not entry.parser:
            never = entry
    return never


@dataclass
class SiteFetcher:
    site: SiteConfig
    polite: PoliteFetcher
    requested: list[str] = field(default_factory=list)
    stopped: str = ""  # why the site stopped this run, once it has

    def __post_init__(self) -> None:
        # The site's gap is the floor; robots.txt Crawl-delay can only make it longer (PoliteFetcher).
        self.polite.min_interval = max(self.polite.min_interval, self.site.gap_seconds)
        self.polite.transport = self._guarded(self.polite.transport)

    def stop(self, reason: str) -> None:
        if not self.stopped:
            self.stopped = reason

    def _refusal(self, url: str, *, robots: bool = False) -> str | None:
        """Why this job never requests `url`, or None."""
        never = never_read(self.site.name, url)
        if never is not None:
            return f"{never.name} is never read ({never.why_not})"
        if not self.site.host_allowed(url):
            return f"not on {self.site.name}'s hosts; never fetched by this job"
        if self.site.feed_only and not robots and url not in self.site.start_urls:
            return f"{self.site.name} is read from its feed only; its pages are never requested"
        return None

    def _capped(self) -> str | None:
        if len(self.requested) >= self.site.max_requests:
            return f"request cap of {self.site.max_requests} reached for {self.site.name}"
        return None

    def _guarded(self, transport: Transport) -> Transport:
        def send(url: str, headers: dict[str, str], timeout: float) -> Response:
            parts = urlsplit(url)
            robots = parts.path == "/robots.txt" and not parts.query
            why = self._refusal(url, robots=robots) or (None if robots else self._capped())
            if why:
                raise Blocked(f"{url}: {why}")
            if not robots:
                self.requested.append(url)  # every hop of a redirect counts
            return transport(url, headers, timeout)

        return send

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        if self.stopped:
            raise SiteStopped(f"{url}: {self.site.name} stopped earlier this run ({self.stopped})")
        why = self._refusal(url)
        if why:
            raise Blocked(f"{url}: {why}")
        why = self._capped()
        if why:
            raise SiteStopped(f"{url}: {why}")
        try:
            return self.polite.get(url, headers=headers)
        except ReadRecently:
            raise  # another job read this page within the hour: this page is left out, the site did not say no
        except SourceBlocked as e:
            self.stop(str(e))
            raise SiteStopped(str(e)) from e
        except Blocked as e:
            # robots.txt disallow, unreadable robots.txt, opt-out, private address, or a redirect this job does
            # not follow: stop the site, no retry.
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
