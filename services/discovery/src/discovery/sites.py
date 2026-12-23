"""Which public event sites have a per-site parser, and which never get one (plan/10 sections 2, 6 and 12).

A site gets a parser only when its robots.txt lets a polite, honestly named crawler read its public
event pages and nothing in its terms that we could read forbids automated reading. Every parser site
starts switched off (`enabled = false` in the city config) until Nilay says yes after the terms check.

A site with no parser is refused by the config check (config.load_city) and by the seed list reader:
no source may point at it, whatever adapter it uses. To add a site, add it here with its robots.txt and
terms notes, write its rules in adapters/ticketing.py, add a saved fixture page and a test.

Tilly's page reader keeps off every site here too. After any change to these lists run
`python -m discovery.reader_list` (reader_list.py); tests/test_reader_list.py fails until you do.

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
    job: str = ""         # a no-parser site opened for ONE named job only (its source id); empty: never read


SITES: dict[str, Site] = {s.name: s for s in (
    Site("ticketsasa", ("ticketsasa.com",), True,
         robots="allows everything; sitemap listed",
         terms="not readable logged out on 2 Dec 2026 (/terms gave 404); Nilay's terms check is due 3 Dec"),
    Site("mookh", ("mookh.com",), True,
         robots="public pages allowed; /api/, /ticket/, /checkout/, /embed/ and others disallowed (never fetched)",
         terms="read 2 Dec 2026 (v1.0, 20 Feb 2026): no clause on robots or scraping; section 13 limits use to "
               "personal, non-commercial purposes and bars copying without consent. For Nilay's terms check"),
    Site("quicket", ("quicket.co.ke", "quicket.com"), True,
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
    # Event and listing sites added by T51 (plan/17, plan/18 section 2c). None is read for now: no parser,
    # so a source, a seed or a fetch pointing at them is refused. Organisers' own pages may still link out
    # to an event page on them (an official ticket page is a link, not a read).
    Site("madfun", ("madfun.com",), False,
         robots='says "ai-train=no, use=reference"',
         terms="bar reproduction",
         why_not="plan/18 2c: use only after Madfun's written permission; link out meanwhile"),
    Site("myjiji", ("myjiji.co.ke", "myjiji.com", "myjijievents.com", "myjijiglobal.com"), False,
         robots="not checked", terms="no reuse clause found",
         why_not="plan/18 2c: use only after written permission; link out meanwhile"),
    Site("allevents", ("allevents.in",), False,
         robots="not relied on", terms="bar crawling",
         why_not="plan/18 2c: never read its pages; its API only if Nilay buys a licence"),
    Site("kenyabuzz", ("kenyabuzz.com",), False,
         robots="not relied on", terms="events terms not found or not readable",
         why_not="plan/18 2c: use only after D5 (written permission or a feed)"),
    Site("eatout", ("eatout.co.ke", "nairobirestaurantweek.co.ke"), False,
         robots="not relied on", terms="no reuse clause found",
         why_not="plan/18 2c: EatOut and Nairobi Restaurant Week only after written permission; link out meanwhile"),
    Site("eatapp", ("eatapp.co",), False,
         robots="not relied on", terms="partner programme only",
         why_not="plan/18 2c: later, for bookings only, after Nilay joins its partner programme"),
)}

# Sources that read a ticket or listing site, or the Luma city feed. Each stays off until Nilay's yes is
# written in its source block (plan/18 section 2c: D5 for ticket sites, Mookh's written consent, D6 for Luma).
PERMISSION_ADAPTERS = frozenset({"ticketing", "luma"})
PERMISSION_KEYS = ("by", "date", "kept_at", "kind")
# Whose yes it is: the founder accepting a risk, or the site itself consenting. A ticket site needs its own.
PERMISSION_KINDS = ("founder_decision", "site_consent")

# Luma (plan/18 2c, D6): only the `luma` adapter's own iCal feed may ever be read, and only with a full
# permission. Luma event pages are never read (we link out), and no other source may point at Luma.
LUMA_HOSTS = ("lu.ma", "luma.com", "api.lu.ma")


def is_luma_url(url: str | None) -> bool:
    """True for a lu.ma or luma.com URL (any subdomain)."""
    try:
        h = _host(url or "")
    except ValueError:
        return False
    return bool(h) and any(h == x or h.endswith("." + x) for x in LUMA_HOSTS)


def permission_problem(adapter: str, enabled: bool, options: dict) -> str | None:
    """Why an enabled ticket or Luma source may not run, or None.

    Switching one on needs `enabled = true` and a recorded permission in the same block:
        permission = { by = "who agreed", date = "2026-12-20", kept_at = "where the yes is kept",
                       kind = "founder_decision" or "site_consent" }
