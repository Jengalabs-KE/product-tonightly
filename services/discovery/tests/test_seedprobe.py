"""The seed finder: proposals only, from saved pages. No network, no model."""

from __future__ import annotations

import ast
import json
import logging
from datetime import datetime
from pathlib import Path

import pytest

from discovery.fetch import PoliteFetcher, Response, fixture_transport
from discovery.optout import OptOutList
from discovery.seedprobe import ROW_COLUMNS, Seed, load_sites, probe_site, probe_sites, refused_host, social_handle, write_proposal

from conftest import NOW, NetworkInTest

SEED_FIXTURES = Path(__file__).parent / "fixtures" / "seedprobe"
EXPECTED = json.loads((SEED_FIXTURES / "expected.json").read_text())
SEED_LIST = SEED_FIXTURES / "seed-list.csv"


class Spy:
    """A transport that serves the saved pages and remembers every URL asked for."""

    def __init__(self):
        self.inner = fixture_transport(SEED_FIXTURES)
        self.urls: list[str] = []

    def __call__(self, url, headers, timeout):
        self.urls.append(url)
        return self.inner(url, headers, timeout)


def make(spy=None, optout=None) -> tuple[PoliteFetcher, Spy]:
    spy = spy or Spy()
    return PoliteFetcher(transport=spy, optout=optout or OptOutList(), min_interval=0, sleep=lambda s: None), spy


def probe_all(hosts, **kw):
    fetcher, spy = make(**kw)
    return probe_sites([f"https://{h}/" for h in hosts], fetcher, NOW), spy


def by_host(report):
    return {s.host: s for s in report.sites}


# ---------------------------------------------------------------- the planted seeds

def test_finder_lists_every_planted_seed_on_12_saved_home_pages():
    assert len(EXPECTED["proposed"]) == 12
    report, _ = probe_all(EXPECTED["proposed"])
    sites = by_host(report)
    for host, want in EXPECTED["proposed"].items():
        got = sites[host]
        assert got.status == "proposed", f"{host}: {got.skipped_because}"
        assert sorted(f["url"] for f in got.feeds) == sorted(want["feeds"]), host
        assert sorted((e["name"] or "") for e in got.event_blocks) == sorted((n or "") for n in want["events"]), host
        assert sorted(s["url"] for s in got.event_sitemaps) == sorted(want["sitemaps"]), host
        assert sorted([h["platform"], h["handle"]] for h in got.social_handles) == sorted(want["handles"]), host
        assert all(h["text_only"] for h in got.social_handles)


def test_feed_kinds_and_event_formats():
    report, _ = probe_all(["kilimani-bistro.example", "skyline-rooftop.example", "blue-note-nbo.example"])
    s = by_host(report)
    assert {f["kind"] for f in s["kilimani-bistro.example"].feeds} == {"ical", "rss"}
    assert s["skyline-rooftop.example"].feeds[0]["kind"] == "ical"  # webcal:// becomes https
    assert s["skyline-rooftop.example"].event_blocks[0]["format"] == "microdata"
    assert {f["kind"] for f in s["blue-note-nbo.example"].feeds} == {"atom"}
    assert {e["type"] for e in s["blue-note-nbo.example"].event_blocks} == {"MusicEvent", "Event"}


def test_share_buttons_post_links_and_person_profiles_are_not_handles():
    report, _ = probe_all(["night-owl.example", "wine-and-vine.example"])
    s = by_host(report)
    assert s["night-owl.example"].social_handles == []
    assert [h["handle"] for h in s["wine-and-vine.example"].social_handles] == ["wineandvine_ke"]  # not the Person's


def test_social_event_url_is_dropped_but_the_event_is_kept():
    report, _ = probe_all(["savanna-lounge.example"])
    (ev,) = by_host(report)["savanna-lounge.example"].event_blocks
    assert ev["name"] == "Afrobeat Night" and ev["url"] is None


def test_social_handle_parser_works_on_text_only():
    assert social_handle("https://www.instagram.com/some.venue/") == ("instagram", "some.venue")
    assert social_handle("https://www.tiktok.com/@some_venue") == ("tiktok", "some_venue")
    assert social_handle("https://twitter.com/somevenue") == ("x", "somevenue")
    assert social_handle("https://www.instagram.com/p/abc/") is None
    assert social_handle("https://www.facebook.com/sharer/sharer.php?u=x") is None
    assert social_handle("https://example.org/somevenue") is None


# ---------------------------------------------------------------- hosts that are skipped

