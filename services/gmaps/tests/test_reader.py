"""The live reader against a fake browser: how it launches, what it sends, what it refuses, and what
stops it. No browser is installed and nothing is asked of any site."""

from __future__ import annotations

import io
import urllib.error

import pytest

from tonightly_gmaps.reader import USER_AGENT, LiveReader, ReaderStopped, ReadFailed

PLACE = "https://www.google.com/maps/place/Test/data=!1"
ROBOTS = b"User-agent: *\nDisallow: /maps/\nAllow: /maps/place/\nAllow: /maps/search/\n"


class Answer(io.BytesIO):
    def __init__(self, body=ROBOTS, url="https://www.google.com/robots.txt", status=200):
        super().__init__(body)
        self.status, self._url = status, url

    def geturl(self):
        return self._url


class Request:
    def __init__(self, url, navigation=False, kind="document", frame=None):
        self.url, self._navigation, self.resource_type, self.frame = url, navigation, kind, frame

    def is_navigation_request(self):
        return self._navigation


class Route:
    def __init__(self, request):
        self.request, self.outcome = request, None

    def abort(self):
        self.outcome = "aborted"

    def continue_(self):
        self.outcome = "sent"


class Response:
    def __init__(self, url, status, headers=None):
        self.url, self.status, self.headers = url, status, headers or {}


class Page:
    def __init__(self, context):
        self.context = context
        self.main_frame = object()
        self.url = "about:blank"
        self.listeners = []

    def on(self, event, fn):
        assert event == "response"
        self.listeners.append(fn)

    def goto(self, url, **kw):
        site = self.context.browser.site
        self.context.browser.routes = []
        route = Route(Request(url, True, frame=self.main_frame))
        self.context.handler(route)
        if route.outcome != "sent":
            raise RuntimeError("navigation aborted")
        for sub in site.get("requests", []):
            r = Route(Request(*sub[:1], navigation=sub[1] == "navigation", kind=sub[1],
                              frame=self.main_frame if sub[1] == "navigation" else None))
            self.context.handler(r)
            self.context.browser.routes.append((sub[0], r.outcome))
        for response in site.get("responses", [Response(url, 200)]):
            for fn in self.listeners:
                fn(response)
        if "error" in site:
            raise site["error"]
        self.url = site.get("url", url)
        return Response(url, site.get("status", 200))

    def wait_for_selector(self, *a, **kw):
        raise RuntimeError("never appeared")

    def wait_for_timeout(self, ms):
        pass

    def content(self):
        return "<h1>Test</h1>"


class Context:
    def __init__(self, browser, kwargs):
        self.browser, self.kwargs, self.closed, self.handler = browser, kwargs, False, None

    def new_page(self):
        return Page(self)

    def route(self, pattern, handler):
        assert pattern == "**/*"
        self.handler = handler

    def close(self):
        self.closed = True


class Browser:
    def __init__(self, site):
        self.site, self.contexts, self.routes, self.closed = site, [], [], False

    def new_context(self, **kw):
        self.contexts.append(Context(self, kw))
        return self.contexts[-1]

    def close(self):
        self.closed = True


