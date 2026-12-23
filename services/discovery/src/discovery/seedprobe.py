"""Seed finder: for each known venue website, read robots.txt and the venue's page once, and write a proposal.

What it proposes (and nothing else):
- calendar and news feeds the page links to (iCal, webcal, RSS, Atom);
- schema.org Event blocks on the page (JSON-LD and microdata);
- event sitemaps named in robots.txt or linked from the page (the sitemap itself is not fetched);
- business social handles the site links to, as text only (platform and handle).

What it never does:
- enable a source. The output is a proposal file; every row in it has `switch: off` and `approved: false`.
  A person or a rule approves each seed later (the seeds-apply step reads only approved rows).
- ask a refused host for anything. Social platforms (Instagram, Facebook, TikTok, X, Threads and their short
  links) and Google (every country domain, its short links and its hosting) are refused before any request,
  as a seed, as a redirect target and as a link. A social handle a site links to is kept as text; a feed,
  sitemap or event link on a refused host is dropped and counted.
- read more than two things per site: /robots.txt and the one page, once each, through the polite fetcher
  (robots.txt obeyed, 5 s per host, no login, a block or captcha stops the host).
- call a model, need a key, or touch a database. It is plain parsing.

A site whose robots.txt cannot be read (an error, a login wall, a server fault, a web page in its place) is
skipped and logged; nothing from it is proposed.
"""

from __future__ import annotations

import csv
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urljoin, urlsplit

from .adapters.jsonld import extract_jsonld, types_of
from .fetch import ROBOTS_AGENT, Blocked, FetchError, PoliteFetcher, Response, is_private_host, is_social_host
from .optout import host_of
from .robots import Robots

log = logging.getLogger("discovery.seedprobe")

PROPOSAL_NOTE = (
    "Proposals only. No source is enabled by this file: every row has switch 'off' and approved false. "
    "A person or a rule approves each seed. Social handles are text only and are never fetched."
)
# The columns of ops/sources/event-feeds.csv, so an approved row can be read the same way as a hand-found one.
ROW_COLUMNS = ("source_name", "kind", "site_url", "feed_url", "feed_type", "found_on_url", "robots_status",
               "checked_on", "switch", "notes")
MAX_HTML = 2_000_000  # characters of one page that are parsed

# Hosts the finder never asks and never proposes, on top of fetch.SOCIAL_HOSTS (repo rule 1).
GOOGLE_NAME = re.compile(r"(?:^|\.)google\.(?:[a-z]{2,}|com?\.[a-z]{2})$")
GOOGLE_HOSTS = ("goo.gl", "g.co", "g.page", "googleusercontent.com", "googleapis.com", "withgoogle.com",
                "gstatic.com", "youtube.com", "youtu.be", "blogspot.com", "blogger.com", "feedburner.com")
# Whole name endings that belong to Google: anything under them is refused (calendar.app.google, forms.gle, goo.gle).
GOOGLE_ENDINGS = ("google", "gle", "goog", "youtube")
BLOGSPOT_NAME = re.compile(r"(?:^|\.)blogspot\.(?:[a-z]{2,3}|com?\.[a-z]{2})$")  # blogspot.co.ke and the like
SOCIAL_SHORT_HOSTS = ("t.co", "fb.watch", "instagr.am", "ig.me", "m.me", "messenger.com", "lnkd.in")


def _host(url: str | None) -> str:
    """The host name in a URL, lower case; '' when there is none or the address is malformed."""
    try:
        return (urlsplit(url or "").hostname or "").lower()
    except ValueError:
        return ""


def refused_host(host: str | None) -> str | None:
    """'social-host' or 'google-host' for a host that is never asked for anything; None for any other."""
    h = (host or "").strip("[]").lower().rstrip(".")
    if is_social_host(h) or any(h == s or h.endswith("." + s) for s in SOCIAL_SHORT_HOSTS):
        return "social-host"
    if (GOOGLE_NAME.search(h) or BLOGSPOT_NAME.search(h) or h.rsplit(".", 1)[-1] in GOOGLE_ENDINGS
            or any(h == s or h.endswith("." + s) for s in GOOGLE_HOSTS)):
        return "google-host"
    return None


