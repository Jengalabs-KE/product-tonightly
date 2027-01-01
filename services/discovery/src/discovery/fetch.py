"""Polite, logged-out fetching.

Rules this enforces (repo rules file, hard rule 1, and briefs/B02 rules):
- robots.txt is read and obeyed for every host, including Crawl-delay;
- one request per host at a time, at least `min_interval` seconds apart;
- no cookies, no login, no proxies, no retries around a block: a 401, 403,
  429, a captcha page or a redirect to a login page stops that source;
- opted-out domains and URLs are never fetched;
- the same page is asked for at most once an hour, whichever job asks (page_reads.py).

The network call itself is a `transport` function, so tests and the offline
CLI run the same rules against saved fixtures.
"""

from __future__ import annotations

import ipaddress
import json
from datetime import datetime, timedelta, timezone
import socket
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Protocol
from urllib.parse import urljoin, urlsplit, urlunsplit
from .robots import Robots as RobotFileParser  # RFC 9309 longest match, not first match
from .sites import is_luma_url, no_parser_site

from .optout import OptOutList, host_of
from .page_reads import LastRead, PageReads, page_key


#: The only answers that say a page is gone. Any other error (a server fault, "too many requests", "bad gateway",
#: a rule of ours) says nothing about the event or the place.
GONE = frozenset({404, 410})


def gone_code(e: Exception) -> int | None:
    """404 or 410 when the site itself said that this page is gone; None for every other failure."""
    status = getattr(e, "status", None)
    return status if status in GONE else None


def _bare(host: str) -> str:
    """A host name without `www.`, lower case, no trailing dot: www.x.example and x.example are one host."""
    return (host or "").strip("[]").lower().rstrip(".").removeprefix("www.")


USER_AGENT = "PlansyDiscoveryBot/0.2 (public pages only; honours robots.txt and opt-outs)"
ROBOTS_AGENT = "PlansyDiscoveryBot"

CAPTCHA_MARKERS = (
    "captcha",
    "cf-challenge",
    "challenge-platform",
    "just a moment...",
    "attention required",
    "are you a robot",
    "unusual traffic",
)
LOGIN_MARKERS = ("/login", "/signin", "/sign-in", "/accounts/login", "/auth/")
# Social platforms come in through their official APIs only (plan/10 section 4), never by fetching their
# pages, whatever link leads there (a seed, a ticket or website link the link check follows, a redirect).
SOCIAL_HOSTS = ("instagram.com", "facebook.com", "fb.com", "fb.me", "tiktok.com", "x.com", "twitter.com",
                "threads.net", "threads.com", "linkedin.com", "snapchat.com", "whatsapp.com", "wa.me")
# The official API hosts the social adapters call with a token (plan/10 section 4). Allowed ONLY for a call that
# carries an Authorization header (the adapters send one; nothing else does), never followed through a redirect, and
# with no robots.txt check: robots.txt governs crawlers of public pages, not token-authenticated API calls.
API_HOSTS = ("graph.facebook.com", "graph.instagram.com", "open.tiktokapis.com",
             "www.eventbriteapi.com")  # the Eventbrite API host only; eventbrite web pages stay refused (sites.py)
# pdrdt (Reddit mention counts): the official API host, and the one token address on www.reddit.com. The token
# address takes only a form-encoded POST with an Authorization header; every reddit.com page stays refused (sites.py).
API_HOSTS += ("oauth.reddit.com",)
TOKEN_URLS = ("https://www.reddit.com/api/v1/access_token",)
SERVER_ERRORS_TO_REST = 3  # this many 5xx answers in a row from one host stop it for the rest of the run


def _address(url: str) -> str:
    """The exact address, for the answers kept within a run: only what cannot name another page is evened out
    (the host's letters, no path or "/", the part after #)."""
    p = urlsplit(url)
    return urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path or "/", p.query, ""))


def is_social_host(host: str) -> bool:
    h = (host or "").strip("[]").lower().rstrip(".")
    return any(h == s or h.endswith("." + s) for s in SOCIAL_HOSTS)


