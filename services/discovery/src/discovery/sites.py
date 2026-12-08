"""Which public event sites have a per-site parser, and which never get one (plan/10 sections 2, 6 and 12).

A site gets a parser only when its robots.txt lets a polite, honestly named crawler read its public
event pages and nothing in its terms that we could read forbids automated reading. Every parser site
starts switched off (`enabled = false` in the city config) until Nilay says yes after the terms check.

A site with no parser is refused by the config check (config.load_city) and by the seed list reader:
no source may point at it, whatever adapter it uses. To add a site, add it here with its robots.txt and
terms notes, write its rules in adapters/ticketing.py, add a saved fixture page and a test.

Checked: robots.txt on 30 Nov 2026 (plan/10 section 6); terms pages, logged out, on 2 Dec 2026.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import urlsplit


@dataclass(frozen=True)
class Site:
    name: str
    hosts: tuple[str, ...]
    parser: bool          # True: rules exist in adapters/ticketing.py (still off until Nilay says yes)
    robots: str           # what robots.txt said
    terms: str            # what the terms said, or why they could not be read
    why_not: str = ""     # for a site with no parser: the reason, in one line


SITES: dict[str, Site] = {s.name: s for s in (
    Site("ticketsasa", ("ticketsasa.com",), True,
         robots="allows everything; sitemap listed",
         terms="not readable logged out on 2 Dec 2026 (/terms gave 404); Nilay's terms check is due 3 Dec"),
    Site("mookh", ("mookh.com",), True,
         robots="public pages allowed; /api/, /ticket/, /checkout/, /embed/ and others disallowed (never fetched)",
         terms="read 2 Dec 2026 (v1.0, 20 Feb 2026): no clause on robots or scraping; section 13 limits use to "
               "personal, non-commercial purposes and bars copying without consent. For Nilay's terms check"),
    Site("quicket", ("quicket.co.ke",), True,
         robots="blocks named bad bots only; no rule for other crawlers",
         terms="not readable logged out on 2 Dec 2026 (/terms 404 on .co.ke, 403 on .co.za); Nilay's terms check"),
    Site("hustlesasa", ("hustlesasa.com", "hustle.events"), False,
         robots="the robots.txt URL returns an app page, not a robots file",
         terms="merchant terms read 2 Dec 2026: no robots clause; section 3.5 bars exploiting the service without "
               "written permission",
         why_not="robots.txt cannot be read, so by the B02 rule nothing is fetched until a partner deal"),
    Site("eventbrite", ("eventbrite.*",), False,
         robots="allows most event pages; disallows its RSS and Atom feeds",
         terms="not readable logged out on 2 Dec 2026 (help pages redirect to a sign-in)",
         why_not="terms could not be read logged out, public search closed since 2019, few Nairobi events: "
                 "organisers' own feeds and pages instead (plan/10 section 14)"),
    Site("meetup", ("meetup.com",), False,
         robots="allows most pages; disallows its feeds",
         terms="not readable logged out on 2 Dec 2026 (terms page gave 403)",
         why_not="terms could not be read logged out; the API needs a paid plan: organisers' own feeds instead"),
    Site("facebook", ("facebook.com", "fb.com", "fb.me"), False,
         robots="User-agent: * Disallow: /, and automated collection needs written permission",
         terms="forbid automated collection without written permission",
         why_not="robots.txt and terms forbid it; venues connect their Page instead (B40)"),
    Site("instagram", ("instagram.com",), False,
         robots="robots.txt redirects to the login page",
         terms="Meta terms forbid automated collection",
         why_not="robots.txt cannot be read logged out; official Business Discovery API instead (B40)"),
    Site("tiktok", ("tiktok.com",), False,
         robots="allows profile and video pages; blocks named AI crawlers",
         terms="forbid automated collection",
         why_not="terms forbid automated collection; connected accounts and shared links only"),
    Site("google", ("google.*/maps", "maps.google.*", "g.page", "maps.app.goo.gl", "goo.gl/maps"), False,
         robots="allows /maps/place/ for general crawlers",
         terms="Google Maps terms forbid scraping",
         why_not="never our own scraper of Google (sprint plan P3); free Places key only (decision 2)"),
    # pdrdt: Reddit pages and their .json page addresses are never read. Mention counts come from the official API
    # (oauth.reddit.com) only, through `discovery reddit-counts`, which ships switched off (reddit_counts.py).
    Site("reddit", ("reddit.com", "redd.it"), False,
         robots="not read: pages are never fetched",
         terms="Data API Terms and Developer Terms could not be read here on 8 Dec 2026; the job's terms gate is closed",
         why_not="pages are never read; official Data API only, through the reddit-counts job"),
)}

PARSER_SITES = frozenset(n for n, s in SITES.items() if s.parser)


def _host(url: str) -> str:
    return (urlsplit(url.strip()).hostname or "").lower().rstrip(".").removeprefix("www.")


def _matches(url: str, entry: str) -> bool:
    """`entry` is a host (any subdomain counts) or a host and path prefix ("google.com/maps": a public
    Google Calendar feed on calendar.google.com is not Google Maps). A host ending in ".*" matches on
    any country domain ("google.*" is google.com, google.co.ke, google.co.uk ...)."""
    h = _host(url)
    d, _, path = entry.rstrip(".").partition("/")
    d = d.rstrip(".")
    if d.endswith(".*"):
        if not re.search(r"(^|\.)" + re.escape(d[:-2]) + r"\.[a-z]{2,}(\.[a-z]{2,})?$", h):
            return False
    elif not (h == d or h.endswith("." + d)):
        return False
    return not path or (urlsplit(url.strip()).path.lower() + "/").startswith(f"/{path}/")


def no_parser_site(url: str) -> Site | None:
    """The no-parser site this URL belongs to (its host or a subdomain of it), or None."""
    if not _host(url):
        return None
    for s in SITES.values():
        if not s.parser and any(_matches(url, d) for d in s.hosts):
            return s
    return None


URL_OPTIONS = ("url", "urls", "listing_urls", "sitemap_url", "seeds")


def source_urls(options: dict) -> list[str]:
    out: list[str] = []
    for key in URL_OPTIONS:
        v = options.get(key)
        if isinstance(v, str):
            out.append(v)
        elif isinstance(v, list):
            out.extend(x for x in v if isinstance(x, str))
    return out


class SiteNotAllowed(ValueError):
    """A source names a site that has no parser, or points at a site we never read."""


def check_source(source_id: str, adapter: str, options: dict) -> None:
    """Refuse a source that would read a site with no parser (raised at config load, before any fetch)."""
    if adapter == "ticketing":
        site = str(options.get("site", "")).lower()
        if site not in PARSER_SITES:
            known = SITES.get(site)
            why = known.why_not if known else "no per-site parser exists for it"
            raise SiteNotAllowed(f"{source_id}: site {site or '(none)'!r} has no parser: {why}")
    for url in source_urls(options):
        s = no_parser_site(url)
        if s is not None:
            raise SiteNotAllowed(f"{source_id}: {url} is on {s.name}, which we never read: {s.why_not}")
