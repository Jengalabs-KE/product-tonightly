"""A page is taken as our place only when the loader's own rules would merge it on their own."""

from __future__ import annotations

import pytest
from conftest import WEB, FakeStore, target

from tonightly_gmaps.match import choose, decide
from tonightly_gmaps.parse import Found
from tonightly_gmaps.reader import FixtureReader, Page

OURS = target(1, "Test Rooftop Lounge")


def _found(name, lat=-1.29, lng=36.82, gid="ChIJTestPlaceAAA1"):
    return Found(name, f"https://www.google.com/maps/place/{gid}", gid, lat, lng)


def _facts(name, lat=-1.29, lng=36.82, **over):
    return {"name": name, "lat": lat, "lng": lng, "phone": None, "website": None, **over}


# Which result is worth a page ------------------------------------------------------------------------

def test_one_same_name_close_by_is_opened():
    c = choose(OURS, [_found("Test Rooftop Lounge"), _found("Quite Another Place")])
    assert c.action == "open" and c.found.name == "Test Rooftop Lounge"


def test_two_with_the_same_name_close_by_are_unsure():
    assert choose(OURS, [_found("Test Rooftop Lounge"), _found("Test Rooftop Lounge", gid="x" * 12)]).action == "unsure"


def test_the_same_name_across_town_is_not_ours():
    assert choose(OURS, [_found("Test Rooftop Lounge", lat=-1.35)]).action == "none"
    assert choose(OURS, [_found("Test Rooftop Lounge", lat=None, lng=None)]).action == "none"


def test_an_alike_name_is_opened_only_when_a_phone_or_website_could_prove_it():
    alike = [_found("Test Rooftop Lounge and Grill Nine")]
    assert choose(OURS, alike).action == "unsure"
    assert choose(target(1, "Test Rooftop Lounge", phone="+254712000000"), alike).action == "open"


# Is the page our place --------------------------------------------------------------------------------

def test_same_name_same_kind_close_by_is_ours():
    d = decide(_facts("Test Rooftop Lounge"), "drinks", OURS, [])
    assert d.action == "same" and d.place_id == OURS.place_id


def test_same_name_of_another_kind_is_unsure_without_proof():
    assert decide(_facts("Test Rooftop Lounge"), "wellness", OURS, []).action == "queue"


def test_a_shared_phone_proves_an_alike_name():
    ours = target(1, "Test Rooftop Lounge", phone="+254712345678")
    d = decide(_facts("Test Rooftop", phone="0712345678"), "drinks", ours, [])
    assert d.action == "same"


@pytest.mark.parametrize("ours, theirs", [
    ("https://www.instagram.com/venue_a", "https://www.instagram.com/venue_b"),
    ("https://facebook.com/venue_a", "https://m.facebook.com/venue_b"),
    ("facebook.com/venue_a", "https://www.facebook.com/venue_b/"),
    ("https://instagram.com./venue_a", "https://instagram.com./venue_b"),
    ("https://linktr.ee/venue_a", "https://linktr.ee/venue_b"),
])
@pytest.mark.parametrize("name, other", [("Blue Door", "Blue Moor"), ("Mtaa", "Mtaa Social")])
def test_two_pages_on_one_social_site_are_not_a_shared_website(ours, theirs, name, other):
    place = target(1, name, website=ours)
    d = decide(_facts(other, website=theirs), "drinks", place, [])
    assert d.action == "queue" and d.parts["website"] == 0
    # Nor is such a website a reason to spend a page on a name that is only alike.
    assert choose(place, [_found(other)]).action == "unsure"


def test_a_neighbour_with_its_own_instagram_page_is_never_written(run_job, tmp_path):
    """Our "Blue Door" and the page of "Blue Moor", each with an Instagram link, on one spot."""

    class Reader(FixtureReader):
        def read(self, url):
            return Page("https://www.google.com/maps/place/Blue+Moor/data=!1s0xaaa1:0xbbb1!8m2!3d-1.29!4d36.82",
                        '<h1 class="DUwDvf">Blue Moor</h1><button class="DkEaL">Cocktail bar</button>'
                        '<a data-item-id="authority" href="https://www.instagram.com/bluemoor"></a>')

    store = FakeStore()
    ours = target(1, "Blue Door", website="https://www.instagram.com/bluedoor")
    res = run_job([ours], reader=Reader(WEB), store=store)
    assert store.written == [] and res.counts["unsure"] == 1
    assert "Blue Moor" in (tmp_path / "state" / "unsure.jsonl").read_text(encoding="utf-8")


def test_a_website_of_its_own_still_proves_an_alike_name():
    ours = target(1, "Test Rooftop Lounge", website="https://www.test-rooftop.example/menu")
    assert decide(_facts("Test Rooftop", website="http://test-rooftop.example"), "drinks", ours, []).action == "same"
    assert choose(ours, [_found("Test Rooftop Lounge and Grill Nine")]).action == "open"


def test_far_from_our_pin_is_not_taken():
    assert decide(_facts("Test Rooftop Lounge", lat=-1.30), "drinks", OURS, []).action != "same"


def test_a_page_that_fits_two_of_our_places_is_unsure():
    twin = target(2, "Test Rooftop Lounge")
    d = decide(_facts("Test Rooftop Lounge"), "drinks", OURS, [twin])
    assert d.action == "queue"


def test_a_page_that_fits_our_neighbour_better_is_not_ours():
    ours = target(1, "Test Rooftop Lounge Annex", category="food")
    neighbour = target(2, "Test Rooftop Lounge")
    d = decide(_facts("Test Rooftop Lounge"), "drinks", ours, [neighbour])
    assert d.action == "queue" and d.reason == "fits_another_of_our_places"


def test_another_name_altogether_is_no_match():
    assert decide(_facts("Zebra Hardware", lat=-1.2915), "other", OURS, []).action == "new"