def is_api_host(host: str) -> bool:
    h = (host or "").strip("[]").lower().rstrip(".")
    return h in API_HOSTS


def _has_auth(headers: dict[str, str] | None) -> bool:
    return any(k.lower() == "authorization" and v for k, v in (headers or {}).items())


class FetchError(Exception):
    """The page could not be read (network error, 404 and so on). `status`: the site's own answer, if it gave one."""

    def __init__(self, *args, status: int | None = None):
        super().__init__(*args)
        self.status = status


class Blocked(FetchError):
    """We must not fetch this (robots.txt, opt-out). Not an error to retry."""


class RobotsUnread(Blocked):
    """robots.txt could not be read (a timeout, a server error): nothing is fetched now, but nobody said no."""


class ReadRecently(Blocked):
    """Not asked: this page was read less than an hour ago (page_reads.py). `last` says when, and when it may be
    read again. Nothing is known about the page as it is now."""

    def __init__(self, url: str, last: LastRead):
        super().__init__(f"{url}: read {last.minutes} min ago; not looked up again before {last.again_at:%H:%M} UTC")
        self.last = last


class SourceBlocked(FetchError):
    """The site pushed back (403, 429, captcha, login wall). Stop the source; never work around it."""


class PageRefused(SourceBlocked):
    """This page itself sent us to a login page or answered 401 or 403."""


class HostResting(SourceBlocked):
    """Not asked: the host pushed back earlier (this run, or within its rest). Nothing about the page is known."""


@dataclass
class Response:
    url: str
    status: int
    text: str
    content_type: str = ""
    final_url: str = ""
    location: str = ""  # redirect target for 3xx answers
    headers: dict[str, str] = field(default_factory=dict)  # etag and last-modified, lower-case keys
    read_at: datetime | None = None  # when the site gave this answer; a copy kept for the run keeps its own time

    @property
    def not_modified(self) -> bool:
        return self.status == 304


Transport = Callable[[str, dict[str, str], float], Response]


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hand redirects back to PoliteFetcher, which checks robots.txt and opt-outs on every hop."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _http_only_opener() -> urllib.request.OpenerDirector:
    """An opener that can only speak HTTP and HTTPS (no file://, ftp:// or data: handlers)."""
    opener = urllib.request.OpenerDirector()
    for h in (
        urllib.request.HTTPHandler(),
        urllib.request.HTTPSHandler(),
        urllib.request.HTTPDefaultErrorHandler(),
        urllib.request.HTTPErrorProcessor(),
        _NoRedirect(),
    ):
        opener.add_handler(h)
    return opener


_OPENER = _http_only_opener()


KEEP_HEADERS = ("etag", "last-modified", "retry-after", "x-app-usage", "x-page-usage", "x-business-use-case-usage",
                "x-ratelimit-remaining", "x-rate-limit-remaining")
KEEP_HEADERS += ("x-ratelimit-used", "x-ratelimit-reset")  # pdrdt: Reddit's other rate-limit headers
MAX_CRAWL_DELAY = 60.0  # seconds; a host asking for longer is skipped for the run, not waited on
HOST_REST = timedelta(hours=24)  # a host that pushed back rests at least this long (longer if it says so)


def _kept(h) -> dict[str, str]:
    return {k: h.get(k) for k in KEEP_HEADERS if h is not None and h.get(k)}


def _login_path(path: str) -> bool:
    """A login page by whole path segments ("/login", "/accounts/login", "/auth/..."), not an event slug
    that happens to start with "login"."""
    p = "/" + "/".join(x for x in path.lower().split("/") if x) + "/"
    return any(p.startswith(m.rstrip("/") + "/") or f"{m.rstrip('/')}/" in p for m in LOGIN_MARKERS)


