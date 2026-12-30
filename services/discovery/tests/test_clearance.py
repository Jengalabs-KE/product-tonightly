"""Our public-page reader (plan/19 item 2.5): venue pages only for sites cleared one by one, the fetcher's
rules still on for a cleared site, facts by rules with no copied text, the browser only for an allow-listed
host, and no stealth package anywhere. All offline: a fake web, a fake browser, SQLite."""

from __future__ import annotations

import sys
import tomllib
from pathlib import Path

import pytest

from discovery.adapters import AdapterContext
from discovery.adapters.jsonld import JsonLdAdapter, Seed, parse_seed_line, venue_links
from discovery.clearance import Clearance, GatedFetcher, NotCleared, load_clearance, parse_clearance
from discovery.config import SourceConfig, load_city
from discovery.fetch import USER_AGENT, PoliteFetcher, Response, SourceBlocked
from discovery.models import ItemKind, SourceType
from discovery.normalise import normalise
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.render import STEALTH_PACKAGES, BrowserPolicy, PlaywrightRenderer, make_policy
from discovery.store import Store

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).parent / "fixtures"

CLEAR = """
[[site]]
name = "Kahawa Garden (made up)"
host = "kahawa.example"
allowed_paths = ["/menu", "/events/", "/hours"]
blocked_paths = ["/events/private"]
robots = "test"
terms = "test"
checked = "2026-12-03"
where = "test"
cleared = "yes"
reason = "test site"

[[site]]
name = "Not yet (made up)"
host = "notyet.example"
allowed_paths = []
robots = "test"
terms = "could not be read"
checked = "2026-12-03"
where = "test"
cleared = "no"
reason = "terms unknown"
"""


# ------------------------------------------------------------------ a fake web


class Web:
    """Pages by URL; records every request (so a test can prove a page was never asked)."""

    def __init__(self, pages: dict[str, tuple[int, str] | tuple[int, str, str]]):
        self.pages = pages
        self.asked: list[str] = []

    def __call__(self, url, headers, timeout):
        self.asked.append(url)
        self.headers = headers
        if url.endswith("/robots.txt") and url not in self.pages:
            return Response(url=url, status=404, text="", final_url=url)
        if url not in self.pages:
            return Response(url=url, status=404, text="", final_url=url)
        e = self.pages[url]
        status, text = e[0], e[1]
        loc = e[2] if len(e) > 2 else ""
        return Response(url=url, status=status, text=text, content_type="text/html", final_url=url, location=loc)


def _city():
    return load_city("nairobi", FIXTURES / "config")


def _adapter(tmp_path, web, seeds, now, clearance_text=CLEAR, optout=None, sleep=None, browser=None, min_interval=0):
    if clearance_text is not None:
        (tmp_path / "clear.toml").write_text(clearance_text)
    city = _city()
    optout = optout or OptOutList()
    fetcher = PoliteFetcher(transport=web, optout=optout, min_interval=min_interval,
                            sleep=sleep or (lambda s: None), clock=lambda: 0.0)
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=tmp_path, browser=browser)
    src = SourceConfig("jsonld:test", "jsonld", SourceType.STRUCTURED_MARKUP, "public-page-facts",
                       options={"seeds": seeds, "clearance_file": "clear.toml"})
    return JsonLdAdapter(src, ctx), fetcher


VENUE_PAGE = """<html><head><script type="application/ld+json">
{"@context": "https://schema.org", "@type": "Restaurant", "name": "Kahawa Garden",
 "description": "Our chef Wanjiru makes the best pilau in town, call her on 0722 123 456.",
 "telephone": "+254 20 765 4321",
 "openingHoursSpecification": [{"@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday"],
   "opens": "08:00", "closes": "22:00"}],
 "hasMenu": "https://kahawa.example/menu",
 "acceptsReservations": "https://kahawa.example/book",
 "image": "https://kahawa.example/photo.jpg",
 "address": {"streetAddress": "1 Garden Lane", "addressLocality": "Nairobi"}}
</script></head><body>
<p>Book with our manager on 0711 222 333 or write to owner.private@example.com.</p>
<p>Today's special: slow-cooked goat with kachumbari.</p>
<a href="tel:0711222333">Call</a> <a href="mailto:owner.private@example.com">Mail</a>
</body></html>"""