def test_unreadable_robots_txt_is_skipped_logged_and_nothing_is_proposed(caplog):
    caplog.set_level(logging.WARNING, logger="discovery.seedprobe")
    report, spy = probe_all(["garden-grill.example"])
    (site,) = report.sites
    assert site.status == "skipped" and site.reason_kind == "robots-unreadable"
    assert site.feeds == [] and site.event_blocks == [] and site.event_sitemaps == [] and site.social_handles == []
    d = site.as_dict()
    assert "feeds" not in d and "social_handles" not in d  # nothing from it in the proposal
    assert "garden-grill.example" in caplog.text and "robots.txt could not be read" in caplog.text
    assert report.lines() and "garden-grill.example" in report.lines()[0]
    assert spy.urls == ["https://garden-grill.example/robots.txt"]  # the home page was never asked for


@pytest.mark.parametrize("host", [h for h, k in EXPECTED["skipped"].items() if k == "robots-unreadable"])
def test_every_kind_of_unreadable_robots_txt_skips_the_host(host):
    report, spy = probe_all([host])
    assert report.sites[0].reason_kind == "robots-unreadable"
    assert all(u.endswith("/robots.txt") for u in spy.urls)


def test_skipped_hosts_propose_nothing_for_the_right_reason():
    report, spy = probe_all(EXPECTED["skipped"])
    for host, kind in EXPECTED["skipped"].items():
        site = by_host(report)[host]
        assert (site.status, site.reason_kind) == ("skipped", kind), host
    c = report.counts()
    assert c["probed"] == 0 and c["feeds"] == c["event_blocks"] == c["event_sitemaps"] == c["social_handles"] == 0
    assert not any(u.endswith("/") and not u.endswith("robots.txt") for u in spy.urls if "closed-doors" in u)


def test_opted_out_host_is_skipped():
    out = OptOutList()
    out.add("domains", "kilimani-bistro.example")
    report, spy = probe_all(["kilimani-bistro.example"], optout=out)
    assert report.sites[0].status == "skipped" and report.sites[0].reason_kind == "opted-out"
    assert spy.urls == []


def test_opted_out_handle_is_not_proposed():
    out = OptOutList()
    out.add("handles", "kilimanibistro")
    report, _ = probe_all(["kilimani-bistro.example"], optout=out)
    assert [h["handle"] for h in report.sites[0].social_handles] == ["kilimani.bistro"]


# ---------------------------------------------------------------- social hosts are refused

SOCIAL = ["https://www.instagram.com/kilimanibistro/", "https://facebook.com/kilimani.bistro", "https://www.tiktok.com/@skylinerooftop",
          "https://x.com/skyline_ke", "https://twitter.com/laughlane", "https://m.facebook.com/foo", "https://threads.net/@foo",
          "https://fb.me/kilimanibistro", "https://t.co/abc123"]


def test_social_hosts_are_refused_and_no_request_is_made_to_them():
    fetcher, spy = make()
    report = probe_sites(SOCIAL, fetcher, NOW)
    assert spy.urls == []
    assert len(report.sites) == len(SOCIAL)
    assert all(s.status == "skipped" and s.reason_kind == "social-host" for s in report.sites)
    assert report.counts()["refused_social"] == len(SOCIAL)


def test_links_to_social_pages_on_venue_pages_are_never_requested():
    report, spy = probe_all(list(EXPECTED["proposed"]) + list(EXPECTED["skipped"]))
    social = ("instagram.com", "facebook.com", "tiktok.com", "x.com", "twitter.com", "threads.net")
    assert spy.urls, "the spy saw nothing"
    assert not [u for u in spy.urls if any(s in u.split("/")[2] for s in social)]
    assert sum(len(s.social_handles) for s in report.sites if s.status == "proposed") > 0  # recorded, as text


def test_a_home_page_that_redirects_to_a_social_page_is_not_followed():
    calls = []

    def transport(url, headers, timeout):
        calls.append(url)
        if url.endswith("/robots.txt"):
            return Response(url=url, status=404, text="")
        return Response(url=url, status=302, text="", location="https://www.instagram.com/venue/")

    fetcher = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    site = probe_site("https://redirecting-venue.example/", fetcher)
    assert site.status == "skipped"
    assert not [u for u in calls if "instagram" in u]


# ---------------------------------------------------------------- polite and once