REFUSED_WHY = {
    "social-host": "a social platform; never fetched (handles are recorded as text only)",
    "google-host": "a Google host; never fetched",
}

FEED_TYPES = {"text/calendar": "ical", "application/rss+xml": "rss", "application/atom+xml": "atom"}
FEED_PATH_ENDINGS = ((".ics", "ical"), (".ical", "ical"), (".rss", "rss"), (".atom", "atom"), (".rdf", "rss"))
FEED_PATH_NAMES = {"feed": "rss", "rss": "rss", "rss2": "rss", "atom": "atom", "ical": "ical"}
FEED_QUERY = re.compile(r"(?:^|&)(?:feed=(rss2?|atom)|(?:ical|outlook-ical)=1|format=(ical|ics|rss|atom))(?:&|$)", re.I)
EVENT_SITEMAP = re.compile(r"event|calendar|whats-?on|what-s-on|agenda|gigs?\b|shows?\b", re.I)
MAX_NAME = 120

# Social platforms we record a handle for. Hosts match exactly or as a subdomain.
SOCIAL_PLATFORMS = (
    ("instagram.com", "instagram"),
    ("facebook.com", "facebook"),
    ("fb.com", "facebook"),
    ("tiktok.com", "tiktok"),
    ("x.com", "x"),
    ("twitter.com", "x"),
    ("threads.net", "threads"),
    ("threads.com", "threads"),
    ("fb.me", "facebook"),
)
# First path segments that are not a business account (share buttons, post pages, login...).
RESERVED_SEGMENTS = {
    "instagram": {"p", "reel", "reels", "explore", "stories", "accounts", "tv", "about", "direct", "share", "developer", "legal"},
    "facebook": {"sharer", "sharer.php", "share", "share.php", "dialog", "plugins", "tr", "pages", "groups", "events", "watch",
                 "hashtag", "login", "login.php", "permalink.php", "photo", "photo.php", "profile.php", "people",
                 "marketplace", "l.php", "help", "policies", "privacy", "terms", "public", "gaming", "reel", "story.php",
                 "video", "videos", "business", "ads", "about", "stories", "reels", "profile"},
    "x": {"share", "intent", "home", "search", "hashtag", "i", "explore", "login", "privacy", "tos", "settings",
          "compose", "messages", "notifications", "about"},
    "tiktok": set(),
    "threads": set(),
}
HANDLE_OK = re.compile(r"^[A-Za-z0-9._-]{2,60}$")


# ------------------------------------------------------------------ the home page parser