LINKS_ONLY_PAGE = """<html><body><h1>Kahawa Garden</h1>
<p>Call 0733 444 555 any time, or mail hello.person@example.com.</p>
<a href="/menu/dinner.pdf">Our menu</a>
<a href="https://www.sevenrooms.com/reservations/kahawa">Book a table</a>
<a href="https://wa.me/254700000000">WhatsApp us</a>
</body></html>"""


# ------------------------------------------------------------------ the clearance list


def test_only_the_exact_cleared_host_and_path_are_read():
    c = parse_clearance(CLEAR)
    assert not c.broken
    assert c.why_not("https://kahawa.example/menu") is None
    assert c.why_not("https://kahawa.example/menu/dinner") is None
    assert c.why_not("https://kahawa.example/events/friday") is None
    assert c.why_not("http://kahawa.example/hours") is None
    for url in [
        "https://www.kahawa.example/menu",          # "www." is another host
        "https://shop.kahawa.example/menu",         # a subdomain
        "https://kahawa.example.evil.test/menu",    # a look-alike
        "https://kahawa-example.test/menu",         # a look-alike
        "https://kahawaexample/menu",
        "https://unlisted.example/menu",            # not on the list
        "https://notyet.example/menu",              # listed, not cleared
        "https://kahawa.example/menus",             # not under /menu by whole segments
        "https://kahawa.example/about",             # not a cleared path
        "https://kahawa.example/events/private-dinner",  # a barred path
        "https://kahawa.example/menu/../admin",     # climbing out
        "https://kahawa.example/menu%2f..%2fadmin",  # hidden slash
        "https://kahawa.example:8443/menu",         # another port
        "https://user@kahawa.example/menu",         # a user name
        "ftp://kahawa.example/menu",
    ]:
        assert c.why_not(url), url
    assert "not cleared (terms unknown)" in c.why_not("https://notyet.example/x")


@pytest.mark.parametrize("text", [
    "",                                                         # empty
    "this is [[ not toml",                                      # unreadable
    "[[site]]\nname = 'x'\nhost = 'kahawa.example'\n",          # missing fields
    CLEAR.replace('cleared = "yes"', 'cleared = true'),         # not "yes" or "no"
    CLEAR.replace('host = "kahawa.example"', 'host = "*.kahawa.example"'),  # a pattern, not a host
    CLEAR + CLEAR,                                              # a host listed twice
])
def test_a_broken_clearance_list_clears_nothing(text):
    c = parse_clearance(text)
    assert c.broken and c.why_not("https://kahawa.example/menu").startswith("clearance list unusable")


