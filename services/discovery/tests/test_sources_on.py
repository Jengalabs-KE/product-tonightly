"""pfsrc: which outside sources the committed Nairobi config switches on, and that each one's kill switch works.

Offline: SQLite and a transport that records what would have been asked for. No live call anywhere.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from discovery import search_trends as st
from discovery.config import load_city
from discovery.fetch import PoliteFetcher, Response
from discovery.optout import OptOutList
from discovery.pipeline import run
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
        "by": "Nilay", "date": "2026-12-22", "kept_at": "DECISIONS.md row 53"}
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