class _Page(HTMLParser):
    """One pass over the home page: link tags, anchors and microdata Event scopes."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[dict[str, str]] = []     # <link ...> attributes
        self.anchors: list[dict[str, str]] = []   # <a ...> attributes
        self.microdata: list[str] = []            # schema.org type of every Event scope
        self.base: str | None = None

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "link" and a.get("href"):
            self.links.append(a)
        elif tag == "a" and a.get("href"):
            self.anchors.append(a)
        elif tag == "base" and a.get("href") and self.base is None:
            self.base = a["href"]
        itemtype = a.get("itemtype", "")
        if itemtype and "itemscope" in {k.lower() for k, _ in attrs}:
            for t in itemtype.split():
                m = re.match(r"https?://(?:www\.)?schema\.org/(\w+)$", t.strip(), re.I)
                if m and _is_event_type(m.group(1)):
                    self.microdata.append(m.group(1))

    handle_startendtag = handle_starttag


def _is_event_type(t: str) -> bool:
    return t == "Event" or t.endswith("Event") or t == "Festival"


# ------------------------------------------------------------------ small helpers

def _site_url(url: str) -> str:
    """The address as it will be asked for: scheme and host in lower case, a path, no fragment."""
    p = urlsplit(url if "://" in url else f"https://{url}")
    return p._replace(scheme=(p.scheme or "https").lower(), netloc=p.netloc.lower(), path=p.path or "/", fragment="").geturl()


def _origin(url: str) -> str:
    p = urlsplit(url)
    return f"{p.scheme}://{p.netloc}"


def _clean_url(base: str, href: str) -> str | None:
    """An absolute http(s) URL without fragment, or None (mailto, tel, javascript, broken)."""
    href = (href or "").strip()
    if not href or href.startswith("#"):
        return None
    if re.match(r"webcals?:", href, re.I):
        href = re.sub(r"^webcals?:", "https:", href, flags=re.I)
    try:
        url = urljoin(base, href)
        parts = urlsplit(url)
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return None
    return parts._replace(fragment="").geturl()


def _short(text: Any, limit: int = MAX_NAME) -> str | None:
    if not isinstance(text, str):
        return None
    t = " ".join(text.split())
    return t[:limit] or None


def _feed_kind(link: dict[str, str] | None, href: str, url: str) -> str | None:
    t = (link or {}).get("type", "").split(";")[0].strip().lower()
    if t in FEED_TYPES:
        return FEED_TYPES[t]  # a <link rel=alternate>, or an anchor, that names its type
    if link is not None and "alternate" in link.get("rel", "").lower().split() and t and "xml" not in t:
        return None  # another kind of alternate (a translation, a print page): not a feed

    if re.match(r"webcals?:", href.strip(), re.I):
        return "ical"
    parts = urlsplit(url)
    path = parts.path.lower().rstrip("/")
    for ending, kind in FEED_PATH_ENDINGS:
        if path.endswith(ending):
            return kind
    if FEED_PATH_NAMES.get(path.rsplit("/", 1)[-1]):
        return FEED_PATH_NAMES[path.rsplit("/", 1)[-1]]
    m = FEED_QUERY.search(parts.query)
    if m:
        word = (m.group(1) or m.group(2) or "ical").lower()
        return {"rss2": "rss", "ics": "ical"}.get(word, word)
    return None


def social_handle(url: str) -> tuple[str, str] | None:
    """(platform, handle) for a business profile URL, or None for share buttons, posts and the like.

    Works on the text of the link only; nothing is fetched."""
    try:
        parts = urlsplit(url if "://" in url else f"https://{url}")
        host = (parts.hostname or "").lower()
    except ValueError:  # a malformed link, for example an unfilled template
        return None
    platform = next((p for d, p in SOCIAL_PLATFORMS if host == d or host.endswith("." + d)), None)
    if platform is None:
        return None
    segs = [s for s in parts.path.split("/") if s]
    if not segs:
        return None
    first = segs[0]
    if platform in ("tiktok", "threads"):
        if not first.startswith("@"):
            return None
        first = first[1:]
    if first.lower() in RESERVED_SEGMENTS[platform]:
        return None
    first = first.lstrip("@")
    if not HANDLE_OK.match(first):
        return None
    return platform, first.lower()


def _walk(obj: Any, depth: int = 0):
    """Every dict inside a JSON-LD node, to a sensible depth."""
    if depth > 8:
        return
    if isinstance(obj, dict):
        yield obj
        for v in obj.values():
            yield from _walk(v, depth + 1)
    elif isinstance(obj, list):
        for v in obj:
            yield from _walk(v, depth + 1)


# ------------------------------------------------------------------ one site

@dataclass(frozen=True)
class Seed:
    """One known website to look at, with the name and kind the seed list gave it (both may be empty)."""

    url: str
    name: str = ""
    kind: str = ""


@dataclass
class SiteResult:
    site: str
    host: str
    source_name: str = ""
    kind: str = ""
    status: str = "proposed"          # proposed | skipped
    skipped_because: str = ""         # why (only when skipped)
    reason_kind: str = ""             # social-host | google-host | robots-unreadable | robots-disallows | blocked | opted-out | unreachable | not-html | error
    final_url: str = ""
    robots: dict[str, Any] = field(default_factory=dict)
    feeds: list[dict[str, Any]] = field(default_factory=list)
    event_blocks: list[dict[str, Any]] = field(default_factory=list)
    event_sitemaps: list[dict[str, Any]] = field(default_factory=list)
    social_handles: list[dict[str, Any]] = field(default_factory=list)
    refused_links: int = 0            # feed, sitemap and event links on refused hosts: dropped, never asked

    def as_dict(self) -> dict[str, Any]:
        d: dict[str, Any] = {"site": self.site, "host": self.host, "source_name": self.source_name, "kind": self.kind,
                             "status": self.status, "enabled": False}
        if self.status == "skipped":
            d.update(reason_kind=self.reason_kind, reason=self.skipped_because)
            if self.robots:
                d["robots"] = self.robots
            return d
        d.update(
            final_url=self.final_url, robots=self.robots, feeds=self.feeds, event_blocks=self.event_blocks,
            event_sitemaps=self.event_sitemaps, social_handles=self.social_handles, refused_links=self.refused_links,
        )
        return d

    def rows(self, checked_on: str) -> list[dict[str, Any]]:
        """One row per proposed source, in the columns of event-feeds.csv. Every row is switched off."""
        if self.status != "proposed":
            return []

        def row(url: str, kind: str, allows: bool | None, notes: str) -> dict[str, Any]:
            status = "allowed" if allows else ("disallowed" if allows is False else "not checked (another host)")
            return {"source_name": self.source_name or self.host, "kind": self.kind, "site_url": self.site,
                    "feed_url": url, "feed_type": kind, "found_on_url": self.final_url, "robots_status": status,
                    "checked_on": checked_on, "switch": "off", "notes": notes, "approved": False}

        out = [row(f["url"], f["kind"], f["robots_allows"], f"found by the seed finder ({f['found_in']})") for f in self.feeds]
        if self.event_blocks:
            formats = sorted({e["format"] for e in self.event_blocks})
            out.append(row(self.final_url, "schema_org", True,
                           f"found by the seed finder ({len(self.event_blocks)} event blocks: {', '.join(formats)})"))
        out += [row(m["url"], "sitemap", m["robots_allows"], f"found by the seed finder ({m['found_in']})")
                for m in self.event_sitemaps]
        return out


REDIRECTS = (301, 302, 303, 307, 308)


def _key(url: str) -> str:
    """A URL with scheme and host in lower case, so one host is one host however a redirect spells it."""
    p = urlsplit(url)
    return p._replace(scheme=p.scheme.lower(), netloc=p.netloc.lower(), fragment="").geturl()


class _Watch:
    """Sits on the polite fetcher's transport for the length of a run. fetch.py is not changed.

    It does two things. It refuses any request to a refused host (the fetcher itself stops social hosts;
    this adds Google and the short links, also when a redirect leads there). And it remembers what each
    /robots.txt answered, without a second request: the fetcher reads robots.txt once per host and does not
    keep the text, and the finder needs it for `Sitemap:` lines and to tell "could not be read" from "says no"."""

    def __init__(self, fetcher: PoliteFetcher) -> None:
        if not callable(getattr(fetcher, "transport", None)):
            raise TypeError("the seed finder needs the polite fetcher (fetch.PoliteFetcher)")
        self.fetcher = fetcher
        self.original = fetcher.transport
        self.answers: dict[str, Response | None] = {}  # robots.txt URL -> its answer (None: no answer at all)
        self.refused: list[str] = []                   # URLs stopped here before any request
        self.hop: str | None = None  # where the robots.txt redirect being followed points: the next request only
        self.depth = 0

    def __enter__(self) -> "_Watch":
        self.depth += 1
        if self.depth == 1:
            self.fetcher.transport = self._transport
        return self

    def __exit__(self, *exc) -> bool:
        self.depth -= 1
        if self.depth == 0:
            self.fetcher.transport = self.original
        return False

    def _transport(self, url: str, headers: dict[str, str], timeout: float) -> Response:
        # The fetcher asks a robots.txt redirect target straight after the redirect, so a hop counts once.
        hop, self.hop = self.hop, None
        kind = refused_host(_host(url))
        if kind:
            self.refused.append(url)
            raise Blocked(f"{url}: {REFUSED_WHY[kind]}")
        key = _key(url)
        is_robots = key == hop or urlsplit(url).path == "/robots.txt"
        try:
            resp = self.original(url, headers, timeout)
        except Exception:
            if is_robots:
                self.answers[key] = None
            raise
        if is_robots:
            self.answers[key] = resp
            if resp.status in REDIRECTS and resp.location:
                try:
                    self.hop = _key(urljoin(url, resp.location))
                except ValueError:
                    pass
            if resp.status == 200 and robots_state(resp) == "unreadable":
                # A web page where robots.txt should be: the fetcher would read it as "no rules".
                # Stop here, so the site's page is not asked for.
                raise FetchError(f"{url}: not a robots.txt (a web page)")
        return resp

    def robots(self, origin: str) -> tuple[str, Response | None]:
        """(state, answer) for a host's robots.txt, following the redirects the fetcher followed."""
        url = _key(f"{origin}/robots.txt")
        for _ in range(7):
            resp = self.answers.get(url)
            if resp is None:
                return "unreadable", None
            if resp.status in REDIRECTS and resp.location:
                try:
                    url = _key(urljoin(url, resp.location))
                except ValueError:
                    return "unreadable", None
                continue
            return robots_state(resp), resp
        return "unreadable", None