@pytest.mark.parametrize("clearance_text", [None, "not [[ toml"])
def test_a_missing_or_broken_list_means_no_venue_page_is_read(tmp_path, now, clearance_text):
    web = Web({"https://kahawa.example/menu": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu | menu | Kahawa Garden"], now, clearance_text)
    res = a.collect()
    assert res.items == [] and res.errors == []  # skipped, not an error
    assert web.asked == []  # not even robots.txt
    assert [u for u, _ in a.not_cleared] == ["https://kahawa.example/menu"]
    assert "clearance list unusable" in a.not_cleared[0][1]


def test_uncleared_lookalike_and_unlisted_pages_are_never_fetched_and_are_named(tmp_path, now):
    pages = {u: (200, VENUE_PAGE) for u in (
        "https://kahawa.example/menu", "https://www.kahawa.example/menu", "https://kahawa.example.evil.test/menu",
        "https://notyet.example/events/", "https://unlisted.example/events/")}
    web = Web(pages)
    a, _ = _adapter(tmp_path, web, list(pages), now)
    res = a.collect()
    assert res.errors == []
    assert {i.fields["name"] for i in res.items} == {"Kahawa Garden"}
    assert {u.rsplit("/robots.txt")[0] for u in web.asked} == {"https://kahawa.example", "https://kahawa.example/menu"}
    assert sorted(u for u, _ in a.not_cleared) == sorted(set(pages) - {"https://kahawa.example/menu"})


def test_a_redirect_to_an_uncleared_host_or_path_is_not_followed(tmp_path, now):
    web = Web({
        "https://kahawa.example/menu": (301, "", "https://elsewhere.example/menu"),
        "https://kahawa.example/hours": (302, "", "/about"),
        "https://elsewhere.example/menu": (200, VENUE_PAGE),
        "https://kahawa.example/about": (200, VENUE_PAGE),
    })
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu", "https://kahawa.example/hours"], now)
    res = a.collect()
    assert res.items == [] and res.errors == []
    assert not any(u.startswith("https://elsewhere.example") for u in web.asked)
    assert "https://kahawa.example/about" not in web.asked
    whys = dict(a.not_cleared)
    assert "redirects to https://elsewhere.example/menu" in whys["https://kahawa.example/menu"]
    assert "redirects to https://kahawa.example/about" in whys["https://kahawa.example/hours"]


def test_a_fetcher_that_cannot_check_hops_is_never_used(tmp_path, now):
    asked = []

    class PlainFetcher:  # no hop checks: it could follow redirects unchecked
        def get(self, url, headers=None):
            asked.append(url)
            return Response(url=url, status=200, text=VENUE_PAGE, final_url="https://kahawa.example/menu")

    g = GatedFetcher(PlainFetcher(), parse_clearance(CLEAR))
    with pytest.raises(NotCleared):
        g.get("https://kahawa.example/menu")
    assert asked == []


def test_a_redirect_through_the_budgeted_wrapper_makes_no_request_to_the_other_host(tmp_path, now):
    from discovery.budget import BudgetedFetcher, SourceBudget

    web = Web({
        "https://kahawa.example/menu": (301, "", "https://elsewhere.example/menu"),
        "https://kahawa.example/hours": (302, "", "/about"),
        "https://elsewhere.example/menu": (200, VENUE_PAGE),
        "https://kahawa.example/about": (200, VENUE_PAGE),
    })
    fetcher = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    budget = SourceBudget(max_fetches=10, max_seconds=600)
    g = GatedFetcher(BudgetedFetcher(fetcher, budget), parse_clearance(CLEAR))
    for url in ("https://kahawa.example/menu", "https://kahawa.example/hours"):
        with pytest.raises(NotCleared):
            g.get(url)
    assert not any("elsewhere.example" in u for u in web.asked)
    assert "https://kahawa.example/about" not in web.asked
    assert budget.fetches == 2


def test_the_run_report_names_skipped_pages_without_an_error(tmp_path, now):
    city = _city()
    (tmp_path / "clear.toml").write_text(CLEAR)
    city.sources = [SourceConfig("jsonld:test", "jsonld", SourceType.STRUCTURED_MARKUP, "public-page-facts",
                                 options={"seeds": ["https://notyet.example/events/", "https://kahawa.example/menu"],
                                          "clearance_file": "clear.toml"})]
    web = Web({"https://kahawa.example/menu": (200, VENUE_PAGE), "https://notyet.example/events/": (200, VENUE_PAGE)})
    f = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    report = run(city, "jsonld:test", store=Store(), fetcher=f, optout=OptOutList(), now=now, data_dir=tmp_path,
                 dry_run=True, link_check=False)
    assert report.errors == []
    assert [(u, w) for _, u, w in report.not_cleared] == [
        ("https://notyet.example/events/", "notyet.example is listed but not cleared (terms unknown)")]
    assert report.per_source["jsonld:test"]["not_cleared"] == 1
    assert '"not_cleared"' in report.to_json()
    from discovery.cli import render

    assert "VENUE PAGES NOT CLEARED, NOT READ (1)" in render(report)
    assert not any("notyet.example" in u for u in web.asked)


# ------------------------------------------------------------------ the fetcher's rules still apply


def test_robots_txt_still_bars_a_cleared_path(tmp_path, now):
    web = Web({"https://kahawa.example/robots.txt": (200, "User-agent: *\nDisallow: /menu\n"),
               "https://kahawa.example/menu": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu"], now)
    res = a.collect()
    assert res.items == [] and "https://kahawa.example/menu" not in web.asked
    assert any("robots.txt" in e for e in res.errors)


def test_an_unreadable_robots_txt_means_nothing_is_fetched(tmp_path, now):
    web = Web({"https://kahawa.example/robots.txt": (503, "down"), "https://kahawa.example/menu": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu"], now)
    assert a.collect().items == [] and "https://kahawa.example/menu" not in web.asked


def test_an_opt_out_still_wins_over_clearance(tmp_path, now):
    optout = OptOutList()
    optout.add("domains", "kahawa.example")
    web = Web({"https://kahawa.example/menu": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu"], now, optout=optout)
    res = a.collect()
    assert res.items == [] and "https://kahawa.example/menu" not in web.asked


@pytest.mark.parametrize("status,text", [(403, "no"), (429, "slow down"), (401, "login"),
                                         (200, "<html><head><title>Just a moment...</title></head></html>")])
def test_a_block_stops_the_cleared_host(tmp_path, now, status, text):
    web = Web({"https://kahawa.example/menu": (status, text), "https://kahawa.example/hours": (200, VENUE_PAGE)})
    a, f = _adapter(tmp_path, web, ["https://kahawa.example/menu", "https://kahawa.example/hours"], now)
    res = a.collect()
    assert res.items == [] and "https://kahawa.example/hours" not in web.asked
    assert "kahawa.example" in f.cooldowns


def test_a_login_redirect_stops_the_cleared_host(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (302, "", "https://kahawa.example/login?next=/menu"),
               "https://kahawa.example/hours": (200, VENUE_PAGE)})
    a, f = _adapter(tmp_path, web, ["https://kahawa.example/menu", "https://kahawa.example/hours"], now)
    a.collect()
    assert "https://kahawa.example/hours" not in web.asked and "https://kahawa.example/login?next=/menu" not in web.asked


def test_the_per_host_gap_still_applies(tmp_path, now):
    waits: list[float] = []
    web = Web({"https://kahawa.example/menu": (200, VENUE_PAGE), "https://kahawa.example/hours": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu", "https://kahawa.example/hours"], now,
                    sleep=waits.append, min_interval=5.0)
    a.collect()
    assert len(waits) == 2 and all(w == pytest.approx(5.0) for w in waits)  # robots -> menu -> hours, 5 s apart
    assert web.headers["User-Agent"] == USER_AGENT


# ------------------------------------------------------------------ facts by rules, no copied text


def test_hours_phone_menu_and_booking_are_read_and_no_text_is_copied(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (200, VENUE_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu | hours | Kahawa Garden"], now)
    [raw] = a.collect().items
    f = raw.fields
    assert f["hours"] == ["Mon,Tue 08:00-22:00"]
    assert f["phone"] == "+254 20 765 4321"
    assert f["menu_url"] == "https://kahawa.example/menu"
    assert f["booking_url"] == "https://kahawa.example/book" and f["booking_method"] == "online"
    flat = repr(f)
    for leaked in ("0722 123 456", "0711 222 333", "0711222333", "owner.private", "Wanjiru", "pilau", "goat",
                   "photo.jpg", "kachumbari"):
        assert leaked not in flat, leaked
    place = normalise(raw, _city())
    assert place.phone == "+254207654321" and place.hours == ["Mon,Tue 08:00-22:00"]
    assert "0711" not in repr(place) and "owner.private" not in repr(place) and "pilau" not in repr(place)


def test_a_page_without_markup_gives_links_only_never_text_numbers(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (200, LINKS_ONLY_PAGE)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu | menu | Kahawa Garden"], now)
    [raw] = a.collect().items
    assert raw.kind == ItemKind.PLACE and raw.fields["name"] == "Kahawa Garden"
    assert raw.fields["menu_url"] == "https://kahawa.example/menu/dinner.pdf"
    assert raw.fields["booking_url"] == "https://www.sevenrooms.com/reservations/kahawa"
    assert raw.fields["booking_method"] == "online"
    assert raw.fields.get("phone") is None
    flat = repr(raw.fields)
    assert "0733" not in flat and "hello.person" not in flat and "wa.me" not in flat
    assert normalise(raw, _city()).phone is None


def test_link_rules_skip_contact_links():
    links = venue_links("https://kahawa.example/", '<a href="mailto:a@b.co">menu</a><a href="tel:0711">book</a>'
                                                   '<a href="https://wa.me/2547">reserve</a>')
    assert links == {}


# ------------------------------------------------------------------ the browser


class FakeRenderer:
    takes_fetcher = True

    def __init__(self, html):
        self.html, self.calls = html, []

    def render(self, url, fetcher=None, first=None):
        self.calls.append((url, fetcher))
        return self.html


SCRIPT_ONLY = "<html><body><div id='app'></div><script src='/app.js'></script></body></html>"


def test_the_browser_is_used_only_for_an_allow_listed_cleared_host_that_needs_it(tmp_path, now):
    r = FakeRenderer(VENUE_PAGE)
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY), "https://kahawa.example/hours": (200, VENUE_PAGE),
               "https://notyet.example/events/": (200, SCRIPT_ONLY)})
    policy = BrowserPolicy(["kahawa.example", "notyet.example"], r)
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu", "https://kahawa.example/hours",
                                    "https://notyet.example/events/"], now, browser=policy)
    items = a.collect().items
    assert [u for u, _ in r.calls] == ["https://kahawa.example/menu"]  # not /hours (has markup), not notyet (uncleared)
    assert isinstance(r.calls[0][1], GatedFetcher)  # the browser's requests go through the clearance list too
    assert len(items) == 2


def test_a_host_not_on_the_allow_list_is_never_rendered(tmp_path, now):
    r = FakeRenderer(VENUE_PAGE)
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu"], now, browser=BrowserPolicy([], r))
    a.collect()
    assert r.calls == []


def test_playwright_is_not_imported_when_the_allow_list_is_empty(monkeypatch):
    monkeypatch.setitem(sys.modules, "playwright", None)  # any import would fail
    monkeypatch.setitem(sys.modules, "playwright.sync_api", None)
    p = make_policy([], fetcher=None)
    assert p.renderer is None and p.note == ""


def test_not_installed_means_the_browser_step_is_skipped_with_a_message(tmp_path, now, monkeypatch):
    monkeypatch.setitem(sys.modules, "playwright", None)
    monkeypatch.setitem(sys.modules, "playwright.sync_api", None)
    policy = make_policy(["kahawa.example"], fetcher=None)
    assert policy.renderer is None and "Playwright is not installed" in policy.note
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY)})
    a, _ = _adapter(tmp_path, web, ["https://kahawa.example/menu"], now, browser=policy)
    res = a.collect()
    assert res.errors == [] and any("not installed" in n for n in a.notes)


class _Req:
    def __init__(self, url, nav, rtype="document", method="GET", frame="main"):
        self.url, self._nav, self.resource_type, self.method, self.frame = url, nav, rtype, method, frame

    def is_navigation_request(self):
        return self._nav


class _Route:
    def __init__(self, req):
        self.request, self.result = req, None

    def abort(self):
        self.result = "aborted"

    def fulfill(self, status, body, headers):
        self.result = (status, body)


class FakePlaywright:
    """Stands in for `sync_playwright`: records launch and context options, replays a page's requests."""

    def __init__(self, subrequests, final_url=None):
        self.subrequests, self.final_url = subrequests, final_url
        self.launch_kw = self.context_kw = None
        self.routes: list[_Route] = []

    def __call__(self):
        return self

    def __enter__(self):
        outer = self

        class Page:
            main_frame = "main"

            def goto(self, url, **kw):
                outer.page_url = url
                main = _Route(_Req(url, True))
                outer.handler(main)
                outer.routes.append(main)
                self._html = main.result[1] if isinstance(main.result, tuple) else ""
                for sub in outer.subrequests:
                    r = _Route(_Req(*sub))
                    outer.handler(r)
                    outer.routes.append(r)

            def content(self):
                return self._html

            @property
            def url(self):
                return outer.final_url or outer.page_url

        class Context:
            def route(self, pattern, handler):
                outer.handler = handler

            def route_web_socket(self, pattern, handler):
                outer.ws_pattern = pattern
                closed = []
                handler(type("WS", (), {"close": lambda self_: closed.append(True)})())
                outer.ws_closed = bool(closed)

            def new_page(self):
                return Page()

        class Browser:
            def new_context(self, **kw):
                outer.context_kw = kw
                return Context()

            def close(self):
                outer.closed = True

        class Chromium:
            def launch(self, **kw):
                outer.launch_kw = kw
                return Browser()

        self.chromium = Chromium()
        return self

    def __exit__(self, *a):
        return False


def test_the_browser_is_a_plain_launch_with_our_user_agent_and_every_request_under_the_fetcher(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY), "https://kahawa.example/app.js": (200, "x()"),
               "https://kahawa.example/admin.js": (200, "x()")})
    fetcher = GatedFetcher(PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None), parse_clearance(CLEAR))
    fake = FakePlaywright([("https://kahawa.example/menu/app.js", False, "script"),
                           ("https://cdn.tracker.example/t.js", False, "script"),
                           ("https://kahawa.example/menu/pic.png", False, "image"),
                           ("https://kahawa.example/admin.js", False, "xhr"),
                           ("https://kahawa.example/menu/form", False, "xhr", "POST")])
    html = PlaywrightRenderer(fetcher, sync_playwright=fake).render("https://kahawa.example/menu")
    assert html == SCRIPT_ONLY
    # no args, no stealth, sandbox on; a proxy at a closed local port so nothing unrouted reaches the network
    assert fake.launch_kw == {"headless": True, "chromium_sandbox": True, "proxy": {"server": "http://127.0.0.1:9"}}
    assert fake.ws_pattern == "**/*" and fake.ws_closed  # every WebSocket, to any host, is closed
    assert fake.context_kw["user_agent"] == USER_AGENT and fake.context_kw["service_workers"] == "block"
    assert fake.context_kw["accept_downloads"] is False
    results = {r.request.url: r.result for r in fake.routes}
    assert results["https://cdn.tracker.example/t.js"] == "aborted"  # another host: never asked
    assert results["https://kahawa.example/menu/pic.png"] == "aborted"  # images are not read
    assert results["https://kahawa.example/admin.js"] == "aborted"  # not a cleared path
    assert results["https://kahawa.example/menu/form"] == "aborted"  # only GET
    assert not any("tracker" in u or "admin.js" in u or "pic.png" in u for u in web.asked)


