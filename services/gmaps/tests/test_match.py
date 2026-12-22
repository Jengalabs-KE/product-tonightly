"""A page is taken as our place only when the loader's own rules would merge it on their own."""

from __future__ import annotations

from conftest import target

from tonightly_gmaps.match import choose, decide
from tonightly_gmaps.parse import Found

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