def test_each_site_is_asked_for_robots_txt_and_its_page_once():
    hosts = list(EXPECTED["proposed"])
    fetcher, spy = make()
    again = [f"https://www.{hosts[0]}/", f"https://{hosts[0]}", f"HTTPS://{hosts[1].upper()}/#top"]
    report = probe_sites([f"https://{h}/" for h in hosts] + again, fetcher, NOW)
    assert len(report.sites) == len(hosts)
    assert len(spy.urls) == 2 * len(hosts)
    for h in hosts:
        assert spy.urls.count(f"https://{h}/robots.txt") == 1 and spy.urls.count(f"https://{h}/") == 1


def test_two_venues_on_one_host_share_one_robots_txt_read():
    fetcher, spy = make()
    report = probe_sites(load_sites([SEED_LIST]), fetcher, NOW)
    one, two = (s for s in report.sites if s.host == "venue-group.example")
    assert (one.source_name, one.kind, two.source_name, two.kind) == ("Group Venue One", "venue", "Group Venue Two", "culture_centre")
    assert [f["url"] for f in one.feeds] == ["https://www.venue-group.example/venue-one/events.ics"]
    assert [e["type"] for e in two.event_blocks] == ["TheaterEvent"]
    assert [(f["url"], f["robots_allows"]) for f in two.feeds] == [("https://www.venue-group.example/private/feed.rss", False)]
    assert spy.urls.count("https://www.venue-group.example/robots.txt") == 1
    assert sorted(u for u in spy.urls if "venue-group" in u and not u.endswith("robots.txt")) == [
        "https://www.venue-group.example/venue-one", "https://www.venue-group.example/venue-two"]


def test_a_bare_name_that_redirects_to_www_is_read_under_the_www_rules():
    report, spy = probe_all(["riverside-hall.example"])
    (site,) = report.sites
    assert site.status == "proposed", site.skipped_because
    assert site.final_url == "https://www.riverside-hall.example/" and site.robots["state"] == "read"
    assert [(f["url"], f["kind"]) for f in site.feeds] == [("https://www.riverside-hall.example/events/?ical=1", "ical")]
    assert [m["url"] for m in site.event_sitemaps] == ["https://www.riverside-hall.example/sitemap_events.xml"]


def test_a_redirect_to_a_host_with_unreadable_robots_txt_is_skipped():
    report, spy = probe_all(["old-mill.example"])
    (site,) = report.sites
    assert (site.status, site.reason_kind) == ("skipped", "robots-unreadable")
    assert "https://www.old-mill.example/" not in spy.urls and "feeds" not in site.as_dict()


def test_waits_between_requests_to_one_host():
    sleeps, clock = [], [0.0]
    spy = Spy()
    fetcher = PoliteFetcher(transport=spy, optout=OptOutList(), min_interval=5.0,
                            sleep=lambda s: (sleeps.append(s), clock.__setitem__(0, clock[0] + s)), clock=lambda: clock[0])
    probe_site("https://kilimani-bistro.example/", fetcher)
    assert sleeps and max(sleeps) == pytest.approx(5.0)  # robots.txt, then 5 s, then the home page


# ---------------------------------------------------------------- no network, no model