def robots_state(resp: Response | None) -> str:
    """read | none (a clean 404: no robots.txt, all allowed) | unreadable."""
    if resp is None:
        return "unreadable"  # no answer: network error, or never asked
    if resp.status == 200:
        if (resp.text or "").lstrip("\ufeff \t\r\n").startswith("<"):
            return "unreadable"  # a web page where robots.txt should be, whatever content type it claims
        return "read"
    if resp.status in (404, 410):
        return "none"
    return "unreadable"  # 401, 403, 429, 5xx, redirects that went nowhere


def probe_site(seed: str | Seed, fetcher: PoliteFetcher, watch: _Watch | None = None) -> SiteResult:
    """Look at one site. `watch` is shared by a whole run, so a host's robots.txt is asked for once.

    It never raises for anything a site or a seed list can do: a bad address or an unexpected error becomes a
    skipped result with the reason, so one odd site cannot stop a run."""
    seed = seed if isinstance(seed, Seed) else Seed(url=seed)
    raw = seed.url.strip()
    try:
        start = _site_url(raw)
        res = SiteResult(site=start, host=host_of(start), source_name=seed.name, kind=seed.kind)
    except ValueError:
        return _skip(SiteResult(site=raw, host="", source_name=seed.name, kind=seed.kind), "unreachable", "not a web address")
    try:
        return _probe(res, start, fetcher, watch)
    except Exception as e:  # noqa: BLE001 (the run goes on; this site proposes nothing)
        log.exception("seed finder: unexpected error at %s", start)  # keep the traceback: it may be our bug
        blank = SiteResult(site=start, host=res.host, source_name=seed.name, kind=seed.kind)
        return _skip(blank, "error", f"could not be read ({type(e).__name__}: {str(e)[:200]})")


