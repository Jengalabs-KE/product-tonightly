"""The web side of the TikTok Creative Center trend-counts job: one careful, logged-out reader.

Rules this client keeps (TIKTOK_TRENDS.md):
- plain GET, an honest user agent, no cookies, no browser, no Authorization or signed header;
- robots.txt read at run time, before any page;
- redirects are never followed; a 401, 403, redirect, CAPTCHA or block page stops the run;
- 429 and 5xx back off, then give up; a small page cap and a long fixed pause between requests.

The transport is injected, so tests never touch the network.
"""

from __future__ import annotations

import time
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Protocol
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

USER_AGENT = "PlansyTrendCounts/0.1 (trend counts only; honours robots.txt)"
ROBOTS_AGENT = "PlansyTrendCounts"
# The only headers ever sent. Nothing is added per request: no cookie, token or signature.
HEADERS: Mapping[str, str] = {"User-Agent": USER_AGENT, "Accept": "text/html"}
FORBIDDEN_HEADERS = frozenset({"cookie", "authorization", "x-bogus", "x-gnarly", "x-tt-params", "mstoken",
                               "x-secsdk-csrf-token", "x-tt-token", "signature", "x-signature"})

PAUSE_SECONDS = 30.0  # fixed pause between any two requests
MAX_PAGES = 3  # trend pages per run
BACKOFF_SECONDS = (60.0, 120.0, 240.0)  # waits after a 429 or 5xx; then the run gives up
MAX_RETRY_AFTER = 600.0
TIMEOUT_SECONDS = 30.0

LOGIN_MARKERS = ("login", "log-in", "signin", "sign-in", "passport", "/auth", "account")
BLOCK_MARKERS = (
    "captcha", "verify you are human", "verify you're human", "are you a robot", "unusual traffic",
    "access denied", "security check", "request blocked", "secsdk-captcha", "slide to verify",
)


@dataclass(frozen=True)
class Response:
    status: int
    url: str
    headers: Mapping[str, str] = field(default_factory=dict)
    body: str = ""


class Transport(Protocol):
    def __call__(self, url: str, headers: Mapping[str, str]) -> Response: ...


class Stop(Exception):
    """The site said no (robots.txt, 401, 403, login redirect, CAPTCHA or block page). Stop the run."""


class GaveUp(Exception):
    """429 or 5xx kept coming after every back-off. Try again at the next scheduled run."""


class NoPublicRoute(Exception):
    """The trend data is not on a public, logged-out page this job may read."""


def check_headers(headers: Mapping[str, str]) -> None:
    """Refuse to send a cookie, a token or a signed header, whoever asks."""
    bad = [k for k in headers if k.lower() in FORBIDDEN_HEADERS]
    if bad:
        raise ValueError(f"refusing to send header(s) {sorted(bad)}")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001, ANN201
        return None  # a 3xx comes back as an HTTPError and is handled as a response


def urllib_transport(url: str, headers: Mapping[str, str]) -> Response:
    """The real transport: standard library, no cookie jar, redirects not followed."""
    if urlsplit(url).scheme != "https":
        raise ValueError("https only")
    check_headers(headers)
    opener = urllib.request.build_opener(_NoRedirect())
    req = urllib.request.Request(url, headers=dict(headers), method="GET")  # noqa: S310 (https checked above)
    try:
        with opener.open(req, timeout=TIMEOUT_SECONDS) as r:
            body = r.read(2_000_000).decode("utf-8", "replace")
            return Response(r.status, r.geturl(), dict(r.headers.items()), body)
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read(200_000).decode("utf-8", "replace")
        except Exception:  # noqa: BLE001, S110 (a body we cannot read is just empty)
            pass
        return Response(e.code, url, dict(e.headers.items()) if e.headers else {}, body)


def looks_like_login(url: str) -> bool:
    low = url.lower()
    return any(m in low for m in LOGIN_MARKERS)


