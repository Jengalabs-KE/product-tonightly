"""The rule for places that are no place to go out to: names and kinds only, no database. All names are made up."""

from __future__ import annotations

from pathlib import Path

import pytest

from tonightly_ingest import going_out
from tonightly_ingest.going_out import (
    HISTORIC,
    HOME,
    SCHOOL,
    SourceKind,
    box_of,
    decide,
    from_file,
    kind_key,
    main,
    name_rule,
    shown_kind,
)

ONE = [SourceKind("overture", "event_venue", True)]

HIDDEN = {
    "Testwood Flats": HOME,
    "Jacaranda Made Up Apartments": HOME,
    "Sunbird Apartment": HOME,
    "Test Heights Apts": HOME,
    "Acacia Test Estate": HOME,
    "Madeup Gardens Estate Phase 2": HOME,
    "Baobab Court": HOME,
    "Test Ridge Courts": HOME,
    "MAPLE COURT": HOME,
    "Palm Villas": HOME,
    "Test Creek Villas & Gardens": HOME,
    "Fleti za Mfano": HOME,
    "Nyumba za Kupangisha Mfano": HOME,
    "Vyumba vya kupangisha - Mtaa wa Mfano": HOME,
    "nyumba ya kukodisha mfano": HOME,
    "Ghorofa za Kupanga Mfano": HOME,
    "Maghorofa ya Mfano": HOME,
    "Résidence Exemple Apartments": HOME,
    "Court, The Example": HOME,
    "Example-Court": HOME,
    "Barclay Test Court": HOME,
    "Innsworth Flats": HOME,
    "Testville Primary School": SCHOOL,
    "Made Up Girls High School": SCHOOL,
    "Example Academy": SCHOOL,
    "Hilltop Test Academies": SCHOOL,
    "Sample Driving School": SCHOOL,
    "Shule ya Msingi Mfano": SCHOOL,
    "SHULE YA MFANO": SCHOOL,
    "Akademi ya Mfano": SCHOOL,
    "Mfano Chekechea": SCHOOL,
    "Example School of Accounting": SCHOOL,
    "Clubb Test Academy": SCHOOL,
    "Barnaby Example School": SCHOOL,
    # pxl6r-fix1
    "Madeup Lake University": SCHOOL,
    "Universities of Testville": SCHOOL,
    "Example Technical College": SCHOOL,
    "Sample Kindergarten": SCHOOL,
    "Little Testers Nursery": SCHOOL,
    "Madeup Day Care": SCHOOL,
    "Sunny Example Daycare Centre": SCHOOL,
    "Mfano Day-Care": SCHOOL,
    "Chuo cha Mfano": SCHOOL,
    "Chuo Kikuu cha Mfano": SCHOOL,
    "Kituo cha Watoto Mfano": SCHOOL,
    "Kituo cha Kulelea Watoto": SCHOOL,
    "Testwood Hostel": HOME,
    "Example Ladies Hostels": HOME,
    "Madeup Hill Residences": HOME,
    "Hosteli ya Mfano": HOME,
    "Bweni la Wasichana Mfano": HOME,
    "Makazi ya Mfano": HOME,
}
# A real kind of place to go that has the word in its name: one for each word added in pxl6r-fix1.
HAS_THE_WORD = {
    "university": "University Arms",
    "college": "College Arms",
    "kindergarten": "Kindergarten Cocktail Bar",
    "nursery": "Nursery Gardens Cafe",
    "nurseries": "Madeup Rose Nurseries",
    "day care": "Day Care Coffee House",
    "daycare": "Doggy Daycare Lounge",
    "hostel": "Backpackers Hostel Example",
    "hostels": "Old Hostels Brewery",
    "residences": "Example Hotel & Residences",
    "chuo": "Mkahawa wa Chuo",
    "kituo cha watoto": "Makumbusho ya Kituo cha Watoto",
    "hosteli": "Klabu ya Hosteli",
    "bweni": "Baa ya Bweni",
    "makazi": "Hoteli ya Makazi",
}
KEPT = [
    # the word is part of a place to go
    "Madeup Food Court",
    # found by the dry run over the made-up place list of services/vendor-import
    "Acacia Court Suites",
    "Acacia Court Brunch Terrace",
    "The Old School Bar",
    "Old School",
    "Old Skool Vinyl",
    "Test Tennis Courts",
    "Example Squash Court",
    "Basketball Court Mfano",
    "Sample Dance School",
    "Made Up Cooking School",
    "Test Salsa Academy",
    "Example Surf School",
    "Sample Yoga Academy",
    "Test Wine Estate",
    "Madeup Coffee Estate",
    "Example Tea Estate",
    "Example Salt Flats",
    # the name also says a place to go
    "Court Grill",
    "Estate Restaurant & Lounge",
    "Villas Spa",
    "Academy Theatre",
    "School Lane Café",
    "The Flats Club",
    "Test Court Hotel",
    "Example Estate Gallery",
    "Court Yard Pub",
    "Academy Gym",
    "Old Estate Museum",
    "Villas Resort",
    "Mkahawa wa Shule",
    "Hoteli ya Court Mfano",
    "Klabu ya Estate",
    "School House Bakery",
    "Test Apartments B&B",
    "Holiday Villas Mfano",
    "Serviced Apartments Example",
    "Furnished Flats Sample",
    "Estate Nyama Choma",
    "Court Pizza",
    # the word is only part of another word, or one that is not on the list
    "Courtyard Example",
    "Courtney's Test Place",
    "Schooner Example",
    "Scholars Test Garden",
    "Flat White Example",
    "Villa Example",
    "Real Test Estates Lounge",
    "Academia Example",
    "Apartheid Test Memorial",
    "Nyumba ya Mfano",
    "Nyumbani Mfano",
    "Example Gardens",
    "Testwood Hall",
]


