"""The site list and the gate: nothing is fetched unless its exact host and path are cleared."""

from __future__ import annotations

import pytest
from conftest import SITES, FakeWeb, NoWeb
from discovery.fetch import Blocked, Response, SourceBlocked
from discovery.page_reads import PageReads

from venue_crawl import sites
from venue_crawl.fetching import NotCleared, PageMemory, fetch_if_changed, make_fetcher
from venue_crawl.job import run


def fetcher_for(site_list, web):
    return make_fetcher(site_list, transport=web, sleep=lambda s: None)


def test_the_fixture_list_loads_and_only_cleared_pages_are_read():
    s = sites.load(SITES)
    assert s.usable and len(s.sites) == 4
    assert [p.url for p in s.pages()] == ["https://jiko.example/menu", "https://jiko.example/hours",
                                          "https://rooftop.example/drinks", "https://guarded.example/menu"]
    assert ("unknown.example", "terms unknown: ask the founder") in s.not_cleared()


@pytest.mark.parametrize("url, why", [
    ("https://unknown.example/menu", "not cleared"),
    ("https://www.jiko.example/menu", "not on the site list"),       # www. is another host
    ("https://menu.jiko.example/menu", "not on the site list"),      # a subdomain
    ("https://jiko.example.evil.test/menu", "not on the site list"),  # a look-alike
    ("https://jikoexample/menu", "not on the site list"),
    ("https://jiko.example/menus", "not under an allowed path"),     # whole segments only
    ("https://jiko.example/menu/private/list", "blocked path"),
    ("https://jiko.example/menu/../admin", "leave its folder"),
    ("https://jiko.example/menu%2F..%2Fadmin", "leave its folder"),
    ("https://user:pw@jiko.example/menu", "login"),
    ("https://jiko.example:8443/menu", "unusual port"),
    ("ftp://jiko.example/menu", "only http"),
])
def test_uncleared_look_alike_and_odd_addresses_are_refused(url, why):
    ok, reason = sites.load(SITES).check(url)
    assert not ok and why in reason


def test_robots_txt_of_a_cleared_site_is_allowed():
    assert sites.load(SITES).check("https://jiko.example/robots.txt") == (True, "")


@pytest.mark.parametrize("text", [
    None,  # missing file
    "this is not toml [[[",
    "[[site]]\nname = 'x'\n",  # missing fields
    ("[[site]]\nname='a'\nhost='a.example'\nallowed_paths=['/']\nrobots='r'\nterms='t'\nchecked='2026-12-01'\n"
     "where='w'\ncleared='yes'\nreason='r'\n"),  # "/" is too wide
    ("[[site]]\nname='a'\nhost='a.example'\nallowed_paths=['/m']\nrobots='r'\nterms='t'\nchecked='2026-12-01'\n"
     "where='w'\ncleared='maybe'\nreason='r'\n"),
    ("[[site]]\nname='a'\nhost='a.example'\nallowed_paths=['/m']\nrobots='r'\nterms='t'\nchecked='2026-12-01'\n"
     "where='w'\ncleared='yes'\nreason='r'\n[[site.page]]\nurl='https://b.example/m'\nkind='menu'\n"),  # page off-host
])
def test_a_missing_or_broken_list_clears_nothing_and_fetches_nothing(tmp_path, text):
    path = tmp_path / "sites.toml"
    if text is not None:
        path.write_text(text)
    s = sites.load(path)
    assert not s.usable and s.pages() == [] and not s.check("https://a.example/m")[0]
    report = run(s, fetcher_for(s, NoWeb()), PageMemory(None), dry_run=True)
    assert report.state == "no_list" and report.pages == []


def test_a_broken_list_with_one_good_site_still_clears_nothing(tmp_path):
    good = SITES.read_text()
    (tmp_path / "s.toml").write_text(good + "\n[[site]]\nname = 'half'\n")
    s = sites.load(tmp_path / "s.toml")
    assert not s.usable and not s.check("https://jiko.example/menu")[0]


