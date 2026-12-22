"""pfsrc: which outside sources the committed Nairobi config switches on, and that each one's kill switch works.

Offline: SQLite and a transport that records what would have been asked for. No live call anywhere.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from discovery import search_trends as st
from discovery.adapters.base import AdapterContext
from discovery.adapters.feeds import LumaAdapter
from discovery.config import load_city
from discovery.fetch import Blocked, PoliteFetcher, Response
from discovery.normalise import normalise_event
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.sites import permission_problem
from discovery.store import Store

ROOT = Path(__file__).resolve().parents[1]
NIGHT = datetime(2026, 12, 23, 1, tzinfo=ZoneInfo("Africa/Nairobi"))
LUMA, TRENDS = "luma:nairobi", "gtrends:nairobi"
# On by default in the config (no `enabled` line). Neither asks a site for anything: a poster queue, and seed pages
# that are read only when cleared in config/seeds/nairobi-clearance.toml (none is).
ON_BY_DEFAULT = {"jsonld:seeds", "poster:whatsapp"}


class Recorder:
    def __init__(self) -> None:
        self.asked: list[str] = []

    def __call__(self, url, headers, timeout):
        self.asked.append(url)
        return Response(url=url, status=404, text="", final_url=url)


def fetcher(rec: Recorder) -> PoliteFetcher:
    return PoliteFetcher(transport=rec, optout=OptOutList(), min_interval=0, sleep=lambda s: None)


def test_only_luma_and_search_trends_are_switched_on_by_decision():
    city = load_city("nairobi")
    assert {s.id for s in city.sources if s.enabled} == {LUMA, TRENDS} | ON_BY_DEFAULT
    assert city.source(LUMA).options["permission"] == {
        "by": "Nilay", "date": "2026-12-22", "kept_at": "DECISIONS.md row 53", "kind": "founder_decision"}
    decisions = (ROOT.parents[1] / "DECISIONS.md").read_text()
    row = next(line for line in decisions.splitlines() if line.startswith("| 53 |"))
    assert "Luma" in row and "Google Trends" in row and "22 Dec 2026" in row


def test_the_seed_pages_left_on_ask_no_site_for_anything():
    rec = Recorder()
    run(load_city("nairobi"), "jsonld:seeds", store=Store(), fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT,
        data_dir=ROOT, dry_run=True)
    assert rec.asked == []


def test_luma_asks_only_for_its_feed_and_its_host_s_robots_txt():
    rec, city = Recorder(), load_city("nairobi")
    run(city, LUMA, store=Store(), fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT, data_dir=ROOT)
    feed = city.source(LUMA).options["url"]
    assert rec.asked and set(rec.asked) <= {"https://api.lu.ma/robots.txt", feed}


@pytest.mark.parametrize("kill", ["switch", "purge"])
def test_luma_s_kill_switch_stops_every_request(kill):
    rec, city, store = Recorder(), load_city("nairobi"), Store()
    store.ensure_sources(city, NIGHT)
    if kill == "switch":
        city.source(LUMA).enabled = False
    else:
        store.purge_source(LUMA, NIGHT, "pfsrc test")
    run(city, LUMA, store=store, fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT, data_dir=ROOT)
    assert rec.asked == []


@pytest.mark.parametrize("kill", ["switch", "purge"])
def test_search_trends_kill_switch_stops_every_request(kill):
    rec, city, store = Recorder(), load_city("nairobi"), Store()
    store.ensure_sources(city, NIGHT)
    if kill == "switch":
        city.source(TRENDS).enabled = False
    else:
        store.purge_source(TRENDS, NIGHT, "pfsrc test")
    res = st.run_once(city, store, fetcher(rec), OptOutList(), NIGHT, state=st.RunState(None), notifier=None)
    assert res.status == "skipped" and rec.asked == []


def test_a_robots_redirect_from_another_site_never_reaches_a_luma_page():
    """With Luma on: a promoter whose robots.txt forwards to its Luma page is not followed (plan/18 2c)."""
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        return Response(url=url, status=302, text="", final_url=url, location="https://luma.com/made-up-event")

    f = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    feed = load_city("nairobi").source(LUMA).options["url"]
    for reading_feed in (False, True):
        asked.clear()
        f._robots.clear()
        with pytest.raises(Blocked):
            if reading_feed:
                with f.luma_feed(feed):
                    f.get("https://promoter.example/")
            else:
                f.get("https://promoter.example/")
        assert asked == ["https://promoter.example/robots.txt"]


def test_luma_s_own_robots_txt_may_move_between_its_hosts_while_the_feed_is_read():
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        if url == "https://lu.ma/robots.txt":
            return Response(url=url, status=301, text="", final_url=url, location="https://luma.com/robots.txt")
        return Response(url=url, status=404 if url.endswith("robots.txt") else 200, text="x", final_url=url)

    f = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    with f.luma_feed("https://lu.ma/ics/made-up"):
        f.get("https://lu.ma/ics/made-up")
    assert "https://luma.com/robots.txt" in asked


@pytest.mark.parametrize("host", ["JANE TESTPERSON", "Jane Testperson | Nairobi", "Jane Bar", "Kilele Hub"])
def test_no_luma_host_name_is_kept_anywhere(host):
    city, rec = load_city("nairobi"), Recorder()
    ics = "\r\n".join([
        "BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:evt-made-up@events.lu.ma", "DTSTART:20261226T150000Z",
        f'ORGANIZER;CN="{host}":MAILTO:calendar-invite@lu.ma', "SUMMARY:Made-up rooftop night",
        "LOCATION:Made-up Hall\\, Westlands\\, Nairobi", "END:VEVENT", "END:VCALENDAR", ""])
    ctx = AdapterContext(city=city, fetcher=fetcher(rec), now=NIGHT, data_dir=ROOT, optout=OptOutList())
    adapter = LumaAdapter(city.source(LUMA), ctx)
    raw = adapter.from_ics("https://api.lu.ma/ics/made-up", ics)[0]
    assert raw.fields["organiser"] is None and host not in repr(raw)
    raw.fields["organiser"] = host  # an item read before this rule: normalise drops it too
    assert normalise_event(raw, city).organiser is None


@pytest.mark.parametrize("source", [LUMA, TRENDS])
def test_a_purge_before_the_first_run_holds(source):
    store = Store()
    store.purge_source(source, NIGHT, "pfsrc test")
    assert source in store.purged_sources()
    store.ensure_sources(load_city("nairobi"), NIGHT)  # the first run does not undo it
    assert source in store.purged_sources()


def test_the_founder_s_yes_does_not_open_a_ticket_site():
    yes = {"by": "Nilay", "date": "2026-12-22", "kept_at": "DECISIONS.md row 53"}
    assert "consent" in permission_problem("ticketing", True, {"permission": {**yes, "kind": "founder_decision"}})
    assert "kind" in permission_problem("ticketing", True, {"permission": yes})
    assert permission_problem("luma", True, {"permission": {**yes, "kind": "founder_decision"}}) is None