@pytest.mark.parametrize(("word", "name"), HAS_THE_WORD.items())
def test_each_new_word_has_a_place_to_go_that_keeps_it_in_its_name(word, name):
    assert word in going_out.plain(name)
    assert name_rule(f"Testville {word}"), "the word alone hides"
    assert not decide(name, "event_venue", ONE).hide


# 100 made-up names of places to go, of the kinds one meets, written by kind and not from the word lists. At most two
# of them may be hidden. The last block has the hard ones.
GOOD = """
Madeup Garden Grill; The Copper Spoon; Mama Testa's Kitchen; Blue Heron Bistro; Nyama Corner; Example Rooftop;
Sakura Test Ramen; Casa Ejemplo; The Salty Goat; Testville Creamery; Saffron Example; Pepper & Lime; Kahawa
Mfano; The Daily Grind; Bean There Example; Little Lisbon Madeup; Spice Route Test; The Fish Market Mfano;
Burger Shed; Green Bowl Example; The Tipsy Tester; Example Taproom; Whistling Duck; Moonlight Terrace; The
Velvet Room; Club Ejemplo; Sauti Madeup Lounge; The Basement Test; Neon Jungle; Bar Mfano; Sundowner Deck; The
Hop Yard; Gin & Tonic Example; The Cellar Door; Jua Beach Bar; Madeup Jazz Corner; The Green Room; Vinyl
Vault; Test & Tonic; Karaoke Kings Example; Madeup National Theatre; Example Concert Hall; The Little Stage;
Testville Arena; Mfano Amphitheatre; Riverside Festival Grounds; The Warehouse Example; Studio Nine Madeup;
Improv School Comedy Nights; The Print Works; Gallery Ejemplo; Museum of Made-up Things; Sculpture Walk Test;
The Story Museum; Example Cinema; Starlight Drive-In; Open Mic Mfano; Salsa Nights Testville; Made-up Poetry
Cafe; The Glass House; Example Water Park; Testville Go-Karts; Bowl-O-Madeup; Escape Room Mfano; Trampoline
Test Park; The Climbing Wall; Lake Example Boats; Madeup Giraffe Walk; Butterfly House Test; Test Forest
Trails; Paintball Mfano; Arcade Example; Mini Golf Madeup; Ice Rink Testville; Sunday Farmers Market Example;
Masai Made-up Market; Adventure Ropes Test; Horse Trails Example; The Maze; Picnic Point Mfano; Lotus Test
Spa; Example Hot Springs; Yoga Loft Madeup; The Steam Room; Hilltop Test Lodge; Sea Breeze Example Resort;
Made-up Safari Camp; Treehouse Mfano; The Old Mill Inn; Hotel Ejemplo; College Arms; Nursery Gardens Cafe;
Court Grill; Old School Bar; Estate Coffee Tasting Room; Tennis Court Cafe; University Club Madeup; Hostel Bar
Example; Villa Mfano; Academy Theatre
"""


def test_at_most_two_of_a_hundred_places_to_go_are_hidden():
    names = [" ".join(n.split()) for n in GOOD.split(";")]
    assert len(names) == len(set(names)) == 100
    hidden = [n for n in names if decide(n, "event_venue", ONE).hide]
    assert len(hidden) <= 2, hidden


CLEAR = [
    "restaurant",
    "Italian Restaurant",
    "bar",
    "sports_bar",
    "cafe",
    "coffee_shop",
    "pub",
    "dance_club",
    "night_club",
    "hotel",
    "Boutique Hotel",
]


