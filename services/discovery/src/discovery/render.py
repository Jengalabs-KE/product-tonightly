"""Headless-browser pages: only for hosts on an allow-list, and the list is empty (plan/10 section 12).

Our page reader is the polite fetcher plus a readability library (trafilatura, in `pages.main_text`).
A few sites only show their text after scripts run. For those, and only those, a headless browser
(Playwright) may open the page. The allow-list lives in the city config:

    [render]
    browser_allow = []      # host names, for example "www.example-venue.co.ke"; empty by default

Nothing here installs or starts a browser. A `BrowserRenderer` is plugged in by deployment once a
host is on the list; until then every page is read as plain HTML. The same rules as the fetcher apply
to a rendered page: robots.txt, opt-outs and the polite gap are checked by the fetcher first, and a
browser never logs in, keeps cookies, solves a check or runs on a social site.
"""

from __future__ import annotations

from typing import Protocol

from .fetch import Response
from .optout import host_of


class BrowserNotAllowed(Exception):
    """The page's host is not on the browser allow-list (the default for every host)."""


class BrowserRenderer(Protocol):
    def render(self, url: str) -> str: ...  # the page's HTML after its scripts ran


class BrowserPolicy:
    def __init__(self, allow: list[str] | None = None, renderer: BrowserRenderer | None = None):
        self.allow = {h.lower().strip() for h in (allow or []) if h.strip()}
        self.renderer = renderer

    def allowed(self, url: str) -> bool:
        return (host_of(url) or "") in self.allow

    def needs_browser(self, url: str, resp: Response, text: str) -> bool:
        """Open the page in a browser only when its host is listed, a renderer is plugged in, the plain
        fetch worked, and the readability reader found next to no text in it."""
        return self.renderer is not None and self.allowed(url) and resp.status == 200 and len(text.strip()) < 200

    def render(self, url: str) -> str:
        if not self.allowed(url):
            raise BrowserNotAllowed(f"{host_of(url)} is not on the browser allow-list")
        if self.renderer is None:
            raise BrowserNotAllowed("no browser is installed (allow-list set, renderer not plugged in)")
        return self.renderer.render(url)