def test_a_block_seen_by_the_browser_stops_the_host(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY), "https://kahawa.example/menu/api": (429, "slow")})
    inner = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    fetcher = GatedFetcher(inner, parse_clearance(CLEAR))
    fake = FakePlaywright([("https://kahawa.example/menu/api", False, "xhr")])
    with pytest.raises(SourceBlocked):
        PlaywrightRenderer(fetcher, sync_playwright=fake).render("https://kahawa.example/menu")
    assert "kahawa.example" in inner.cooldowns


def test_a_browser_landing_on_a_login_page_stops_the_host(tmp_path, now):
    web = Web({"https://kahawa.example/menu": (200, SCRIPT_ONLY)})
    inner = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    fake = FakePlaywright([], final_url="https://kahawa.example/accounts/login")
    with pytest.raises(SourceBlocked):
        PlaywrightRenderer(GatedFetcher(inner, parse_clearance(CLEAR)), sync_playwright=fake).render(
            "https://kahawa.example/menu")
    assert "kahawa.example" in inner.cooldowns


# ------------------------------------------------------------------ no stealth package


def test_no_stealth_fingerprint_or_impersonation_package_is_in_the_lock_file():
    lock = tomllib.loads((ROOT / "uv.lock").read_text())
    names = {p["name"].lower().replace("_", "-") for p in lock.get("package", [])}
    assert names, "uv.lock lists no packages"
    assert not names & set(STEALTH_PACKAGES), names & set(STEALTH_PACKAGES)
    assert {"patchright", "playwright-stealth", "browserforge", "impit", "curl-cffi", "camoufox"} == set(STEALTH_PACKAGES)
    text = (ROOT / "pyproject.toml").read_text().lower()
    assert not any(f'"{p}' in text for p in STEALTH_PACKAGES)


