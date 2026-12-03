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
    with pytest.raises(NetworkInTest):
        probe_site("https://kilimani-bistro.example/", fetcher)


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
                    "sites.google.com", "goo.gl", "maps.app.goo.gl", "g.co", "g.page", "lh3.googleusercontent.com", "youtu.be"],
    "social-host": ["instagram.com", "www.facebook.com", "m.facebook.com", "fb.me", "fb.com", "vm.tiktok.com", "x.com",
                    "twitter.com", "t.co", "threads.net", "www.threads.com"],
}


@pytest.mark.parametrize("kind", list(REFUSED))
def test_refused_hosts_are_named(kind):
    assert [refused_host(h) for h in REFUSED[kind]] == [kind] * len(REFUSED[kind])
    assert refused_host(REFUSED[kind][0].upper() + ".") == kind


@pytest.mark.parametrize("host", ["kilimani-bistro.example", "googleplex-cafe.example", "notgoogle.com", "google-fans.example",
                                  "at.co.ke", "mygoo.gl.example", "xx.com", "fb.me.example"])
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