def test_the_gate_refuses_before_the_transport_is_called():
    s = sites.load(SITES)
    web = FakeWeb({})
    with pytest.raises(Blocked):
        fetcher_for(s, web).get("https://unknown.example/menu")
    assert web.asked == []  # not even robots.txt


def test_a_redirect_to_an_uncleared_host_or_path_is_not_followed():
    s = sites.load(SITES)
    moved = Response(url="https://jiko.example/menu", status=302, text="", location="https://elsewhere.example/menu",
                     final_url="https://jiko.example/menu")
    web = FakeWeb({"https://jiko.example/menu": moved})
    with pytest.raises(Blocked):  # refused at the new host's robots.txt step, which the gate does not clear
        fetcher_for(s, web).get("https://jiko.example/menu")
    assert not any("elsewhere.example" in u for u in web.asked)
    inside = Response(url="https://jiko.example/menu", status=301, text="", location="/admin",
                      final_url="https://jiko.example/menu")
    web = FakeWeb({"https://jiko.example/menu": inside})
    with pytest.raises(NotCleared):
        fetcher_for(s, web).get("https://jiko.example/menu")
    assert "https://jiko.example/admin" not in web.asked


def test_robots_txt_refusal_stops_the_page():
    s = sites.load(SITES)
    web = FakeWeb({"https://jiko.example/robots.txt": Response(url="", status=200, text="User-agent: *\nDisallow: /\n",
                                                                 content_type="text/plain")})
    with pytest.raises(Blocked, match="robots"):
        fetcher_for(s, web).get("https://jiko.example/menu")
    assert web.asked == ["https://jiko.example/robots.txt"]


def test_unreadable_robots_txt_means_nothing_is_fetched():
    s = sites.load(SITES)
    web = FakeWeb({"https://jiko.example/robots.txt": Response(url="", status=503, text="")})
    with pytest.raises(Blocked):
        fetcher_for(s, web).get("https://jiko.example/menu")
    assert "https://jiko.example/menu" not in web.asked


@pytest.mark.parametrize("resp", [
    Response(url="https://jiko.example/menu", status=429, text=""),
    Response(url="https://jiko.example/menu", status=403, text=""),
    Response(url="https://jiko.example/menu", status=200, content_type="text/html",
             text="<html><head><title>Just a moment...</title></head></html>"),
    Response(url="https://jiko.example/menu", status=302, text="", location="https://jiko.example/login"),
])
def test_429_bot_check_and_login_redirect_stop_that_host_only(resp):
    s = sites.load(SITES)
    web = FakeWeb({"https://jiko.example/menu": resp, "https://rooftop.example/drinks": "<p>Soda | KES 100</p>"},
                  strict=False)
    report = run(s, fetcher_for(s, web), PageMemory(None), dry_run=True)
    states = {p.url: p.state for p in report.pages}
    assert states["https://jiko.example/menu"] == "blocked"
    assert states["https://jiko.example/hours"] == "stopped_host"  # the same host is not asked again
    assert "https://jiko.example/hours" not in web.asked
    assert states["https://rooftop.example/drinks"] != "blocked"  # other hosts carry on


def test_unchanged_pages_are_not_read_again():
    s = sites.load(SITES)
    memory = PageMemory(None)
    web = FakeWeb({"https://jiko.example/hours": "<p>Mon 10:00-22:00</p>"})
    f = fetcher_for(s, web)
    assert fetch_if_changed(f, "https://jiko.example/hours", memory).status == "changed"
    f.reads = PageReads()  # another night: a page is asked for at most once an hour
    assert fetch_if_changed(f, "https://jiko.example/hours", memory).status == "unchanged"  # same hash
    f.reads = PageReads()
    web.pages["https://jiko.example/hours"] = Response(url="https://jiko.example/hours", status=304, text="")
    memory.data["https://jiko.example/hours"]["etag"] = '"e1"'
    assert fetch_if_changed(f, "https://jiko.example/hours", memory).status == "unchanged"


def test_a_block_is_a_source_block():
    assert issubclass(NotCleared, Blocked) and not issubclass(NotCleared, SourceBlocked)