def _probe(res: SiteResult, start: str, fetcher: PoliteFetcher, watch: _Watch | None) -> SiteResult:
    start_host = urlsplit(start).hostname or ""
    refused = refused_host(start_host)
    if refused:
        return _skip(res, refused, REFUSED_WHY[refused])
    if urlsplit(start).scheme not in ("http", "https") or not start_host:
        return _skip(res, "unreachable", "not a web address")
    if is_private_host(start_host):
        return _skip(res, "blocked", "a private or local address; never fetched")

    watch = watch or _Watch(fetcher)
    before, known = len(watch.refused), set(watch.answers)
    with watch:
        try:
            page = fetcher.get(start)
        except FetchError as e:  # Blocked, SourceBlocked, HostResting, PageRefused, 404, network
            if len(watch.refused) > before:
                kind = refused_host(_host(watch.refused[-1])) or "blocked"
                return _skip(res, kind, f"leads to {REFUSED_WHY.get(kind, 'a host that is never fetched')}")
            unreadable = [r for u, r in watch.answers.items()
                          if u not in known and (r is None or (r.status not in REDIRECTS and robots_state(r) == "unreadable"))]
            # A host's robots.txt is asked for once a run: for an earlier read, follow its own redirects.
            own = [watch.robots(_origin(u)) for u in known if u.endswith("/robots.txt") and host_of(u) == res.host]
            unreadable += [r for state, r in own if state == "unreadable"]
            if unreadable:
                last = unreadable[-1]
                res.robots = {"state": "unreadable", "http_status": last.status if last else None}
                return _skip(res, "robots-unreadable", f"robots.txt could not be read ({e})")
            return _skip(res, _kind_of(str(e)), str(e))

    final = _site_url(page.final_url or start)
    if refused_host(_host(final)):
        return _skip(res, refused_host(_host(final)) or "blocked", "leads to a host that is never fetched")
    # The rules of the host that served the page, and of the host we first asked, must both be readable.
    state, robots = watch.robots(_origin(final))
    first_state = watch.robots(_origin(start))[0] if _origin(start) != _origin(final) else state
    res.robots = {"state": state, "http_status": robots.status if robots else None}
    if "unreadable" in (state, first_state):
        res.robots["state"] = "unreadable"
        return _skip(res, "robots-unreadable", "robots.txt could not be read")
    robots_text = robots.text if robots is not None and state == "read" else ""
    parser = Robots()
    parser.parse(robots_text.splitlines())

    ctype = (page.content_type or "").lower()
    if ctype and "html" not in ctype and "xml" not in ctype:
        return _skip(res, "not-html", f"the page is {ctype}")

    res.final_url = final
    html = (page.text or "")[:MAX_HTML]
    parsed = _Page()
    try:
        parsed.feed(html)
        parsed.close()
    except Exception as e:  # noqa: BLE001 (a broken page proposes what was read before it broke)
        log.warning("seed finder: %s did not parse cleanly (%s)", final, type(e).__name__)
    base = (_clean_url(final, parsed.base) if parsed.base else None) or final  # a broken <base> is ignored
    nodes = extract_jsonld(html)
    site_host = host_of(final)
    optout = getattr(fetcher, "optout", None)

    def keep(u: str | None) -> bool:
        if not u:
            return False
        host = _host(u)
        if not host:
            return False
        if refused_host(host):
            res.refused_links += 1
            return False
        if is_private_host(host):
            return False
        return not (optout is not None and optout.url_blocked(u))

    def allowed(u: str) -> bool | None:
        # Only our own host's rules say anything about this URL.
        return parser.can_fetch(ROBOTS_AGENT, u) if host_of(u) == site_host else None

    # feeds
    feeds: dict[str, dict[str, Any]] = {}

    def add_feed(u: str | None, kind: str | None, found: str, title: str = "") -> None:
        if not u or not kind or u in feeds or not keep(u):
            return
        feeds[u] = {"url": u, "kind": kind, "found_in": found, "title": _short(title, 80),
                    "same_host": host_of(u) == site_host, "robots_allows": allowed(u), "switch": "off"}

    for l in parsed.links:
        if "alternate" in l.get("rel", "").lower().split():
            u = _clean_url(base, l["href"])
            add_feed(u, _feed_kind(l, l["href"], u or ""), "link-alternate", l.get("title", ""))
    for a in parsed.anchors:
        u = _clean_url(base, a["href"])
        if u:
            add_feed(u, _feed_kind(a, a["href"], u), "anchor")
    res.feeds = sorted(feeds.values(), key=lambda f: f["url"])

    # schema.org events
    events: dict[tuple, dict[str, Any]] = {}
    for node in nodes:
        for d in _walk(node):
            ts = [t for t in types_of(d) if _is_event_type(t)] if "@type" in d else []
            if not ts:
                continue
            ev_url = _clean_url(final, d["url"]) if isinstance(d.get("url"), str) else None
            start_date = d.get("startDate") if isinstance(d.get("startDate"), str) else None
            item = {"format": "jsonld", "type": ts[0], "name": _short(d.get("name")),
                    "start_date": _short(start_date, 40), "url": ev_url if keep(ev_url) else None}
            events.setdefault((item["type"], item["name"], item["start_date"], item["url"]), item)
    for t in parsed.microdata:
        events.setdefault(("microdata", t, len(events)), {"format": "microdata", "type": t, "name": None,
                                                         "start_date": None, "url": None})
    res.event_blocks = list(events.values())

    # event sitemaps: named in robots.txt, or linked from the page. Not fetched here.
    sitemaps: dict[str, dict[str, Any]] = {}

    def add_sitemap(u: str | None, found: str) -> None:
        if not u or u in sitemaps:
            return
        p = urlsplit(u)
        if not EVENT_SITEMAP.search(f"{p.path}?{p.query}") or not keep(u):
            return
        sitemaps[u] = {"url": u, "found_in": found, "same_host": host_of(u) == site_host, "robots_allows": allowed(u),
                       "switch": "off"}

    for line in robots_text.splitlines():
        m = re.match(r"\s*sitemap\s*:\s*(\S+)", line.split("#", 1)[0], re.I)
        if m:
            add_sitemap(_clean_url(final, m.group(1)), "robots.txt")
    for l in parsed.links:
        if "sitemap" in l.get("rel", "").lower().split():
            add_sitemap(_clean_url(base, l["href"]), "home-link")
    for a in parsed.anchors:
        u = _clean_url(base, a["href"])
        if u and re.search(r"sitemap[^/]*\.(xml|txt)(\.gz)?$|sitemap[^/]*/?$", urlsplit(u).path, re.I):
            add_sitemap(u, "home-link")
    res.event_sitemaps = sorted(sitemaps.values(), key=lambda s: s["url"])

    # business social handles, as text. Anchors first; schema.org sameAs on anything that is not a Person.
    handles: dict[tuple[str, str], dict[str, Any]] = {}

    def add_handle(link: str | None, found: str) -> None:
        h = social_handle(link) if link else None
        if h is None or h in handles:
            return
        if optout is not None and optout.handle_blocked(h[1]):
            return
        handles[h] = {"platform": h[0], "handle": h[1], "found_in": found, "text_only": True}

    for a in parsed.anchors:
        add_handle(a["href"], "link")
    for node in nodes:
        for d in _walk(node):
            if "Person" in types_of(d):
                continue
            same = d.get("sameAs")
            for v in same if isinstance(same, list) else [same]:
                if isinstance(v, str):
                    add_handle(v, "schema.org sameAs")
    res.social_handles = sorted(handles.values(), key=lambda h: (h["platform"], h["handle"]))
    return res