@pytest.mark.parametrize("kind", CLEAR)
@pytest.mark.parametrize(("name", "rule"), [("Baobab Court", HOME), ("Testville College", SCHOOL)])
def test_a_source_that_says_restaurant_bar_cafe_club_or_hotel_is_not_overruled_by_a_name(kind, name, rule):
    verdict = decide(name, kind, [SourceKind("overture", kind, True)])
    assert (verdict.hide, verdict.rule, verdict.kept) == (False, rule, "clear_kind")
    # Also when the place stands under another kind and its source says it.
    assert decide(name, "event_venue", [SourceKind("overture", kind, True)]).kept == "clear_kind"


@pytest.mark.parametrize("kind", ["event_venue", "barber", "hostel", "theatre_venue", "embark_point", None])
def test_any_other_kind_says_nothing_for_it(kind):
    assert decide("Baobab Court", kind, [SourceKind("overture", kind, True)]).hide


def test_each_run_has_its_own_list():
    runs = {going_out.refresh_run("overture") for _ in range(50)}
    assert len(runs) == 50
    assert all(r.startswith("refresh-overture-") and len(r) <= 80 for r in runs)


def test_there_are_enough_names_and_half_of_them_are_kept():
    assert len(HIDDEN) + len(KEPT) >= 60
    assert len(KEPT) >= len(HIDDEN)


@pytest.mark.parametrize(("name", "rule"), HIDDEN.items())
def test_a_name_that_says_homes_or_a_school_is_hidden(name, rule):
    verdict = decide(name, "event_venue", ONE)
    assert (verdict.hide, verdict.rule) == (True, rule)
    assert verdict.word


@pytest.mark.parametrize("name", KEPT)
def test_a_name_that_says_a_place_to_go_or_only_looks_like_it_is_kept(name):
    assert name_rule(name) is None
    assert not decide(name, "event_venue", ONE).hide


STAYS = ["service_apartment", "Serviced Apartments", "holiday_rental_home", "guest_house", "staycation"]


@pytest.mark.parametrize("kind", STAYS)
def test_flats_that_are_what_is_offered_are_kept_but_a_school_is_not(kind):
    verdict = decide("Baobab Apartments", kind, [SourceKind("overture", kind, True)])
    assert (verdict.hide, verdict.kept) == (False, "stay")
    assert decide("Baobab School", kind, [SourceKind("overture", kind, True)]).hide


def test_a_second_source_or_the_open_map_keeps_it():
    bar = SourceKind("fsq", "bar", True)
    assert decide("Baobab Court", "event_venue", [*ONE, bar]).kept == "second_source"
    assert decide("Baobab Court", "bar", [SourceKind("osm", "bar", True)]).kept == "open_map"
    # A second source that says it is an office or a house says nothing for it.
    assert decide("Baobab Court", "event_venue", [*ONE, SourceKind("fsq", "office", False)]).hide


def test_a_historic_site_needs_a_second_source_or_the_open_map():
    def site(*sources):
        return decide("Example Gate", "historic_site", [SourceKind(s, k, True) for s, k in sources])

    assert site(("overture", "historic_site")) == going_out.Verdict(True, HISTORIC, "historic site")
    assert site(("fsq", "historic_site")).hide
    assert decide("Example Gate", "Historic Site", []).hide
    assert not site(("osm", "historic_site")).hide
    assert not site(("overture", "historic_site"), ("wikidata", "historic_site")).hide
    assert not site(("overture", "historic_site"), ("fsq", "museum")).hide
    for kind in ("museum", "park", "art_gallery", "monument", "garden"):
        assert not decide("Example Gate", kind, [SourceKind("overture", kind, True)]).hide


def test_small_helpers():
    assert kind_key("  Historic  Site ") == "historic_site"
    assert kind_key(None) == ""
    assert name_rule(None) is None
    assert box_of([]) is None
    box = box_of([(36.8, -1.3), (36.9, -1.2)])
    assert box.contains(36.8, -1.3) and box.contains(36.9, -1.2)
    assert (
        shown_kind("food", "restaurant")
        and not shown_kind("other", None)
        and not shown_kind("business", "Coworking Space")
    )


def test_a_file_can_be_tried_without_a_database(capsys):
    path = Path(__file__).parent / "fixtures" / "overture_places_sample.ndjson"
    rep = from_file(path)
    assert rep.looked_at > 0
    assert main(["--file", str(path)]) == 0
    assert "would be hidden" in capsys.readouterr().out


def test_without_a_database_address_the_command_says_so(capsys):
    assert main(["--dry-run"], env={}) == 2
    assert "DATABASE_URL" in capsys.readouterr().err
