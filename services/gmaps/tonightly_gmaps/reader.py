"""The two readers: a plain headless browser, and saved pages for tests and dry runs.

The live reader is a plain Playwright for Python launch and nothing more:
  * our own user agent, never a disguise; no stealth or fingerprint package; no proxy; no login;
  * Chromium's sandbox on (it needs the container: Dockerfile, seccomp-chromium.json);
  * a new, empty browser context for every page, thrown away after it, so no cookie is kept;
  * robots.txt read when the run starts (the job opens nothing it does not allow);
  * a 401, 403 or 429, or being sent to a consent, login or CAPTCHA page, stops the whole run. That
    wall page is not even loaded, and nothing is ever clicked, typed or solved.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol
from urllib.parse import urlsplit

from . import parse
from ._reuse import Robots
from .record import HOST, PLACE_PATH, SEARCH_PATH

USER_AGENT = "PlansyPlacesBot/0.1 (public place pages only; honours robots.txt and takedowns)"
STOP_STATUSES = (401, 403, 429)
ROBOTS_URL = f"https://{HOST}/robots.txt"
ROBOTS_MAX_BYTES = 500_000
# Not needed for any fact, so never asked for.
UNWANTED = frozenset(("image", "media", "font"))


class ReaderStopped(Exception):
    """The site pushed back (401, 403, 429, CAPTCHA, consent or login wall): stop the whole run."""


class ReadFailed(Exception):
    """One page could not be read (a timeout, a server error): skip it and wait longer."""


@dataclass(frozen=True)
class Page:
    url: str  # the address the browser ended on
    html: str


class PlaceReader(Protocol):
    name: str

    def robots(self) -> Robots:
        """robots.txt as it is now. Raises ReadFailed when it cannot be read."""
        ...

    def read(self, url: str) -> Page:
        """One page. The job has already checked the address against robots.txt."""
        ...

    def close(self) -> None: ...


def may_open(url: str) -> bool:
    """The only addresses a run ever opens: place pages and searches on www.google.com."""
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return (parts.scheme == "https" and parts.hostname == HOST
            and parts.path.startswith((PLACE_PATH, SEARCH_PATH)))


def _google(url: str) -> bool:
    host = (urlsplit(url).hostname or "").lower()
    return host == "google.com" or host.endswith(".google.com")


class LiveReader:
    name = "google_maps_live"

    def __init__(self, playwright: Callable | None = None, opener: Callable = urllib.request.urlopen,
                 timeout_ms: int = 45_000, settle_ms: int = 3_000) -> None:
        self._factory = playwright
        self._opener = opener
        self.timeout_ms, self.settle_ms = timeout_ms, settle_ms
        self._manager = self._browser = None
        self._robots: Robots | None = None
        # Requests the page's own script makes to www.google.com paths that robots.txt refuses a
        # crawler. They are what draws the page; they are counted so a run can say so.
        self.background_disallowed = 0

    def robots(self) -> Robots:
        request = urllib.request.Request(ROBOTS_URL, headers={"User-Agent": USER_AGENT})
        try:
            with self._opener(request, timeout=20) as answer:
                final, status = answer.geturl(), answer.status
                body = answer.read(ROBOTS_MAX_BYTES)
        except urllib.error.HTTPError as e:
            if e.code in STOP_STATUSES:
                raise ReaderStopped(f"HTTP {e.code} for robots.txt") from e
            raise ReadFailed(f"robots.txt: HTTP {e.code}") from e
        except (urllib.error.URLError, OSError) as e:
            raise ReadFailed(f"robots.txt could not be fetched ({type(e).__name__})") from e
        wall = parse.wall_in_url(final)
        if wall:
            raise ReaderStopped(f"{wall} for robots.txt")
        if status != 200 or urlsplit(final).hostname != HOST or urlsplit(final).path != "/robots.txt":
            raise ReadFailed(f"robots.txt: unexpected answer (HTTP {status})")
        robots = Robots()
        robots.parse(body.decode("utf-8", "replace").splitlines())
        if not robots.groups:
            raise ReadFailed("robots.txt: no rules in the answer")
        self._robots = robots
        return robots

    def _start(self):
        if self._browser is None:
            factory = self._factory
            if factory is None:
                from playwright.sync_api import sync_playwright  # only a live run needs it

                factory = sync_playwright
            self._manager = factory()
            playwright = self._manager.__enter__()
            self._browser = playwright.chromium.launch(headless=True, chromium_sandbox=True)
        return self._browser

    def read(self, url: str) -> Page:
        if not may_open(url):
            raise ReadFailed("not a place page or search on www.google.com")
        walls: list[str] = []
        try:
            context = self._start().new_context(user_agent=USER_AGENT, locale="en-US", service_workers="block",
                                                accept_downloads=False)
        except Exception as e:  # the browser itself failed: nothing was asked of the site
            raise ReadFailed(f"the browser could not start ({type(e).__name__}: {str(e).splitlines()[0][:200]})") from e
        try:
            page = context.new_page()
            context.route("**/*", lambda route: self._route(route, page, walls))
            page.on("response", lambda response: self._response(response, walls))
            try:
                answer = page.goto(url, wait_until="domcontentloaded", timeout=self.timeout_ms)
                self._settle(page)
                final, html = page.url, page.content()
            except Exception as e:  # playwright's errors have no shared base we can import without it
                if walls:
                    raise ReaderStopped(walls[0]) from e
                raise ReadFailed(f"the page did not load ({type(e).__name__})") from e
        finally:
            context.close()  # and its cookies with it
        if walls:
            raise ReaderStopped(walls[0])
        wall = parse.wall_in_url(final)
        if wall:
            raise ReaderStopped(wall)
        status = answer.status if answer is not None else 200
        if status >= 400:
            raise ReadFailed(f"HTTP {status}")
        if not may_open(final):
            raise ReadFailed("the browser ended somewhere other than a place page or a search")
        return Page(final, html)

    def _settle(self, page) -> None:
        """The page is drawn by script: wait for a name or a result list, then a little longer."""
        try:
            page.wait_for_selector("h1.DUwDvf, a[href*='/maps/place/'], form[action*='consent']",
                                   timeout=self.timeout_ms // 3, state="attached")
        except Exception:  # noqa: S110 - an empty or walled page is judged by what it holds
            pass
        page.wait_for_timeout(self.settle_ms)

    def _route(self, route, page, walls: list[str]) -> None:
        request = route.request
        url = request.url
        if request.is_navigation_request() and request.frame == page.main_frame:
            wall = parse.wall_in_url(url)
            if wall:
                walls.append(wall)
                return route.abort()
            if not may_open(url) or (self._robots is not None and not self._robots.can_fetch(USER_AGENT, url)):
                return route.abort()
        elif request.resource_type in UNWANTED:
            return route.abort()
        elif (self._robots is not None and urlsplit(url).hostname == HOST
              and not self._robots.can_fetch(USER_AGENT, url)):
            self.background_disallowed += 1
        return route.continue_()

    def _response(self, response, walls: list[str]) -> None:
        if not _google(response.url):
            return
        if response.status in STOP_STATUSES:
            parts = urlsplit(response.url)
            walls.append(f"HTTP {response.status} from {parts.hostname}{parts.path[:60]}")
        elif 300 <= response.status < 400:  # a redirect is not routed again: read where it points
            wall = parse.wall_in_url(response.headers.get("location", ""))
            if wall:
                walls.append(wall)

    def close(self) -> None:
        try:
            if self._browser is not None:
                self._browser.close()
        finally:
            if self._manager is not None:
                self._manager.__exit__(None, None, None)
            self._browser = self._manager = None


class FixtureReader:
    """Saved, made-up pages. `<folder>/index.json` maps a part of an address to what "the site" does:
    {"contains": "...", "file": "x.html", "url": "<where the browser ends>"} or {"contains": "...",
    "stop": "<why>"}. `<folder>/robots.txt` stands for Google's. No network."""

    name = "fixtures"

    def __init__(self, folder: Path | str) -> None:
        self.folder = Path(folder)
        self.calls: list[str] = []
        self.pages = json.loads((self.folder / "index.json").read_text(encoding="utf-8"))

    def robots(self) -> Robots:
        path = self.folder / "robots.txt"
        if not path.is_file():
            raise ReadFailed("robots.txt could not be fetched (no saved file)")
        robots = Robots()
        robots.parse(path.read_text(encoding="utf-8").splitlines())
        return robots

    def read(self, url: str) -> Page:
        self.calls.append(url)
        for entry in self.pages:
            if entry["contains"] in url:
                if "stop" in entry:
                    raise ReaderStopped(entry["stop"])
                if "file" not in entry:
                    raise ReadFailed(entry.get("fail", "the page did not load"))
                return Page(entry.get("url", url), (self.folder / entry["file"]).read_text(encoding="utf-8"))
        raise ReadFailed("no saved page")

    def close(self) -> None:
        pass