def _kind_of(message: str) -> str:
    low = message.lower()
    if "social platform" in low:
        return "social-host"
    if "robots.txt" in low and ("disallow" in low or "asks for" in low):
        return "robots-disallows"
    if "opted out" in low:
        return "opted-out"
    if any(w in low for w in ("source stopped", "pushed back", "resting", "switched off", "never read", "private address")):
        return "blocked"
    return "unreachable"


def _skip(res: SiteResult, kind: str, why: str) -> SiteResult:
    res.status, res.reason_kind, res.skipped_because = "skipped", kind, why
    log.warning("seed finder skipped %s: %s", res.site, why)
    return res


# ------------------------------------------------------------------ all sites

@dataclass
class ProbeReport:
    generated_at: str
    sites: list[SiteResult] = field(default_factory=list)

    def counts(self) -> dict[str, int]:
        ok = [s for s in self.sites if s.status == "proposed"]
        return {
            "sites": len(self.sites),
            "probed": len(ok),
            "skipped": len(self.sites) - len(ok),
            "refused_social": sum(1 for s in self.sites if s.reason_kind == "social-host"),
            "refused_google": sum(1 for s in self.sites if s.reason_kind == "google-host"),
            "robots_unreadable": sum(1 for s in self.sites if s.reason_kind == "robots-unreadable"),
            "errors": sum(1 for s in self.sites if s.reason_kind == "error"),
            "feeds": sum(len(s.feeds) for s in ok),
            "event_blocks": sum(len(s.event_blocks) for s in ok),
            "event_sitemaps": sum(len(s.event_sitemaps) for s in ok),
            "social_handles": sum(len(s.social_handles) for s in ok),
            "refused_links": sum(s.refused_links for s in ok),
            "rows": len(self.rows()),
            "rows_switched_on": 0,
        }

    def rows(self) -> list[dict[str, Any]]:
        day = self.generated_at[:10]
        return [r for s in self.sites for r in s.rows(day)]

    def as_dict(self) -> dict[str, Any]:
        return {
            "kind": "seed-proposal",
            "version": 1,
            "generated_at": self.generated_at,
            "note": PROPOSAL_NOTE,
            "enabled_sources": [],
            "counts": self.counts(),
            "row_columns": list(ROW_COLUMNS) + ["approved"],
            "rows": self.rows(),
            "sites": [s.as_dict() for s in self.sites],
        }

    def lines(self) -> list[str]:
        """Skip and refuse log, one line each."""
        return [f"skipped {s.site}: {s.skipped_because}" for s in self.sites if s.status == "skipped"]