# ------------------------------------------------------------------ seed lines


def test_old_seed_lines_still_load_and_new_ones_carry_a_kind():
    assert parse_seed_line("https://a.example/events/") == Seed("https://a.example/events/", "page", "")
    assert parse_seed_line("https://a.example/x   # a note") == Seed("https://a.example/x", "page", "")
    assert parse_seed_line("# only a note") is None and parse_seed_line("   ") is None
    assert parse_seed_line("https://a.example/menu | menu | Kahawa Garden") == Seed("https://a.example/menu", "menu", "Kahawa Garden")
    assert parse_seed_line("https://a.example/h | HOURS") == Seed("https://a.example/h", "hours", "")
    assert parse_seed_line("https://a.example/h | weird | V").kind == "page"


def test_the_nairobi_lists_kicc_stays_listed_and_is_not_read():
    clear = load_clearance(ROOT / "config" / "seeds" / "nairobi-clearance.toml")
    assert not clear.broken
    # Westgate is held until Nilay says yes (Left for the founder: film times): nothing is cleared
    assert clear.cleared_sites() == []
    assert len(clear.not_cleared_sites()) == 25
    assert "founder" in clear.sites["westgate.co.ke"].reason
    assert clear.why_not("https://westgate.co.ke/movies/today-lineup")
    seeds = [s for s in (parse_seed_line(line) for line in
                         (ROOT / "config" / "seeds" / "nairobi-jsonld.txt").read_text().splitlines()) if s]
    urls = [s.url for s in seeds]
    assert urls == ["https://kicc.co.ke/kicc-events/"] and clear.why_not("https://kicc.co.ke/kicc-events/")
    for s in seeds:
        assert clear.why_not(s.url)  # no seed is read: nothing is cleared
    # the row's facts still hold when the founder says yes: the barred paths stay barred in a list that clears it
    text = (ROOT / "config" / "seeds" / "nairobi-clearance.toml").read_text()
    westgate = text.split("[[site]]")[1]
    assert 'host = "westgate.co.ke"' in westgate
    yes = parse_clearance("[[site]]" + westgate.replace('cleared = "no"', 'cleared = "yes"'))
    assert not yes.broken and yes.why_not("https://westgate.co.ke/movies/today-lineup") is None
    for barred in ("/seat-plan/12", "/checkout/", "/cinema/book", "/api/x", "/office/"):
        assert yes.why_not("https://westgate.co.ke" + barred)
    assert yes.why_not("https://www.westgate.co.ke/movies/today-lineup")  # another host