def looks_blocked(body: str) -> bool:
    low = body[:200_000].lower()
    return any(m in low for m in BLOCK_MARKERS)


class Client:
    """Reads robots.txt, then at most `max_pages` pages, with a fixed pause between requests."""

    def __init__(
        self,
        transport: Transport,
        *,
        sleep: Callable[[float], None] = time.sleep,
        pause: float = PAUSE_SECONDS,
        max_pages: int = MAX_PAGES,
        backoff: tuple[float, ...] = BACKOFF_SECONDS,
    ) -> None:
        self.transport = transport
        self.sleep = sleep
        self.pause = pause
        self.max_pages = max_pages
        self.backoff = backoff
        self.requests = 0
        self.pages = 0
        self._robots: dict[str, RobotFileParser] = {}

    def _get(self, url: str) -> Response:
        if self.requests:
            self.sleep(self.pause)
        check_headers(HEADERS)
        self.requests += 1
        return self.transport(url, dict(HEADERS))

    def _get_with_backoff(self, url: str) -> Response:
        waits = list(self.backoff)
        while True:
            r = self._get(url)
            if r.status == 429 or 500 <= r.status < 600:
                if not waits:
                    raise GaveUp(f"HTTP {r.status} after {len(self.backoff)} back-offs")
                wait = waits.pop(0)
                ra = _retry_after(r.headers)
                if ra is not None:
                    wait = min(max(wait, ra), MAX_RETRY_AFTER)
                self.sleep(wait)
                continue
            return r

    def robots(self, url: str) -> RobotFileParser:
        parts = urlsplit(url)
        host = f"{parts.scheme}://{parts.netloc}"
        if host in self._robots:
            return self._robots[host]
        r = self._get_with_backoff(f"{host}/robots.txt")
        rp = RobotFileParser()
        if r.status in (401, 403):
            rp.disallow_all = True  # the standard reading: an access-controlled robots.txt means "no"
        elif 300 <= r.status < 400:
            raise Stop(f"robots.txt redirected (HTTP {r.status}); not followed")
        elif 400 <= r.status < 500:
            rp.allow_all = True  # no robots.txt
        else:
            rp.parse(r.body.splitlines())
        self._robots[host] = rp
        return rp

    def allowed(self, url: str) -> bool:
        return self.robots(url).can_fetch(ROBOTS_AGENT, url)

    def page(self, url: str) -> Response:
        if self.pages >= self.max_pages:
            raise Stop(f"page cap of {self.max_pages} reached")
        if not self.allowed(url):
            raise Stop("robots.txt disallows the page")
        self.pages += 1
        r = self._get_with_backoff(url)
        if r.status in (401, 403):
            raise Stop(f"HTTP {r.status}: the page needs a login or refused us")
        if 300 <= r.status < 400:
            loc = _header(r.headers, "location") or ""
            if looks_like_login(loc):
                raise Stop("redirected to a login page")
            raise Stop(f"redirected (HTTP {r.status}); redirects are not followed")
        if r.status != 200:
            raise Stop(f"HTTP {r.status}")
        if looks_like_login(r.url) and r.url != url:
            raise Stop("served a login page")
        if looks_blocked(r.body):
            raise Stop("CAPTCHA or block page")
        return r


def _header(headers: Mapping[str, str], name: str) -> str | None:
    for k, v in headers.items():
        if k.lower() == name:
            return v
    return None


def _retry_after(headers: Mapping[str, str]) -> float | None:
    v = _header(headers, "retry-after")
    if v is None:
        return None
    try:
        return max(0.0, float(v))
    except ValueError:
        return None


class Parser(Protocol):
    def __call__(self, page: Response) -> list[Mapping[str, object]]: ...


def no_public_route(page: Response) -> list[Mapping[str, object]]:
    """The only parser today. We never saw trend data on a logged-out page (TIKTOK_TRENDS.md row 3),
    so no format is invented here."""
    raise NoPublicRoute("the trend list is not in the public page's HTML; no parser is written")
