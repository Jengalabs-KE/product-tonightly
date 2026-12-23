"""pxread: the list Tilly's page reader keeps off is made from this service's lists and never differs from them."""

from __future__ import annotations

import re

from discovery import reader_list
from discovery.config import load_city
from discovery.fetch import SOCIAL_HOSTS
from discovery.sites import LUMA_HOSTS, SITES, Site

FIX = "out of step: run `PYTHONPATH=src python -m discovery.reader_list` in services/discovery and commit the file"


def _entries(text: str) -> set[str]:
    return set(re.findall(r"^  '([^']+)',$", text, re.M))


def test_the_page_readers_list_is_the_one_made_from_ours():
    assert reader_list.TARGET.read_text(encoding="utf-8") == reader_list.render(), FIX


def test_it_holds_every_refused_and_held_site():
    listed = _entries(reader_list.TARGET.read_text(encoding="utf-8"))
    for site in SITES.values():  # no parser, and parser sites held until a yes
        assert set(site.hosts) <= listed, site.name
    assert {"hustlesasa.com", "hustle.events"} <= listed
    assert set(LUMA_HOSTS) | set(SOCIAL_HOSTS) | load_city("nairobi").held_hosts() <= listed


def test_a_site_added_or_taken_away_here_makes_the_lists_differ(monkeypatch):
    committed = reader_list.TARGET.read_text(encoding="utf-8")
    monkeypatch.setitem(SITES, "madeup", Site("madeup", ("madeup.example",), False, robots="", terms=""))
    assert reader_list.render() != committed
    monkeypatch.delitem(SITES, "madeup")
    monkeypatch.delitem(SITES, "madfun")
    assert reader_list.render() != committed


def test_a_ticket_site_switched_on_for_the_nightly_read_stays_closed_to_the_page_reader(monkeypatch):
    monkeypatch.setattr("discovery.config.CityConfig.held_hosts", lambda self, *a: set())
    assert {"ticketsasa.com", "mookh.com", "quicket.co.ke", "quicket.com"} <= _entries(reader_list.render())