def probe_sites(seeds: Iterable[str | Seed], fetcher: PoliteFetcher, now: datetime) -> ProbeReport:
    """Look at each distinct address once (www and a trailing slash do not make a new one). Input order is kept."""
    report = ProbeReport(generated_at=now.isoformat())
    watch = _Watch(fetcher)
    seen: set[tuple[str, str, str]] = set()
    for seed in seeds:
        seed = seed if isinstance(seed, Seed) else Seed(url=seed)
        if not seed.url.strip():
            continue
        try:
            parts = urlsplit(_site_url(seed.url.strip()))
            key = (host_of(parts.geturl()), parts.path.rstrip("/"), parts.query)
        except ValueError:
            key = ("", seed.url.strip(), "")  # a malformed address: probe_site records it as skipped
        if key in seen or not (key[0] or key[1]):
            continue
        seen.add(key)
        report.sites.append(probe_site(seed, fetcher, watch))
    return report


def write_proposal(report: ProbeReport, out: Path) -> Path:
    """Write the proposal file, and only that. Never a source list, config or database."""
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report.as_dict(), indent=2, ensure_ascii=False) + "\n")
    return out


# ------------------------------------------------------------------ the list of known sites

URL_COLUMNS = ("site_url", "website", "url", "url_or_handle")