def test_the_default_clearance_file_sits_next_to_the_seed_list(tmp_path, now):
    city = _city()
    src = SourceConfig("jsonld:x", "jsonld", SourceType.STRUCTURED_MARKUP, "p",
                       options={"seeds_file": "config/seeds/nairobi-jsonld.txt"})
    ctx = AdapterContext(city=city, fetcher=None, optout=OptOutList(), now=now, data_dir=ROOT)
    assert JsonLdAdapter(src, ctx).clearance_path() == ROOT / "config" / "seeds" / "nairobi-clearance.toml"
    assert isinstance(load_clearance(tmp_path / "nope.toml"), Clearance)


def test_the_link_check_never_opens_an_uncleared_page_for_a_venue_page_item(now):
    from discovery.models import Place, SourceLink
    from discovery.pipeline import PageLinkChecker

    web = Web({"https://notyet.example/tickets": (200, "Kahawa Garden")})
    check = PageLinkChecker(PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None),
                            {"jsonld:test": parse_clearance(CLEAR)})
    item = Place(id="p", name="Kahawa Garden", category="food",
                 sources=[SourceLink("jsonld:test", SourceType.STRUCTURED_MARKUP, "https://kahawa.example/menu",
                                     "public-page-facts", now)])
    assert check("https://notyet.example/tickets", item) is None and web.asked == []
