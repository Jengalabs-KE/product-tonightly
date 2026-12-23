"""Reading made-up pages: walls, search results, one place's facts, and what is never read."""

from __future__ import annotations

import json

import pytest
from conftest import ROOFTOP_GID, WEB

from tonightly_gmaps import parse
from tonightly_gmaps._reuse import price
from tonightly_gmaps.record import page_url, search_url

ROOFTOP_URL = ("https://www.google.com/maps/place/Test+Rooftop+Lounge/data=!4m7!3m6!1s0xaaa1:0xbbb1"
               f"!8m2!3d-1.2921000!4d36.8219000!19s{ROOFTOP_GID}")


def _html(name: str) -> str:
    return (WEB / name).read_text(encoding="utf-8")


def _page(body: str, name: str = "Test Bar") -> str:
    return f'<div role="main" aria-label="{name}"><h1 class="DUwDvf">{name}</h1>{body}</div>'


def _facts(body: str) -> dict:
    return parse.place(_page(body), ROOFTOP_URL)


def test_place_page_gives_the_venue_facts():
    f = parse.place(_html("place_rooftop.html"), ROOFTOP_URL + "?authuser=0&hl=en")
    assert f["place_id"] == ROOFTOP_GID
    assert f["url"] == ROOFTOP_URL
    assert f["name"] == "Test Rooftop Lounge"
    assert (f["lat"], f["lng"]) == (-1.2921, 36.8219)
    assert (f["rating"], f["rating_count"]) == (4.4, 1210)
    assert f["price"] == "$$"
    assert f["category"] == "Cocktail bar"
    assert f["status"] is None  # the closed notice further down belongs to another place
    assert f["address"] == "Test Towers, 12 Example Road, Nairobi"
    assert f["phone"] == "0712345678"
    assert f["website"] == "https://test-rooftop.example"


def test_reviews_names_photos_and_other_places_are_never_read():
    blob = json.dumps(parse.place(_html("place_rooftop.html"), ROOFTOP_URL))
    for planted in ("Jane", "jane.test", "Great views", "photo-of-people", "Local Guide", "Other Made-up", "3.1", "77"):
        assert planted not in blob, planted


def test_a_day_the_page_does_not_give_is_not_known_never_closed():
    """Monday open, Tuesday says Closed, Friday is a holiday, Sunday cannot be read, two days are
    not on the page: only the days given and readable are kept."""
    f = parse.place(_html("place_rooftop.html"), ROOFTOP_URL)
    assert f["opening_hours"] == [{"day": "Monday", "hours": "5–11 PM"}, {"day": "Tuesday", "hours": "Closed"},
                                  {"day": "Saturday", "hours": "12–3 PM, 6 PM–2 AM"}]
    week = parse.hours.parse_week(f["opening_hours"])
    assert week == {"0": ["17:00-23:00"], "1": [], "5": ["12:00-15:00", "18:00-02:00"]}
    for unknown in ("2", "3", "4", "6"):
        assert unknown not in week


def test_hours_from_the_one_line_form_and_the_closed_notice():
    f = parse.place(_html("place_grill.html"), ROOFTOP_URL)
    assert f["status"] == "closed_temporarily"
    assert f["price"] == "KES 1,000–2,000"
    assert (f["rating"], f["rating_count"]) == (None, None)
    assert parse.hours.parse_week(f["opening_hours"]) == {
        "0": [], "1": ["12:00-22:00"], "3": ["00:00-24:00"]}  # Wednesday is a holiday: not known


def test_hours_from_one_label_a_day():
    body = "".join(f'<button aria-label="{x}, Copy open hours"></button>' for x in (
        "Monday, Closed", "Tuesday, 12 to 10 pm", "Friday (Christmas Day), 12 to 10 pm, Hours might differ",
        "Saturday, 12 to 3 pm, 6 to 11 pm", "Sunday, 10 am to 6 pm"))
    assert parse.hours.parse_week(_facts(body)["opening_hours"]) == {
        "0": [], "1": ["12:00-22:00"], "5": ["12:00-15:00", "18:00-23:00"], "6": ["10:00-18:00"]}


def test_no_hours_on_the_page_means_no_hours():
    assert _facts("<div>Open · Closes 11 PM</div>")["opening_hours"] == []
    assert parse.hours.parse_week([]) is None


@pytest.mark.parametrize("body, status", [
    ("<span>Permanently closed</span>", "closed_permanently"),
    ("<span>Temporarily closed</span>", "closed_temporarily"),
    ("<span>Closed · Opens 9 AM</span>", None),  # shut for the night, not closed down
    ("<h2>Updates</h2><span>Permanently closed</span>", None),
])
def test_closed_status(body, status):
    assert _facts(body)["status"] == status