# The last part of the host name is letters, or an encoded (punycode) ending: "xn--p1ai".
WEB_ADDRESS = re.compile(r"(?:https?://)?[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.(?:[A-Za-z]{2,}|xn--[A-Za-z0-9-]*[A-Za-z0-9])"
                         r"(?::\d+)?(?:[/?#]\S*)?$", re.I)


def _address(text: str) -> str | None:
    """A web address as written in a list, with https:// put in front of a bare name; None for anything else."""
    text = text.strip()
    if not WEB_ADDRESS.match(text):
        return None
    return text if re.match(r"https?://", text, re.I) else f"https://{text}"


def load_sites(files: Iterable[Path | str], left_out: list[str] | None = None) -> list[Seed]:
    """Known websites, from the files named on the command line. Nothing is read from a fixed place.

    - A CSV with a `site_url`, `website`, `url` or `url_or_handle` column (the feed seed list
      `ops/sources/event-feeds.csv` is one): every row with a web address. Its `source_name` or `name` and its
      `kind` are carried into the proposal. The row's own `switch` is not looked at: it says whether the
      hand-found feed is on, not whether the site may be looked at.
    - A CSV with a `db_type` column (the main source list): only rows of type `venue` that are not switched
      off. Ticket sites, datasets and social rows are not venue websites.
    - Any other file: one address per line; `#` starts a comment.
    A bare name (`www.venue.example`) gets https:// in front, in either kind of file. A row or line that has
    something in its address column that is not a web address is left out, logged, and added to `left_out`.
    A row with no address at all is passed over silently. A missing file is an error."""
    seeds: list[Seed] = []
    for f in files:
        p = Path(f)
        if p.suffix.lower() == ".csv":
            with open(p, newline="", encoding="utf-8-sig") as fh:
                for row in csv.DictReader(fh):
                    if "db_type" in row and (row.get("db_type") != "venue" or (row.get("switch") or "").strip() == "off"):
                        continue
                    u = next(((row.get(k) or "").strip() for k in URL_COLUMNS if (row.get(k) or "").strip()), "")
                    if not u:
                        continue
                    name = (row.get("source_name") or row.get("name") or "").strip()
                    if _address(u):
                        seeds.append(Seed(url=_address(u) or u, name=name, kind=(row.get("kind") or "").strip()))
                    else:
                        _left_out(left_out, f"{p.name}: {name or 'a row'}: {u[:80]!r} is not a web address")
        else:
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.split("#", 1)[0].strip()
                if not line:
                    continue
                if _address(line):
                    seeds.append(Seed(url=_address(line) or line))
                else:
                    _left_out(left_out, f"{p.name}: {line[:80]!r} is not a web address")
    return seeds


def _left_out(left_out: list[str] | None, why: str) -> None:
    log.warning("seed finder left out %s", why)
    if left_out is not None:
        left_out.append(why)