class Playwright:
    """Stands for `sync_playwright`."""

    def __init__(self, site=None):
        self.browser = Browser(site or {})
        self.launches = []
        self.chromium = self
        self.exited = False

    def __call__(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.exited = True

    def launch(self, **kw):
        self.launches.append(kw)
        return self.browser


def _reader(site=None):
    pw = Playwright(site)
    reader = LiveReader(playwright=pw, opener=lambda request, timeout: Answer(), settle_ms=0)
    reader.robots()
    return reader, pw


def test_a_plain_launch_with_the_sandbox_on_and_our_own_name():
    reader, pw = _reader()
    reader.read(PLACE)
    reader.read(PLACE)
    reader.close()
    assert pw.launches == [{"headless": True, "chromium_sandbox": True}]  # nothing else: no args, no proxy
    assert [c.kwargs for c in pw.browser.contexts] == [
        {"user_agent": USER_AGENT, "locale": "en-US", "service_workers": "block", "accept_downloads": False}] * 2
    assert all(c.closed for c in pw.browser.contexts)  # no cookie outlives its page
    assert pw.browser.closed and pw.exited
    assert USER_AGENT.startswith("PlansyPlacesBot/")


def test_pictures_are_not_asked_for_and_refused_paths_are_counted():
    site = {"requests": [("https://lh3.googleusercontent.com/p.jpg", "image"), ("https://fonts.example/f", "font"),
                         ("https://www.google.com/maps/preview/place", "xhr"),
                         ("https://www.google.com/maps/place/x", "xhr"),
                         ("https://www.google.com/search?tbm=map", "navigation")]}
    reader, pw = _reader(site)
    reader.read(PLACE)
    assert [o for _, o in pw.browser.routes] == ["aborted", "aborted", "sent", "sent", "aborted"]
    assert reader.background_disallowed == 1


@pytest.mark.parametrize("url", ["https://www.google.com/search?q=x", "https://example.com/maps/place/x",
                                 "https://www.google.com/maps/dir/a/b"])
def test_only_place_pages_and_searches_are_opened(url):
    reader, pw = _reader()
    with pytest.raises(ReadFailed):
        reader.read(url)
    assert pw.launches == []


@pytest.mark.parametrize("status", [401, 403, 429])
def test_a_pushback_status_stops(status):
    reader, _ = _reader({"status": status, "responses": [Response(PLACE, status)]})
    with pytest.raises(ReaderStopped, match=f"HTTP {status}"):
        reader.read(PLACE)


def test_a_pushback_on_a_background_request_stops():
    reader, _ = _reader({"responses": [Response("https://www.google.com/maps/preview/x", 429)]})
    with pytest.raises(ReaderStopped, match="429"):
        reader.read(PLACE)


def test_another_site_answering_403_is_not_the_wall():
    reader, _ = _reader({"responses": [Response("https://ads.example/x", 403)]})
    assert reader.read(PLACE).url == PLACE


@pytest.mark.parametrize("to, why", [("https://consent.google.com/m", "consent"),
                                     ("https://accounts.google.com/x", "login"),
                                     ("https://www.google.com/sorry/index", "CAPTCHA")])
def test_being_sent_to_a_wall_stops(to, why):
    by_redirect = {"responses": [Response(PLACE, 302, {"location": to})], "error": RuntimeError("x")}
    by_script = {"requests": [(to, "navigation")]}
    ended_there = {"url": to}
    for site in (by_redirect, by_script, ended_there):
        reader, pw = _reader(site)
        with pytest.raises(ReaderStopped, match=why):
            reader.read(PLACE)
        assert pw.browser.contexts[0].closed
        if "requests" in site:
            assert pw.browser.routes == [(to, "aborted")]  # the wall page is not even loaded


@pytest.mark.parametrize("site, why", [({"error": TimeoutError("slow")}, "did not load"),
                                       ({"status": 500}, "HTTP 500"),
                                       ({"url": "https://www.google.com/maps"}, "somewhere other")])
def test_a_page_that_cannot_be_read(site, why):
    reader, _ = _reader(site)
    with pytest.raises(ReadFailed, match=why):
        reader.read(PLACE)


def _refused(code):
    def opener(request, timeout):
        raise urllib.error.HTTPError(request.full_url, code, "no", {}, None)

    return opener


def test_robots_is_read_with_our_name():
    asked = []

    def opener(request, timeout):
        asked.append((request.full_url, request.get_header("User-agent")))
        return Answer()

    robots = LiveReader(opener=opener).robots()
    assert asked == [("https://www.google.com/robots.txt", USER_AGENT)]
    assert not robots.can_fetch(USER_AGENT, "https://www.google.com/maps/preview")


def _down(request, timeout):
    raise urllib.error.URLError("down")


@pytest.mark.parametrize("opener, error", [
    (_refused(401), ReaderStopped), (_refused(403), ReaderStopped), (_refused(429), ReaderStopped),
    (_refused(500), ReadFailed), (_refused(404), ReadFailed), (_down, ReadFailed),
    (lambda r, timeout: Answer(url="https://consent.google.com/m"), ReaderStopped),
    (lambda r, timeout: Answer(url="https://www.google.com/other"), ReadFailed),
    (lambda r, timeout: Answer(body=b"<html>hello</html>"), ReadFailed),
])
def test_robots_that_cannot_be_read(opener, error):
    with pytest.raises(error):
        LiveReader(opener=opener).robots()
