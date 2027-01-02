"""Headless-browser pages: only for hosts on an allow-list, and the list is empty (plan/10 section 12).

Our page reader is the polite fetcher plus a readability library (trafilatura, in `pages.main_text`).
A few sites only show their text after scripts run. For those, and only those, a headless browser
(Playwright) may open the page. The allow-list lives in the city config:

    [render]
    browser_allow = []      # host names, for example "www.example-venue.co.ke"; empty by default

Playwright is an optional dependency group (`uv sync --group browser`, then `playwright install chromium`
on the server). It is imported only when the allow-list is not empty. When it is not installed, an
allow-listed host is read as plain HTML only, and the run says so once.

The browser (`PlaywrightRenderer`) is a plain launch: our own user agent, the Chromium sandbox on, no extra
launch arguments, no stealth, fingerprint or impersonation package, a fresh context with no cookies, no
service workers and no downloads. Every request it makes, the page itself, its redirects and each script
or data call, goes through the polite fetcher: robots.txt, opt-outs, the clearance list, the per-host gap,
no private addresses, no social or never-read hosts. Requests to any other host, images, fonts, media,
style sheets and anything but GET are refused. A 401, 403, 429, a bot check or a login page stops the
host, exactly as for a plain fetch. A browser never logs in, keeps cookies or solves a check.
"""

from __future__ import annotations

from typing import Any, Protocol
from urllib.parse import urlsplit

from .fetch import USER_AGENT, Blocked, FetchError, Response, SourceBlocked, _login_path, _looks_like_challenge
from .optout import host_of


class BrowserNotAllowed(Exception):
    """The page's host is not on the browser allow-list (the default for every host)."""


class BrowserRenderer(Protocol):
    def render(self, url: str) -> str: ...  # the page's HTML after its scripts ran


#: Packages that get round bot checks by faking a browser or a fingerprint. Never a dependency (tested).
STEALTH_PACKAGES = ("patchright", "playwright-stealth", "browserforge", "impit", "curl-cffi", "camoufox")
#: Request kinds the browser never asks for: we read text, not pictures or styling.
SKIPPED_RESOURCES = {"image", "media", "font", "stylesheet", "websocket", "eventsource", "manifest", "texttrack", "other"}
MAX_SUB_REQUESTS = 20  # per page; the rest are refused
CLOSED_PORT_PROXY = {"server": "http://127.0.0.1:9"}  # port 9 (discard) is closed: nothing goes through it
NAV_TIMEOUT_MS = 60_000


class BrowserPolicy:
    def __init__(self, allow: list[str] | None = None, renderer: BrowserRenderer | None = None, note: str = ""):
        self.allow = {h.lower().strip() for h in (allow or []) if h.strip()}
        self.renderer = renderer
        self.note = note  # why no renderer is plugged in although hosts are listed (shown once per run)

    def allowed(self, url: str) -> bool:
        return (host_of(url) or "") in self.allow

    def needs_browser(self, url: str, resp: Response, text: str) -> bool:
        """Open the page in a browser only when its host is listed, a renderer is plugged in, the plain
        fetch worked, and the readability reader found next to no text in it."""
        return self.renderer is not None and self.allowed(url) and resp.status == 200 and len(text.strip()) < 200

    def render(self, url: str, fetcher: Any = None, first: Response | None = None) -> str:
        if not self.allowed(url):
            raise BrowserNotAllowed(f"{host_of(url)} is not on the browser allow-list")
        if self.renderer is None:
            raise BrowserNotAllowed("no browser is installed (allow-list set, renderer not plugged in)")
        if fetcher is not None and getattr(self.renderer, "takes_fetcher", False):
            return self.renderer.render(url, fetcher=fetcher, first=first)
        return self.renderer.render(url)


def make_policy(allow: list[str] | None, fetcher: Any) -> BrowserPolicy:
    """The run's browser policy. Playwright is imported only when the allow-list is not empty; when it is
    not installed the listed hosts are read as plain HTML and `note` says why."""
    hosts = [h for h in (allow or []) if h.strip()]
    if not hosts:
        return BrowserPolicy([])
    try:
        import playwright.sync_api  # noqa: F401
    except ImportError:
        return BrowserPolicy(hosts, None, note=(
            f"browser allow-list names {', '.join(sorted(hosts))} but Playwright is not installed "
            "(uv sync --group browser); those pages are read as plain HTML only, the browser step is skipped"))
    return BrowserPolicy(hosts, PlaywrightRenderer(fetcher))


class PlaywrightRenderer:
    """A plain Playwright Chromium, every request through the polite fetcher. See the module notes."""

    takes_fetcher = True

    def __init__(self, fetcher: Any, user_agent: str = USER_AGENT, sync_playwright: Any = None):
        self.fetcher = fetcher
        self.user_agent = user_agent
        self._sync_playwright = sync_playwright  # tests pass a fake; nothing else does

    def _launcher(self):
        if self._sync_playwright is not None:
            return self._sync_playwright
        from playwright.sync_api import sync_playwright

        return sync_playwright

    def render(self, url: str, fetcher: Any = None, first: Response | None = None) -> str:
        """`first`: the answer the plain read has just had for this page. The browser is given that one, so the page
        is not asked for twice in one read."""
        fetcher = fetcher or self.fetcher
        page_host = (urlsplit(url).hostname or "").lower()
        state = {"sub": 0, "stop": None, "main": None}

        def handle(route, request=None):
            req = request or route.request
            rurl = req.url
            is_nav = req.is_navigation_request() and req.frame == page.main_frame
            if req.method != "GET" or (req.resource_type in SKIPPED_RESOURCES and not is_nav):
                return route.abort()
            if (urlsplit(rurl).hostname or "").lower() != page_host:
                return route.abort()  # other hosts are never asked, whatever the page wants
            if not is_nav:
                state["sub"] += 1
                if state["sub"] > MAX_SUB_REQUESTS:
                    return route.abort()
            try:
                resp = first if is_nav and first is not None and rurl.split("#")[0] == url.split("#")[0] else fetcher.get(rurl)
            except SourceBlocked as e:
                state["stop"] = e
                return route.abort()
            except (Blocked, FetchError):
                return route.abort()
            if is_nav:
                state["main"] = resp
            ctype = resp.content_type or ("text/html" if is_nav else "application/octet-stream")
            return route.fulfill(status=resp.status, body=resp.text, headers={"content-type": ctype})

        with self._launcher()() as p:
            # A proxy that points at a closed local port: anything the route handler does not answer itself
            # (WebRTC, preconnect, anything Playwright's routing misses) cannot reach the network. Requests
            # answered by `route.fulfill` never use it.
            browser = p.chromium.launch(headless=True, chromium_sandbox=True, proxy=CLOSED_PORT_PROXY)
            try:
                context = browser.new_context(user_agent=self.user_agent, accept_downloads=False,
                                              service_workers="block", java_script_enabled=True)
                context.route("**/*", handle)
                # `route` does not see WebSocket connections: every one is closed, to any host.
                context.route_web_socket("**/*", lambda ws: ws.close())
                page = context.new_page()
                page.goto(url, wait_until="networkidle", timeout=NAV_TIMEOUT_MS)
                html = page.content()
                final = page.url
            finally:
                browser.close()
        if state["stop"] is not None:
            raise state["stop"]
        if state["main"] is None:
            raise FetchError(f"{url}: the browser could not open the page under our rules")
        if _login_path(urlsplit(final).path) or _looks_like_challenge(html.lower()):
            fetcher.stop_host(url, 200, html, final_url=final)  # raises SourceBlocked and rests the host
        return html