@pytest.mark.parametrize("body, rating, count", [
    ('<div class="F7nice"><span aria-hidden="true">4,6</span><span role="img" aria-label="12 reviews"></span></div>', 4.6, 12),
    ('<span role="img" aria-label="5 stars"></span>', 5.0, None),
    ('<span role="img" aria-label="4.3 stars 120 Reviews"></span>', None, None),  # another place's card
    ('<span role="img" aria-label="5 stars, 1,000 reviews"></span>', None, None),  # the histogram
    ('<span aria-label="12 reviews"></span>', None, None),  # a count with no rating is not kept
])
def test_rating_and_count(body, rating, count):
    f = _facts(body)
    assert (f["rating"], f["rating_count"]) == (rating, count)


@pytest.mark.parametrize("shown, band", [
    ("$20–30", None), ("$10-20", None), ("$100+", None), ("€10–20", None),  # a range in other money: no guess
    ("$ 20–30", None), ("US$20–30", None), ("20–30 €", None), ("$$$$$", None),
    ("$", 1), ("$$", 2), ("$$$$", 4), ("€€", 2), ("$$ · Moderate", 2),
    ("KES 1,000–2,000", 2), ("KSh 4,000+", 4),
])
@pytest.mark.parametrize("body", [
    '<span role="img" aria-label="Price: {0}">{0}</span>',
    '<span role="img" aria-label="Price: {0}"></span>',
    '<span role="img" aria-label="Price range">{0}</span>',
])
def test_price_label_to_band(body, shown, band):
    assert price.band(_facts(body.format(shown))["price"]) == band


def test_a_page_without_a_place_name_is_not_a_place():
    assert parse.place("<div role='main'><h1>Results</h1></div>", ROOFTOP_URL) is None


def test_the_map_view_is_never_taken_as_the_pin():
    link = parse.read_link("https://www.google.com/maps/place/X/@-1.5,36.5,17z/data=!4m2")
    assert (link.google_place_id, link.lat, link.lng) == (None, None, None)


def test_feature_id_when_the_page_gives_no_place_id():
    link = parse.read_link("https://www.google.com/maps/place/X/data=!1s0xeee1:0xfff1!8m2!3d-1.29!4d36.8")
    assert link.google_place_id == "0xeee1:0xfff1"


def test_search_results():
    found = parse.search_results(parse.tree(_html("search_rooftop.html")))
    assert [(f.name, f.google_place_id) for f in found] == [
        ("Test Rooftop Lounge", ROOFTOP_GID), ("Another Made-up Kitchen", "ChIJTestPlaceQQQ9")]  # no ad
    assert "?" not in found[0].url
    assert (found[0].lat, found[0].lng) == (-1.2921, 36.8219)
    assert parse.says_no_result(parse.tree(_html("search_none.html")))


@pytest.mark.parametrize("url, why", [
    ("https://consent.google.com/m?continue=x", "consent wall"),
    ("https://accounts.google.com/v3/signin", "login wall"),
    ("https://www.google.com/ServiceLogin?x", "login wall"),
    ("https://www.google.com/sorry/index?continue=x", "CAPTCHA"),
])
def test_walls_told_by_the_address(url, why):
    assert why in parse.wall_in_url(url)


@pytest.mark.parametrize("html, why", [
    ('<form action="https://consent.google.com/save"></form>', "consent wall"),
    ("<h1>Before you continue to Google Maps</h1><p>Before you continue to Google</p>", "consent wall"),
    ('<iframe src="https://www.google.com/recaptcha/api2/anchor"></iframe>', "CAPTCHA"),
    ('<div class="g-recaptcha"></div>', "CAPTCHA"),
    ("<p>Our systems have detected unusual traffic from your computer network.</p>", "CAPTCHA or block"),
    ("<div>You're seeing a limited view of Google Maps.</div>", "limited view"),
    ("<div>Sign in to see photos and reviews</div>", "login wall"),
])
def test_walls_told_by_the_page(html, why):
    assert why in parse.wall_in_page(parse.tree(html))


def test_an_ordinary_page_is_no_wall():
    """A Sign in button, a script's text and a review's text are not walls."""
    assert parse.wall_in_page(parse.tree(_html("place_rooftop.html") + "<a>Sign in</a>")) is None
    assert parse.wall_in_page(parse.tree(_html("search_rooftop.html"))) is None
    assert parse.wall_in_url("https://www.google.com/maps/place/x") is None


def test_urls_we_open_or_keep():
    url = search_url("Test? #1 / Bar", "Westlands", "Nairobi", -1.2, 36.8)
    assert url.startswith("https://www.google.com/maps/search/Test%3F+%231+%2F+Bar+Westlands+Nairobi/@-1.200000,36.800000")
    assert page_url(ROOFTOP_URL + "?hl=en#x") == ROOFTOP_URL
    for bad in ("http://www.google.com/maps/place/x", "https://google.example/maps/place/x",
                "https://www.google.com/maps/search/x", "https://www.google.com/maps/place/",
                "https://u@www.google.com/maps/place/x", "https://www.google.com:8080/maps/place/x",
                "https://www.google.com/maps/place/x/../../search", None):
        assert page_url(bad) is None, bad