def test_network_is_shut_in_tests():
    # The default transport would go to the real network; the suite's guard stops it.
    fetcher = PoliteFetcher(optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    site = probe_site("https://kilimani-bistro.example/", fetcher)
    assert (site.status, site.reason_kind) == ("skipped", "error") and NetworkInTest.__name__ in site.skipped_because


def test_no_model_key_or_database_is_used(monkeypatch):
    """The finder imports only the standard library and the service's fetch, robots, opt-out and JSON-LD parts."""
    import discovery.seedprobe as sp

    tree = ast.parse(Path(sp.__file__).read_text())
    local, other = set(), set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            (local if node.level else other).add((node.module or "").split(".")[0])
        elif isinstance(node, ast.Import):
            other.update(a.name.split(".")[0] for a in node.names)
    assert local == {"adapters", "fetch", "optout", "robots"}  # not extract, budget, store, db or writer
    assert other <= {"__future__", "csv", "json", "logging", "re", "dataclasses", "datetime", "html", "pathlib", "typing", "urllib"}
    for name in ("DISCOVERY_DATABASE_URL", "DISCOVERY_TEST_DATABASE_URL"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr("os.environ", {})  # no key of any kind is there to be read
    report, _ = probe_all(["kilimani-bistro.example"])
    assert report.sites[0].status == "proposed"


# ---------------------------------------------------------------- refused hosts: Google and short links

REFUSED = {
    "google-host": ["google.com", "www.google.com", "maps.google.co.ke", "calendar.google.com", "google.de", "google.com.ng",
                    "sites.google.com", "goo.gl", "maps.app.goo.gl", "g.co", "g.page", "lh3.googleusercontent.com", "youtu.be",
                    "calendar.app.google", "share.google", "forms.gle", "goo.gle", "blogger.com", "www.blogger.com",
                    "some-venue.blogspot.com", "some-venue.blogspot.co.ke", "feeds.feedburner.com"],
    "social-host": ["instagram.com", "www.facebook.com", "m.facebook.com", "fb.me", "fb.com", "vm.tiktok.com", "x.com",
                    "twitter.com", "t.co", "threads.net", "www.threads.com", "ig.me", "lnkd.in", "www.linkedin.com",
                    "ke.linkedin.com"],
}


@pytest.mark.parametrize("kind", list(REFUSED))
def test_refused_hosts_are_named(kind):
    assert [refused_host(h) for h in REFUSED[kind]] == [kind] * len(REFUSED[kind])
    assert refused_host(REFUSED[kind][0].upper() + ".") == kind


@pytest.mark.parametrize("host", ["kilimani-bistro.example", "googleplex-cafe.example", "notgoogle.com", "google-fans.example",
                                  "at.co.ke", "mygoo.gl.example", "xx.com", "fb.me.example",
                                  "google.example.org", "bugle.example", "big.me", "blogspot.example"])
def test_look_alike_hosts_are_not_refused(host):
    assert refused_host(host) is None


def test_refused_hosts_as_seeds_get_no_request_at_all():
    hosts = REFUSED["google-host"] + REFUSED["social-host"]
    fetcher, spy = make()
    report = probe_sites([f"https://{h}/some/page-{i}" for i, h in enumerate(hosts)], fetcher, NOW)
    assert spy.urls == []
    assert [s.status for s in report.sites] == ["skipped"] * len(hosts)
    c = report.counts()
    assert c["refused_google"] == len(REFUSED["google-host"]) and c["refused_social"] == len(REFUSED["social-host"])
    assert c["rows"] == 0


def test_links_to_refused_hosts_are_dropped_and_counted_never_asked():
    report, spy = probe_all(["lakeside-terrace.example"])
    (site,) = report.sites
    assert site.status == "proposed"
    assert [(f["url"], f["kind"], f["robots_allows"]) for f in site.feeds] == [
        ("https://lakeside-terrace.example/news/feed/", "rss", True),
        ("https://lakeside-terrace.example/whats-on?format=ical", "ical", False)]  # found, but its robots.txt says no
    (ev,) = site.event_blocks
    assert ev["name"] == "Sunset Sessions" and ev["url"] is None
    assert [m["url"] for m in site.event_sitemaps] == ["https://lakeside-terrace.example/sitemap-events.xml"]
    assert [(h["platform"], h["handle"]) for h in site.social_handles] == [("facebook", "lakesideterrace")]
    assert site.refused_links == 5  # two calendar links, one short .rss link, the event link, one sitemap line
    text = json.dumps(site.as_dict())
    assert "google" not in text and "goo.gl" not in text and "t.co/" not in text and "feedburner" not in text
    assert spy.urls == ["https://lakeside-terrace.example/robots.txt", "https://lakeside-terrace.example/"]


@pytest.mark.parametrize("host", ["moved-to-sites.example", "short-link-venue.example"])
def test_a_site_that_leads_to_a_google_host_is_skipped_and_the_host_is_never_asked(host):
    report, spy = probe_all([host])
    (site,) = report.sites
    assert (site.status, site.reason_kind) == ("skipped", "google-host")
    assert all(host in u for u in spy.urls) and not [u for u in spy.urls if "google" in u or "g.page" in u]


def test_the_fetcher_is_left_as_it_was():
    fetcher, spy = make()
    probe_sites(["https://kilimani-bistro.example/", "https://garden-grill.example/"], fetcher, NOW)
    assert fetcher.transport is spy


# ---------------------------------------------------------------- the output is a proposal, nothing is enabled

def test_output_is_one_proposal_file_and_every_row_is_switched_off(tmp_path):
    seed_before = SEED_LIST.read_bytes()
    fetcher, _ = make()
    seeds = load_sites([SEED_LIST]) + [f"https://{h}/" for h in list(EXPECTED["proposed"]) + list(EXPECTED["skipped"])]
    report = probe_sites(seeds, fetcher, NOW)
    out = write_proposal(report, tmp_path / "out" / "seed-proposals.json")
    assert SEED_LIST.read_bytes() == seed_before
    assert [p.name for p in tmp_path.iterdir()] == ["out"] and [p.name for p in out.parent.iterdir()] == ["seed-proposals.json"]
    data = json.loads(out.read_text())
    assert data["kind"] == "seed-proposal" and data["enabled_sources"] == []
    assert data["counts"] == report.counts() and data["counts"]["sites"] == len(data["sites"])
    assert all(s["enabled"] is False for s in data["sites"])
    assert "No source is enabled" in data["note"]
    rows = data["rows"]
    c = data["counts"]
    assert rows and len(rows) == c["rows"] and c["rows_switched_on"] == 0
    assert all(r["switch"] == "off" and r["approved"] is False for r in rows)
    assert all(list(r) == list(ROW_COLUMNS) + ["approved"] for r in rows) and data["row_columns"] == list(rows[0])
    assert {r["feed_type"] for r in rows} == {"ical", "rss", "atom", "schema_org", "sitemap"}
    assert all(r["checked_on"] == "2026-12-03" and r["feed_url"].startswith("https://") for r in rows)
    sites_with_events = sum(1 for s in data["sites"] if s.get("event_blocks"))
    assert len(rows) == c["feeds"] + c["event_sitemaps"] + sites_with_events
    assert {r["robots_status"] for r in rows} <= {"allowed", "disallowed", "not checked (another host)"}
    bistro = [r for r in rows if r["source_name"] == "Kilimani Bistro"]
    assert bistro and all(r["kind"] == "venue" and r["site_url"] == "https://kilimani-bistro.example/" for r in bistro)
    for s in data["sites"]:
        assert all(x["switch"] == "off" for x in s.get("feeds", []) + s.get("event_sitemaps", []))
    assert "on" not in {v for r in rows for v in r.values() if isinstance(v, str)}


def test_load_sites_reads_the_feed_seed_list_by_path():
    seeds = load_sites([SEED_LIST])
    assert [s.name for s in seeds] == ["Kilimani Bistro", "Group Venue One", "Group Venue Two", "Kilimani Bistro again",
                                       "A Social Page", "A Maps Link"]  # the row with no website is left out
    assert seeds[2] == Seed(url="https://www.venue-group.example/venue-two", name="Group Venue Two", kind="culture_centre")
    fetcher, spy = make()
    report = probe_sites(seeds, fetcher, NOW)
    assert [s.status for s in report.sites] == ["proposed", "proposed", "proposed", "skipped", "skipped"]  # the repeat is dropped
    assert [s.reason_kind for s in report.sites[3:]] == ["social-host", "google-host"]
    assert not [u for u in spy.urls if "instagram" in u or "google" in u]


def test_load_sites_other_shapes_and_a_missing_file(tmp_path):
    main_list = tmp_path / "s.csv"
    main_list.write_text(
        "key,name,db_type,url_or_handle,switch\n"
        "a,A,venue,https://one.example,on\n"
        "b,B,venue,venue page,on\n"
        "c,C,venue,https://two.example,off\n"
        "d,D,dataset,https://three.example,on\n"
        "e,E,venue,https://four.example,waiting\n")
    extra = tmp_path / "more.txt"
    extra.write_text("five.example  # a comment\n\n# nothing\nhttps://six.example/\n")
    assert [s.url for s in load_sites([main_list, extra])] == [
        "https://one.example", "https://four.example", "https://five.example", "https://six.example/"]
    assert load_sites([]) == []
    with pytest.raises(FileNotFoundError):
        load_sites([tmp_path / "not-there.csv"])


def test_robots_txt_that_fails_on_the_network_skips_the_host():
    from discovery.fetch import FetchError

    calls = []

    def transport(url, headers, timeout):
        calls.append(url)
        raise FetchError(f"{url}: timed out")

    fetcher = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    site = probe_site("https://timeout-venue.example/", fetcher)
    assert (site.status, site.reason_kind) == ("skipped", "robots-unreadable")
    assert calls == ["https://timeout-venue.example/robots.txt"]


# ---------------------------------------------------------------- fix round 1

def pages(table: dict, calls: list | None = None):
    """A transport from {url: Response fields, text, or an exception to raise}; anything else is a 404."""

    def transport(url, headers, timeout):
        if calls is not None:
            calls.append(url)
        entry = table.get(url)
        if isinstance(entry, Exception):
            raise entry
        if entry is None:
            return Response(url=url, status=404, text="", final_url=url)
        if isinstance(entry, str):
            entry = {"text": entry}
        return Response(url=url, final_url=url, **{"status": 200, "text": "", "content_type": "text/html", **entry})

    return transport


def run(table: dict, seeds: list):
    calls: list[str] = []
    fetcher = PoliteFetcher(transport=pages(table, calls), optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    return probe_sites(seeds, fetcher, NOW), calls


FEED = '<link rel="alternate" type="application/rss+xml" href="/feed">'


@pytest.mark.parametrize("target", ["https://calendar.app.google/abc", "https://forms.gle/abc", "https://lnkd.in/abc",
                                    "https://some-venue.blogspot.com/"])
def test_a_redirect_to_a_dot_google_or_short_link_host_is_stopped_before_any_request(target):
    report, calls = run({"https://v.example/": {"status": 302, "location": target}}, ["https://v.example/"])
    (site,) = report.sites
    assert site.status == "skipped" and site.reason_kind in ("google-host", "social-host")
    assert calls == ["https://v.example/robots.txt", "https://v.example/"]


def test_feed_links_on_the_newly_refused_hosts_are_dropped_and_counted():
    html = ('<a href="https://calendar.app.google/x.ics">a</a><a href="https://goo.gle/feed.rss">b</a>'
            '<a href="https://venue.blogspot.com/feeds/posts/default.atom">c</a><a href="https://lnkd.in/x.rss">d</a>'
            '<a href="https://www.linkedin.com/company/some-venue">e</a><a href="/own.ics">f</a>')
    report, calls = run({"https://v.example/": html}, ["https://v.example/", "https://forms.gle/abc", "https://ig.me/somevenue"])
    site = report.sites[0]
    assert [f["url"] for f in site.feeds] == ["https://v.example/own.ics"] and site.refused_links == 4
    assert [s.reason_kind for s in report.sites[1:]] == ["google-host", "social-host"]
    assert calls == ["https://v.example/robots.txt", "https://v.example/"]
    assert [r["feed_url"] for r in report.rows()] == ["https://v.example/own.ics"]


BAD_PAGES = {
    "template-link": '<a href="http://[your-link]">Follow us</a><a href="https://[x">x</a>' + FEED,
    "bad-base": '<base href="http://[x">' + FEED,
    "bad-same-as": '<script type="application/ld+json">{"@type":"Restaurant","sameAs":["http://[x","https://www.instagram.com/good.venue/"],'
                   '"url":"http://[y"}</script><script type="application/ld+json">{"@type":"Event","name":"Quiz","url":"http://[z"}</script>' + FEED,
}


@pytest.mark.parametrize("case", list(BAD_PAGES))
def test_a_malformed_link_on_a_page_does_not_stop_the_site_or_the_run(case, tmp_path):
    table = {"https://odd.example/": BAD_PAGES[case], "https://next.example/": FEED}
    report, _ = run(table, ["https://odd.example/", "https://next.example/"])
    odd, nxt = report.sites
    assert odd.status == "proposed" and [f["url"] for f in odd.feeds] == ["https://odd.example/feed"]
    assert nxt.status == "proposed" and [f["url"] for f in nxt.feeds] == ["https://next.example/feed"]
    if case == "bad-same-as":
        assert [h["handle"] for h in odd.social_handles] == ["good.venue"]
        assert [(e["name"], e["url"]) for e in odd.event_blocks] == [("Quiz", None)]
    assert json.loads(write_proposal(report, tmp_path / "p.json").read_text())["counts"]["probed"] == 2


def test_a_bad_seed_address_is_skipped_and_the_run_goes_on(tmp_path):
    listing = tmp_path / "list.csv"
    listing.write_text("source_name,site_url\nA,https://one.example\nB,https://[venue\nC,https://two.example\n")
    left_out: list[str] = []
    seeds = load_sites([listing], left_out)  # the list reader leaves the broken row out and says so
    assert [s.name for s in seeds] == ["A", "C"] and len(left_out) == 1 and "[venue" in left_out[0]
    table = {"https://one.example/": FEED, "https://two.example/": FEED}
    bad = [Seed(url="https://[venue", name="B"), "https://[again", "http://[x]/"]  # handed straight to the finder
    report, calls = run(table, seeds[:1] + bad + seeds[1:])
    assert [(s.status, s.reason_kind) for s in report.sites] == [
        ("proposed", ""), ("skipped", "unreachable"), ("skipped", "unreachable"), ("skipped", "unreachable"), ("proposed", "")]
    assert report.sites[1].skipped_because == "not a web address" and report.sites[1].source_name == "B"
    assert not [u for u in calls if "[" in u]
    data = json.loads(write_proposal(report, tmp_path / "p.json").read_text())
    assert data["counts"]["feeds"] == 2 and len(data["sites"]) == 5


@pytest.mark.parametrize("where", ["https://odd.example/robots.txt", "https://odd.example/"])
def test_an_unexpected_transport_error_skips_that_site_only(where, tmp_path):
    table = {"https://first.example/": FEED, where: LookupError("unknown encoding: x-odd"), "https://last.example/": FEED}
    calls: list[str] = []
    transport = pages(table, calls)
    fetcher = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    report = probe_sites(["https://first.example/", "https://odd.example/", "https://last.example/"], fetcher, NOW)
    assert [s.status for s in report.sites] == ["proposed", "skipped", "proposed"]
    odd = report.sites[1]
    assert odd.reason_kind == "error" and "LookupError" in odd.skipped_because and odd.feeds == []
    assert report.counts()["errors"] == 1 and any("odd.example" in line for line in report.lines())
    assert fetcher.transport is transport  # the finder's wrapper is taken off again after an error
    assert "https://last.example/" in calls
    assert json.loads(write_proposal(report, tmp_path / "p.json").read_text())["counts"]["feeds"] == 2


@pytest.mark.parametrize("answer", [
    {"content_type": "text/html", "text": "<!DOCTYPE html><head><title>App</title></head><body>Hello</body>"},
    {"content_type": "text/plain", "text": "﻿\n  <!doctype html><title>App</title>"},
    {"content_type": "", "text": "<head><title>App</title></head>"},
    {"content_type": "text/plain", "text": "<div id=app></div>"},
])
def test_a_web_page_in_place_of_robots_txt_is_unreadable_whatever_it_claims_to_be(answer):
    report, calls = run({"https://v.example/robots.txt": answer, "https://v.example/": FEED}, ["https://v.example/"])
    assert (report.sites[0].status, report.sites[0].reason_kind) == ("skipped", "robots-unreadable")
    assert calls == ["https://v.example/robots.txt"]


def test_a_plain_robots_txt_with_a_comment_or_a_byte_order_mark_is_read():
    robots = {"content_type": "text/plain", "text": "﻿# rules\nUser-agent: *\nDisallow: /private/\n"}
    report, _ = run({"https://v.example/robots.txt": robots, "https://v.example/": FEED}, ["https://v.example/"])
    assert report.sites[0].status == "proposed" and report.sites[0].robots["state"] == "read"


def test_csv_rows_with_a_bare_or_upper_case_address_are_read_and_the_rest_are_reported(tmp_path, caplog):
    caplog.set_level(logging.WARNING, logger="discovery.seedprobe")
    listing = tmp_path / "list.csv"
    listing.write_text("source_name,kind,site_url\nC,venue,www.bare.example\nD,venue,HTTPS://Upper.example/Path\n"
                       "E,venue,ask at the desk\nF,venue,\nG,venue,bare.example/whats-on\n")
    text = tmp_path / "more.txt"
    text.write_text("plain.example\nnot an address\n")
    left_out: list[str] = []
    seeds = load_sites([listing, text], left_out)
    assert [s.url for s in seeds] == ["https://www.bare.example", "HTTPS://Upper.example/Path", "https://bare.example/whats-on",
                                      "https://plain.example"]
    assert len(left_out) == 2 and "E" in left_out[0] and "ask at the desk" in left_out[0] and "not an address" in left_out[1]
    assert caplog.text.count("left out") == 2
    table = {"https://upper.example/Path": FEED}
    report, calls = run(table, seeds[1:2])
    assert report.sites[0].status == "proposed" and report.sites[0].site == "https://upper.example/Path"


def test_an_alternate_link_with_a_general_xml_type_is_a_feed_when_its_address_says_so():
    html = ('<link rel="alternate" type="text/xml" href="/feed.rss"><link rel="alternate" type="application/xml" href="/feed/">'
            '<link rel="alternate" href="/events.ics"><link rel="alternate" type="application/xml" href="/sitemap.xml">'
            '<link rel="alternate" hreflang="sw" type="text/html" href="/sw/feed"><link rel="alternate" type="application/json" href="/x.rss">')
    report, _ = run({"https://v.example/": html}, ["https://v.example/"])
    assert [(f["url"], f["kind"]) for f in report.sites[0].feeds] == [
        ("https://v.example/events.ics", "ical"), ("https://v.example/feed.rss", "rss"), ("https://v.example/feed/", "rss")]


def test_robots_txt_that_redirects_to_another_path_is_read_and_the_site_is_kept():
    table = {"https://v.example/robots.txt": {"status": 301, "location": "/static/robots.txt"},
             "https://v.example/static/robots.txt": {"content_type": "text/plain",
                                                     "text": "User-agent: *\nDisallow: /private/\nSitemap: /events-sitemap.xml\n"},
             "https://v.example/": FEED + '<a href="/private/members.ics">m</a>'}
    report, calls = run(table, ["https://v.example/"])
    (site,) = report.sites
    assert site.status == "proposed" and site.robots["state"] == "read"
    assert [(f["url"], f["robots_allows"]) for f in site.feeds] == [
        ("https://v.example/feed", True), ("https://v.example/private/members.ics", False)]
    assert [m["url"] for m in site.event_sitemaps] == ["https://v.example/events-sitemap.xml"]
    assert calls == ["https://v.example/robots.txt", "https://v.example/static/robots.txt", "https://v.example/"]


def test_a_redirect_that_spells_the_host_in_capitals_is_still_one_host():
    table = {"https://v.example/": {"status": 301, "location": "https://WWW.V.example/"},
             "https://WWW.V.example/robots.txt": {"content_type": "text/plain", "text": "User-agent: *\nAllow: /\n"},
             "https://WWW.V.example/": FEED}
    report, _ = run(table, ["https://v.example/"])
    (site,) = report.sites
    assert site.status == "proposed", site.skipped_because
    assert site.robots["state"] == "read" and [f["url"] for f in site.feeds] == ["https://www.v.example/feed"]


def test_a_robots_txt_redirect_that_ends_at_a_web_page_is_unreadable_and_the_page_is_not_asked_for():
    table = {"https://v.example/robots.txt": {"status": 302, "location": "/welcome"},
             "https://v.example/welcome": "<!doctype html><title>Welcome</title>", "https://v.example/": FEED}
    report, calls = run(table, ["https://v.example/"])
    assert report.sites[0].reason_kind == "robots-unreadable" and "https://v.example/" not in calls


def test_a_web_address_with_an_encoded_ending_is_read(tmp_path):
    text = tmp_path / "list.txt"
    text.write_text("https://site.xn--p1ai/\nvenue.xn--p1ai\nshop.xn--mgbaam7a8h:8443/a\n"
                    "https://site.xn--/\nhttps://site.12/\nhttps://site.a1/\n")
    left_out: list[str] = []
    assert [s.url for s in load_sites([text], left_out)] == [
        "https://site.xn--p1ai/", "https://venue.xn--p1ai", "https://shop.xn--mgbaam7a8h:8443/a"]
    assert len(left_out) == 3


def test_an_unexpected_error_leaves_a_traceback_in_the_log(caplog):
    caplog.set_level(logging.WARNING, logger="discovery.seedprobe")
    report, _ = run({"https://odd.example/": LookupError("unknown encoding: x-odd")}, ["https://odd.example/"])
    assert report.sites[0].reason_kind == "error"
    (rec,) = [r for r in caplog.records if r.exc_info]
    assert rec.levelno == logging.ERROR and rec.exc_info[0] is LookupError and "https://odd.example/" in rec.getMessage()


def test_a_robots_txt_redirect_is_not_remembered_against_a_later_page_request():
    table = {"https://old.example/robots.txt": {"status": 301, "location": "https://new.example/"},
             "https://new.example/": FEED}
    report, calls = run(table, ["https://old.example/", "https://new.example/"])
    old, new = report.sites
    assert (old.status, old.reason_kind) == ("skipped", "robots-unreadable") and "https://old.example/" not in calls
    assert new.status == "proposed", new.skipped_because
    assert [f["url"] for f in new.feeds] == ["https://new.example/feed"]


def test_a_later_page_that_fails_is_not_blamed_on_an_old_robots_txt_redirect():
    table = {"https://old.example/robots.txt": {"status": 301, "location": "https://new.example/"},
             "https://new.example/": {"text": "<title>x</title>"},
             "https://new.example/gone": {"status": 404}}
    report, _ = run(table, ["https://old.example/", "https://new.example/gone"])
    assert report.sites[1].reason_kind == "unreachable", report.sites[1].skipped_because


def test_a_second_venue_on_a_host_whose_redirected_robots_txt_is_unreadable_is_told_so():
    table = {"https://v.example/robots.txt": {"status": 302, "location": "/welcome"},
             "https://v.example/welcome": "<!doctype html><title>Welcome</title>"}
    report, calls = run(table, ["https://v.example/one", "https://v.example/two"])
    assert [s.reason_kind for s in report.sites] == ["robots-unreadable"] * 2
    assert calls == ["https://v.example/robots.txt", "https://v.example/welcome"]