def is_private_host(host: str) -> bool:
    """Loopback, private, link-local or reserved addresses and local names are never fetched."""
    h = (host or "").strip("[]").lower().rstrip(".")
    if not h or h == "localhost" or h.endswith((".localhost", ".local", ".internal")):
        return True
    try:
        ip = ipaddress.ip_address(h)
    except ValueError:
        return False
    return not ip.is_global or ip.is_multicast  # private, loopback, link-local, shared (100.64/10), reserved...


def _resolves_private(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False  # the request itself will fail
    return any(is_private_host(i[4][0]) for i in infos)


def _urllib_call(method: str, url: str, headers: dict[str, str], data: bytes | None, timeout: float) -> Response:
    if urlsplit(url).scheme not in ("http", "https"):
        raise Blocked(f"{url}: only http and https are fetched")
    if _resolves_private(urlsplit(url).hostname or ""):
        raise Blocked(f"{url}: points at a private address; never fetched")
    req = urllib.request.Request(url, headers=headers, data=data, method=method)
    try:
        with _OPENER.open(req, timeout=timeout) as resp:  # noqa: S310 (http/https only, checked)
            body = resp.read(5_000_000)
            charset = resp.headers.get_content_charset() or "utf-8"
            return Response(
                url=url,
                status=resp.status,
                text=body.decode(charset, errors="replace"),
                content_type=resp.headers.get("Content-Type", ""),
                final_url=resp.geturl(),
                headers=_kept(resp.headers),
            )
    except urllib.error.HTTPError as e:
        body = e.read(200_000).decode("utf-8", errors="replace") if e.fp else ""
        location = e.headers.get("Location", "") if e.headers else ""
        return Response(url=url, status=e.code, text=body, final_url=url, location=location, headers=_kept(e.headers))
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise FetchError(f"{url}: {e}") from e


def urllib_transport(url: str, headers: dict[str, str], timeout: float) -> Response:
    """Plain urllib GET, no redirects followed. No cookie jar, so nothing logged-in is ever sent."""
    return _urllib_call("GET", url, headers, None, timeout)


def urllib_post_transport(url: str, headers: dict[str, str], body: bytes, timeout: float) -> Response:
    """Plain urllib POST (a JSON body), no redirects followed."""
    return _urllib_call("POST", url, headers, body, timeout)


PostTransport = Callable[[str, dict[str, str], bytes, float], Response]


class Fetcher(Protocol):
    def get(self, url: str) -> Response: ...

    # Token-authenticated API adapters also call `post(url, headers=..., json_body=...)` where the fetcher has it.


@dataclass
class PoliteFetcher:
    transport: Transport = urllib_transport
    post_transport: PostTransport = urllib_post_transport
    optout: OptOutList = field(default_factory=OptOutList)
    min_interval: float = 5.0
    timeout: float = 20.0
    user_agent: str = USER_AGENT
    sleep: Callable[[float], None] = time.sleep
    clock: Callable[[], float] = time.monotonic
    _robots: dict[str, RobotFileParser | None] = field(default_factory=dict)
    _robots_unread: set[str] = field(default_factory=set)  # hosts whose robots.txt could not be read this run
    _last: dict[str, float] = field(default_factory=dict)
    _blocked_hosts: set[str] = field(default_factory=set)
    _pages: dict[str, Response] = field(default_factory=dict)
    _server_errors: dict[str, int] = field(default_factory=dict)
    log: list[str] = field(default_factory=list)
    #: hosts resting after a pushback, from earlier runs: {host: until (aware datetime)}
    cooldowns: dict[str, datetime] = field(default_factory=dict)
    #: called as on_block(host, reason, until) so the rest outlives this process (store.block_host)
    on_block: Callable[[str, str, datetime], None] | None = None
    #: asked for a host right before each request: until when it rests (`store.host_rest`). So a "no" that another
    #: job or Tilly's reader got a minute ago counts here too
    rest_of: Callable[[str], datetime | None] | None = None
    #: brings the opt-out list up to date right before each request (`store.load_optouts_into`): a no given while
    #: a long run is under way counts from the next request
    fresh_optouts: Callable[[OptOutList], None] | None = None
    #: keep good responses for the rest of the run, so each page is fetched once per run
    cache: bool = True

    max_redirects: int = 5
    #: hosts that are never fetched, by any path (a ticket site that is switched off); subdomains included
    held_hosts: set[str] = field(default_factory=set)
    #: the one job this fetcher works for (its source id). Only a no-parser site that names this same job
    #: (sites.Site.job) opens; a discovery source's id alone never does.
    job: str | None = None

    #: the hourly limit per page. On its own it holds for this fetcher; a job with a database gives it
    #: `store.page_reads()`, and then it holds for every job and for Tilly's page reader too
    reads: PageReads = field(default_factory=PageReads)

    #: while set (`only_host`), no redirect hop, robots.txt redirect or cached page may leave this host
    _only: str = ""

    @contextmanager
    def only_host(self, host: str):
        """Inside, every request stays on `host` (www. ignored): a redirect to another host is refused
        before that host is asked anything. Used by sources whose clearance is for one host."""
        was, self._only = self._only, _bare(host)
        try:
            yield self
        finally:
            self._only = was

    _luma_path: str | None = None

    @contextmanager
    def luma_feed(self, url: str):
        """Inside, Luma answers this feed's path only (so lu.ma may redirect it to luma.com). The luma
        adapter alone uses it, after its permission check (D6). Anywhere else a Luma URL is never fetched:
        not a seed line, not a link, not a redirect from another page."""
        was, self._luma_path = self._luma_path, urlsplit(url).path
        try:
            yield self
        finally:
            self._luma_path = was

    _luma_path: str | None = None

    @contextmanager
    def luma_feed(self, url: str):
        """Inside, Luma answers this feed's path only (so lu.ma may redirect it to luma.com). The luma
        adapter alone uses it, after its permission check (D6). Anywhere else a Luma URL is never fetched:
        not a seed line, not a link, not a redirect from another page."""
        was, self._luma_path = self._luma_path, urlsplit(url).path
        try:
            yield self
        finally:
            self._luma_path = was

    def _off_host(self, url: str) -> bool:
        return bool(self._only) and _bare(urlsplit(url).hostname or "") != self._only

    def is_held(self, host: str) -> bool:
        h = (host or "").strip("[]").lower().rstrip(".").removeprefix("www.")
        return any(h == x or h.endswith("." + x) for x in self.held_hosts)

    def get(self, url: str, headers: dict[str, str] | None = None,
            hop_check: Callable[[str], str | None] | None = None) -> Response:
        """GET with every rule applied. `headers` may carry If-None-Match / If-Modified-Since; a 304
        answer to those comes back as a Response whose `not_modified` is true. `hop_check(url)` (the venue
        page clearance list) is asked before every hop, redirects included: a reason back means that hop is
        never fetched (`Blocked`)."""
        if hop_check is None and is_api_host(urlsplit(url).hostname or "") and _has_auth(headers):
            return self._api_call("GET", url, headers, None)
        start = url
        if self._off_host(url):
            raise Blocked(f"{url}: not on {self._only}, the only host this request may use")
        asked: list[str] = []  # every address of this one read
        for _ in range(self.max_redirects + 1):
            cached = self._pages.get(_address(url)) if self.cache else None
            if cached is not None:  # read earlier in this run, here or at the end of a forward: the kept answer
                if self._off_host(cached.final_url or url):
                    raise Blocked(f"{url}: redirects to another host ({_bare(urlsplit(cached.final_url).hostname or '')}); not followed")
                if hop_check is None or (hop_check(url) is None and hop_check(cached.final_url or url) is None):
                    self._answered(asked)
                    self._pages[_address(start)] = cached
                    return cached
            if hop_check is not None:
                why = hop_check(url)
                if why:
                    raise Blocked(f"{url}: {why}; never fetched")
            resp = self._get_one(url, headers, asked)
            if resp.status == 304 and headers:
                self._answered(asked)
                return resp
            if resp.status in (301, 302, 303, 307, 308) and resp.location:
                url = urljoin(url, resp.location)  # the next hop gets every check again
                if self._off_host(url):
                    raise Blocked(f"{start}: redirects to another host ({_bare(urlsplit(url).hostname or '')}); "
                                  "not followed, and that host is not asked")
                # "Changed since?" was asked about the first page. The page behind the forward may be another one, and
                # its "no" would say nothing about the facts we keep: it is read in full.
                headers = {k: v for k, v in (headers or {}).items()
                           if k.lower() not in ("if-none-match", "if-modified-since")} or None
                continue
            if resp.status >= 400:
                raise FetchError(f"{url}: HTTP {resp.status}", status=resp.status)
            if 300 <= resp.status < 400:
                raise FetchError(f"{url}: HTTP {resp.status} without a usable redirect")
            resp.final_url = resp.final_url or url
            self._answered(asked)
            if self.cache:
                self._pages[_address(start)] = self._pages[_address(url)] = resp
            return resp
        raise FetchError(f"{start}: more than {self.max_redirects} redirects")

    def post(self, url: str, headers: dict[str, str] | None = None, json_body: dict | None = None,
             form_body: dict[str, str] | None = None) -> Response:
        """POST a JSON body under the same rules as `get`. Only the official API hosts, with a token, are
        accepted: nothing else on the web is ever sent a POST. `form_body` (a form-encoded body) is only for
        an exact token address in TOKEN_URLS, with an Authorization header."""
        host = urlsplit(url).hostname or ""
        if form_body is not None:
            if not (url in TOKEN_URLS and _has_auth(headers)):
                raise Blocked(f"{url.split('?')[0]}: a form POST is only for an official token address, with credentials")
            return self._api_call("POST", url, headers, None, form_body)
        if not (is_api_host(host) and _has_auth(headers)):
            raise Blocked(f"{url}: POST is only for the official API hosts, with a token")
        return self._api_call("POST", url, headers, json_body)

    def _api_call(self, method: str, url: str, headers: dict[str, str] | None, json_body: dict | None,
                  form_body: dict[str, str] | None = None) -> Response:
        """A token-authenticated call to an official API host (API_HOSTS). Same checks as `_get_one` (private
        address, opt-out, held host, resting host, spacing, server-error back-off) except robots.txt. Never
        cached, never redirected (the token would go with it). A 4xx answer comes back as a Response so the
        adapter can read the platform's error code; 429 rests the host; 5xx raises."""
        parts = urlsplit(url)
        if parts.scheme != "https":
            raise Blocked(f"{url}: API calls go over https only")
        if is_private_host(parts.hostname or ""):
            raise Blocked(f"{url}: points at a private address; never fetched")
        if self.is_held(parts.hostname or ""):
            raise Blocked(f"{url}: this site is switched off until it is approved; never fetched")
        if self.fresh_optouts is not None:
            self.fresh_optouts(self.optout)
        if self.optout.url_blocked(url):
            raise Blocked(f"{url}: opted out")
        host = host_of(url)
        if host in self._blocked_hosts:
            raise HostResting(f"{url}: {host} pushed back earlier in this run; not retrying")
        until = self._resting(host)
        if until is not None and datetime.now(timezone.utc) < until:
            raise HostResting(f"{url}: {host} pushed back before; resting until {until.isoformat()}")
        last = self._last.get(parts.netloc)
        if last is not None:
            wait = self.min_interval - (self.clock() - last)
            if wait > 0:
                self.sleep(wait)
        sent = {"User-Agent": self.user_agent, "Accept": "application/json", **(headers or {})}
        try:
            if method == "POST" and form_body is not None:
                from urllib.parse import urlencode

                sent["Content-Type"] = "application/x-www-form-urlencoded"
                resp = self.post_transport(url, sent, urlencode(form_body).encode(), self.timeout)
            elif method == "POST":
                sent.setdefault("Content-Type", "application/json")
                resp = self.post_transport(url, sent, json.dumps(json_body or {}).encode(), self.timeout)
            else:
                resp = self.transport(url, sent, self.timeout)
        finally:
            self._last[parts.netloc] = self.clock()
        self.log.append(f"{method} {url.split('?')[0]} -> {resp.status}")  # no query: nothing secret in the log
        if resp.status == 429:
            self._check_pushback(host, resp)
        self._note_server_error(host, resp)
        resp.read_at = self.reads.clock()
        if 300 <= resp.status < 400:
            raise FetchError(f"{url.split('?')[0]}: HTTP {resp.status}; API calls are never redirected")
        if resp.status >= 500:
            raise FetchError(f"{url.split('?')[0]}: HTTP {resp.status}")
        resp.final_url = resp.final_url or url
        return resp

    def may_fetch(self, url: str) -> str | None:
        """Why `url` would not be fetched by `get` (None: it may be). Every check `get` makes before the
        request, robots.txt included; nothing but robots.txt is asked. The browser uses this for each of its
        requests."""
        try:
            self._precheck(url)
        except (Blocked, HostResting) as e:
            return str(e)
        return None

    def stop_host(self, url: str, status: int, text: str = "", final_url: str = "", content_type: str = "text/html") -> None:
        """Apply the block-stop to an answer seen some other way (the browser): 401, 403, 429, a bot check
        or a login page stops the host exactly as a plain fetch would (raises SourceBlocked)."""
        self._check_pushback(host_of(url), Response(url=url, status=status, text=text, final_url=final_url or url,
                                                    content_type=content_type))

    def _resting(self, host: str) -> datetime | None:
        """Until when this host rests, by this run or by any other reader on the same database."""
        known = [u for u in (self.cooldowns.get(host), self.rest_of(host) if self.rest_of is not None else None) if u]
        return max(known) if known else None

    def _rest(self, host: str, reason: str, resp: Response) -> None:
        """The host pushed back: nobody asks it again before its rest is over."""
        self._blocked_hosts.add(host)
        rest = HOST_REST
        ra = resp.headers.get("retry-after", "")
        if ra.isdigit():
            rest = max(rest, timedelta(seconds=int(ra)))
        until = datetime.now(timezone.utc) + rest
        self.cooldowns[host] = until
        if self.on_block is not None:
            try:
                self.on_block(host, reason, until)
            except Exception:  # noqa: BLE001 (the run still stops for this host)
                pass

    def _precheck(self, url: str):
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https"):
            raise Blocked(f"{url}: only http and https are fetched")
        if is_private_host(parts.hostname or ""):
            raise Blocked(f"{url}: points at a private address; never fetched")
        if is_social_host(parts.hostname or ""):
            raise Blocked(f"{url}: a social platform; read through its official API only, never fetched")
        if is_api_host(parts.hostname or ""):
            raise Blocked(f"{url}: an official API host; called only by its adapter, with a token, over https")
        never = no_parser_site(url, self.job)
        if never is not None:
            raise Blocked(f"{url}: {never.name} is never read ({never.why_not})")
        if is_luma_url(url) and parts.path != self._luma_path:
            raise Blocked(f"{url}: Luma pages are never read; only the permitted luma feed (D6)")
        if self.is_held(parts.hostname or ""):
            raise Blocked(f"{url}: this site is switched off until it is approved; never fetched")
        if self.fresh_optouts is not None:
            self.fresh_optouts(self.optout)
        if self.optout.url_blocked(url):
            raise Blocked(f"{url}: opted out")
        host = host_of(url)
        if host in self._blocked_hosts:
            raise HostResting(f"{url}: {host} pushed back earlier in this run; not retrying")
        until = self._resting(host)
        if until is not None and datetime.now(timezone.utc) < until:
            raise HostResting(f"{url}: {host} pushed back before; resting until {until.isoformat()}")
        robots = self._robots_for(parts.scheme, parts.netloc)
        if robots is not None and not robots.can_fetch(ROBOTS_AGENT, url):
            if f"{parts.scheme}://{parts.netloc}" in self._robots_unread:
                raise RobotsUnread(f"{url}: robots.txt could not be read; nothing fetched")
            raise Blocked(f"{url}: disallowed by robots.txt")
        delay = robots.crawl_delay(ROBOTS_AGENT) if robots is not None else None
        if delay and delay > MAX_CRAWL_DELAY:
            raise Blocked(f"{url}: robots.txt asks for {delay:.0f} s between requests; skipped this run")
        return parts, host, robots

    def _answered(self, asked: list[str]) -> None:
        for u in {page_key(u): u for u in asked}.values():
            self.reads.answered(u)

    def _get_one(self, url: str, extra: dict[str, str] | None, asked: list[str]) -> Response:
        """One request for a page: every check first, then the hourly limit. `asked` holds the addresses this read
        has asked for already: a forward to another spelling of the same page (http to https, a closing slash)
        is part of the same read, a forward to the very same address is a loop."""
        parts, host, robots = self._precheck(url)
        if _address(url) in [_address(u) for u in asked]:
            raise FetchError(f"{url}: redirects to itself")
        if page_key(url) not in [page_key(u) for u in asked]:
            last = self.reads.claim(url)
            if last is not None:
                raise ReadRecently(url, last)
        asked.append(url)
        resp = self._timed(parts.netloc, robots, url, extra)
        resp.read_at = self.reads.clock()
        self._check_pushback(host, resp)
        self._note_server_error(host, resp)
        return resp

    def _note_server_error(self, host: str, resp: Response) -> None:
        """Back off from a struggling host: after a few 5xx answers in a row, nothing more this run."""
        if resp.status >= 500:
            self._server_errors[host] = self._server_errors.get(host, 0) + 1
            if self._server_errors[host] >= SERVER_ERRORS_TO_REST:
                self._blocked_hosts.add(host)
        else:
            self._server_errors.pop(host, None)

    def _timed(self, netloc: str, robots: RobotFileParser | None, url: str, extra: dict[str, str] | None = None) -> Response:
        interval = self.min_interval
        if robots is not None:
            delay = robots.crawl_delay(ROBOTS_AGENT)
            if delay:
                interval = max(interval, float(delay))
        last = self._last.get(netloc)
        if last is not None:
            wait = interval - (self.clock() - last)
            if wait > 0:
                self.sleep(wait)
        headers = {"User-Agent": self.user_agent, "Accept": "*/*", **(extra or {})}
        try:
            resp = self.transport(url, headers, self.timeout)
        finally:
            self._last[netloc] = self.clock()
        self.log.append(f"GET {url} -> {resp.status}")
        return resp

    def _check_pushback(self, host: str, resp: Response) -> None:
        final = (resp.final_url or resp.url).lower()
        low = resp.text[:20_000].lower() if resp.text else ""
        reason = None
        if resp.status in (401, 403, 407, 429):
            reason = f"HTTP {resp.status}"
        elif resp.status == 503 and any(m in low for m in CAPTCHA_MARKERS):
            reason = "challenge page"
        elif _login_path(urlsplit(final).path) or (resp.location and _login_path(urlsplit(resp.location).path)
        ):
            reason = "redirected to a login page"
        elif resp.status == 200 and "html" in resp.content_type and _looks_like_challenge(low):
            reason = "captcha or bot check"
        if reason:
            self._rest(host, reason, resp)
            kind = PageRefused if resp.status in (401, 403) or "login" in reason else SourceBlocked
            raise kind(f"{resp.url}: {reason}. Source stopped; we do not work around blocks.")

    def _robots_for(self, scheme: str, netloc: str) -> RobotFileParser | None:
        key = f"{scheme}://{netloc}"
        if key in self._robots:
            return self._robots[key]
        rp = RobotFileParser()
        robots_url = f"{key}/robots.txt"
        try:
            resp = self._timed(netloc, None, robots_url)
            hops = 0
            while resp.status in (301, 302, 303, 307, 308) and resp.location and hops < 5:
                nxt = urljoin(robots_url, resp.location)
                np = urlsplit(nxt)
                if (np.scheme not in ("http", "https") or self.optout.url_blocked(nxt) or host_of(nxt) in self._blocked_hosts
                        or is_private_host(np.hostname or "") or is_social_host(np.hostname or "")
                        or self.is_held(np.hostname or "") or self._off_host(nxt)
                        # Luma pages are never read (plan/18 2c), not even as another site's robots.txt.
                        or (is_luma_url(nxt) and not (np.path == "/robots.txt" and self._luma_path is not None))):
                    raise Blocked(f"{robots_url}: redirects somewhere we do not fetch")
                if _login_path(np.path):
                    raise Blocked(f"{robots_url}: redirects to a login page; robots.txt cannot be read")
                resp = self._timed(np.netloc, None, nxt)
                hops += 1
            if 300 <= resp.status < 400:
                resp.status = 503  # could not reach a robots.txt: treat as "fetch nothing"
            final = urlsplit(resp.final_url or "").path
            low = (resp.text or "")[:20_000].lower()
            if resp.status == 200 and (_login_path(final) or _looks_like_challenge(low) or (hops and "<html" in low[:2000])):
                # A login wall, a bot check, or a redirect to a web page: robots.txt cannot be read.
                raise Blocked(f"{robots_url}: not a robots.txt (login wall, bot check or a redirect to a web page)")
        except FetchError as e:
            # Cannot read robots.txt: be careful and fetch nothing from this host.
            if not isinstance(e, (Blocked, SourceBlocked)):
                self._robots_unread.add(key)
            rp.parse(["User-agent: *", "Disallow: /"])
            self._robots[key] = rp
            return rp
        if resp.status in (401, 403, 429):
            rp.parse(["User-agent: *", "Disallow: /"])
            if resp.status == 429:
                self._rest(host_of(key), "HTTP 429 on robots.txt", resp)  # pushback on robots.txt itself
        elif 400 <= resp.status < 500:
            rp.parse([])  # no robots.txt: everything allowed
        elif resp.status >= 500:
            rp.parse(["User-agent: *", "Disallow: /"])
            if not any(m in low for m in CAPTCHA_MARKERS):  # a challenge page is a no, not a fault
                self._robots_unread.add(key)
        else:
            rp.parse(resp.text.splitlines())
        self._robots[key] = rp
        return rp


def _looks_like_challenge(low_html: str) -> bool:
    head = low_html[:5000]
    return ("<title>just a moment" in head) or ("cf-challenge" in head) or ("g-recaptcha" in head and "<form" in head)


def fixture_transport(fixtures_dir: Path | str) -> Transport:
    """Serve saved pages from `<fixtures>/web/index.json` (URL -> file, status, content type).

    Unknown URLs return 404, so robots.txt is "allowed" unless a fixture says otherwise.
    """
    root = Path(fixtures_dir)
    index_path = root / "web" / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {}

    def transport(url: str, headers: dict[str, str], timeout: float) -> Response:
        entry = index.get(url)
        if entry is None:
            entry = index.get(url + "/") if not url.endswith("/") else index.get(url.rstrip("/"))
        if entry is None:
            return Response(url=url, status=404, text="", final_url=url)
        if isinstance(entry, str):
            entry = {"file": entry}
        text = (root / "web" / entry["file"]).read_text() if entry.get("file") else entry.get("text", "")
        etag = entry.get("etag")
        if etag and headers.get("If-None-Match") == etag:
            return Response(url=url, status=304, text="", final_url=url, headers={"etag": etag})
        return Response(
            url=url,
            status=int(entry.get("status", 200)),
            text=text,
            content_type=entry.get("content_type", _guess_type(entry.get("file", ""))),
            final_url=entry.get("final_url", url),
            location=entry.get("location", ""),
            headers={"etag": etag} if etag else {},
        )

    return transport


def _guess_type(name: str) -> str:
    if name.endswith(".ics"):
        return "text/calendar"
    if name.endswith((".xml", ".rss", ".atom")):
        return "application/rss+xml"
    if name.endswith(".json"):
        return "application/json"
    if name.endswith(".txt"):
        return "text/plain"
    return "text/html"
