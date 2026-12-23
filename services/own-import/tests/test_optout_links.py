"""An opt-out given as a link, written a little differently from the link we hold. Made-up names only."""

from __future__ import annotations

import pytest
from conftest import FETCHED, FakeStore, deliver, own_source, place_rec

from tonightly_own import importer
from tonightly_own.store import PlaceInfo, opted_out

HELD = "https://www.instagram.com/testrooftop"
SAME = [
    "https://www.instagram.com/testrooftop/",
    "https://instagram.com/testrooftop",
    "http://www.instagram.com/testrooftop",
    "https://WWW.Instagram.COM/testrooftop",
    "https://www.instagram.com/testrooftop?igsh=abc",
]
OTHER = [
    "https://www.instagram.com/testroof",
    "https://www.instagram.com/testrooftopbar",
    "https://www.instagram.com/othervenue",
]


def place(instagram: str) -> PlaceInfo:
    return PlaceInfo("p1", "live", "open", "Test Rooftop", city="nairobi", country="KE", instagram=instagram)


@pytest.mark.parametrize("pattern", SAME)
@pytest.mark.parametrize("held", [HELD, "@testrooftop"])
def test_every_form_of_the_link_is_opted_out(pattern, held):
    assert opted_out(None, place(held), [(pattern, "url")])


@pytest.mark.parametrize("pattern", OTHER)
def test_another_account_is_left_alone(pattern):
    assert not opted_out(None, place(HELD), [(pattern, "url")])


@pytest.mark.parametrize(
    "pattern, skipped",
    [
        ("http://www.place-1.example/menu/", 1),
        ("https://place-1.example/menu?utm_source=qr", 1),
        ("https://place-1.example/men", 0),
        ("https://place-1.example/about", 0),
    ],
)
def test_a_place_in_a_delivery(tmp_path, pattern, skipped):
    store = FakeStore(own_source(onboarded=True))
    store.state["optouts"] = [(pattern, "url")]
    rep = importer.run(store, deliver(tmp_path, [place_rec(1, website="https://place-1.example/menu")]))
    assert rep.counts["skipped_opted_out"] == skipped and rep.counts["new_places"] == 1 - skipped


@pytest.mark.parametrize(
    "pattern, scope, skipped",
    [
        ("http://www.tickets.example/e/1/", "url", 1),
        ("https://tickets.example/e/1?fbclid=x", "url", 1),
        ("https://www.tickets.example/", "domain", 1),
        ("https://tickets.example/e/10", "url", 0),
        ("https://tickets.example/e", "url", 1),
        ("https://tickets.example/e/2", "url", 0),
    ],
)
def test_an_event_in_a_delivery(tmp_path, pattern, scope, skipped):
    store = FakeStore(own_source(onboarded=True))
    store.state["optouts"] = [(pattern, scope)]
    rec = {
        "external_id": "evt-0001-example",
        "title": "Made-up Night",
        "starts_at": "2026-12-30T20:00:00+03:00",
        "venue_lat": -1.26,
        "venue_lng": 36.80,
        "venue_name": "Made-up Hall",
        "ticket_url": "https://tickets.example/e/1",
        "page_url": "https://events.example/e/1",
        "fetched_at": FETCHED,
    }
    rep = importer.run(store, deliver(tmp_path, [rec], kind="events"))
    assert rep.counts["skipped_opted_out"] == skipped
    assert len(store.state["events"]) == 1 - skipped