A ticket site needs "site_consent": the founder's own decision does not open it.
    """
    if adapter not in PERMISSION_ADAPTERS or not enabled:
        return None
    p = options.get("permission")
    if not isinstance(p, dict):
        return "it is switched on with no recorded permission"
    missing = [k for k in PERMISSION_KEYS if not str(p.get(k) or "").strip()]
    if missing:
        return f"its permission is missing {', '.join(missing)}"
    if p["kind"] not in PERMISSION_KINDS:
        return f"its permission kind must be one of {', '.join(PERMISSION_KINDS)}"
    if adapter == "ticketing" and p["kind"] != "site_consent":
        return "a ticket site needs the site's own consent (kind = \"site_consent\")"
    return None


def check_permission(source_id: str, adapter: str, enabled: bool, options: dict) -> None:
    why = permission_problem(adapter, enabled, options)
    if why:
        raise SiteNotAllowed(
            f"{source_id}: refused, {why}. A ticket site or the Luma feed is read only after Nilay's yes "
            f"(plan/18 section 2c): add permission = {{ by = ..., date = ..., kept_at = ..., kind = ... }} to its block")


def check_permissions(city) -> None:
    """Refuse a city whose enabled ticket or Luma source has no recorded permission (run before any fetch)."""
    for s in city.sources:
        check_permission(s.id, s.adapter, s.enabled, s.options)


def cleared_feeds(options: dict) -> dict[str, str]:
    """Feed URL -> its cleared note, for venue and organiser feeds (`cleared = [{ url, note }]`).
    Only a feed listed here with a note is read; the other URLs of the source wait for clearance."""
    out: dict[str, str] = {}
    for c in options.get("cleared") or []:
        if isinstance(c, dict) and isinstance(c.get("url"), str) and str(c.get("note") or "").strip():
            out[c["url"].strip()] = str(c["note"]).strip()
    return out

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


def no_parser_site(url: str, job: str | None = None) -> Site | None:
    """The no-parser site this URL belongs to (its host or a subdomain of it), or None.

    A no-parser site that names a `job` is open to that job alone: it is returned (refused) for every
    caller whose `job` is empty or different. A discovery source's own id never opens anything."""
    if not _host(url):
        return None
    for s in SITES.values():
        if not s.parser and any(_matches(url, d) for d in s.hosts):
            if job and s.job and job == s.job:
                return None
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
    for c in options.get("cleared") or []:
        if isinstance(c, dict) and isinstance(c.get("url"), str):
            out.append(c["url"])
    return out


class SiteNotAllowed(ValueError):
    """A source names a site that has no parser, or points at a site we never read."""


def check_source(source_id: str, adapter: str, options: dict, job: str | None = None) -> None:
    """Refuse a source that would read a site with no parser (raised at config load, before any fetch)."""
    if adapter == "ticketing":
        site = str(options.get("site", "")).lower()
        if site not in PARSER_SITES:
            known = SITES.get(site)
            why = known.why_not if known else "no per-site parser exists for it"
            raise SiteNotAllowed(f"{source_id}: site {site or '(none)'!r} has no parser: {why}")
    for url in source_urls(options):
        if adapter != "luma" and is_luma_url(url):
            raise SiteNotAllowed(f"{source_id}: {url} is on Luma; only the luma source's own feed may be read (plan/18 2c, D6)")
        s = no_parser_site(url, job)
        if s is not None:
            raise SiteNotAllowed(f"{source_id}: {url} is on {s.name}, which we never read: {s.why_not}")
    for c in options.get("cleared") or []:
        if not (isinstance(c, dict) and isinstance(c.get("url"), str) and str(c.get("note") or "").strip()):
            raise SiteNotAllowed(f"{source_id}: every cleared feed needs a url and a note (who cleared it, when, why)")
