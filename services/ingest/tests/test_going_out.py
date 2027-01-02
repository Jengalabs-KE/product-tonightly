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
from tonightly_ingest.kinds_to_go import GO, KINDS, NOT, VAGUE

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
    # pxl6r-fix2
    "Green Lawns Test Estate": HOME,
    "Madeup Court Lanes": HOME,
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
    "Estate Food Hall",
    "College Tap Room",
    "Taproom at the Court",
    "School Speakeasy",
    "Academy Live",
    "Academy Lawns Example",
    "Estate Jazz Evenings",
    "Courts and Cocktails",
    "Estate Wine Tasting Example",
    "Academy of Dance Example",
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


# pxl6r-fix2: a second hundred, half of them hard: the name has a school or home word. Each with the kind its source
# would give; a fifth of them have a vague one or none. Written before the rule was run on them.
HARD = """
Madeup Court Theatre Rooms = theatre_venue; The Old Academy = music_venue; Schoolhouse No. 9 = restaurant; Testville
Estate Vineyard = winery; College Green Example = park; Mfano Court = brewery; The Flats = cocktail_bar; Academy
Nine = dance_club; Villas by the Lake Example = resort; The Court Mfano = food_court; University Hall Testville =
concert_hall; Little School of Gin = distillery; Estate 21 = wine_bar; Example Court Lanes = bowling_alley; The
Nursery = garden; Academy of Made-up Sound = music_venue; Shule Street Kitchen = restaurant; Chuo Square =
food_court; Court 45 = sports_bar; The Apartment = lounge; The Apartment Upstairs = None; Schools Out Example =
comedy_club; Testwood Estate = art_gallery; The College Mfano = pub; King Court Example = movie_theater; Residences
Rooftop Mfano = rooftop_bar; Makazi Sounds = music_venue; Kindergarten Testville = night_club; The Day Care = bar;
Hostel 88 = karaoke_venue; Academy of Smoke = nyama_choma; Example Estate Sculpture Park = museum; Old College
Madeup = museum; Court Steam House = spa; Hosteli Mfano Beats = dance_club; The Villas Kitchen = restaurant; Academy
Live Testville = event_venue; Estate Food Hall = event_venue; College Taproom = None; The School Speakeasy = None;
Courts of Example = escape_room; School of Rock Mfano = arcade; Flats and Sharps = jazz_and_blues_venue; Example
University Museum = museum; Apartment 4B = speakeasy_bar; Made-up Estate Maze = amusement_attraction; Court of Kings
Example = None; Academy Lawns Madeup = event_venue; Villas Nine = hookah_bar; The Estate Mfano = farmers_market; The
Lantern Mfano = bar; Example Yard = event_venue; Blue Door Test = restaurant; Mto Example Deck = None; The Pepper
Tree Madeup = restaurant; Jiko Test = restaurant; Nightjar Example = cocktail_bar; The Foundry Mfano = music_venue;
Plum and Pear Test = cafe; Sable Example = lounge; Cloud Nine Madeup = rooftop_bar; Mango Yard = restaurant; Ngoma
Test Stage = performing_arts_venue; Reel Example = movie_theater; The Loom Mfano = art_gallery; Kiosk 12 Test =
food_stand; Salt and Smoke Example = restaurant; The Anchor Madeup = pub; Mvinyo Test = wine_bar; Bluebird Example =
None; Kite Hill Mfano = park; The Brass Ear = jazz_club; Ember Test = nyama_choma; Maji Example = water_park; Pixel
Den Madeup = arcade; The Long Table Test = restaurant; Chapati Republic = restaurant; Lime Street Example =
food_court; Tembo Test Camp = campground; The Hideout Mfano = bar; Rafiki Example Hall = event_venue; Studio Test
Flow = yoga_studio; Cedar Example = spa; Sunset Point Madeup = viewpoint; The Old Gate Test = restaurant; Waves
Example = beach; The Orchard Mfano = garden; Kilele Test = lodge; Mosaic Example = cultural_center; Drum Circle
Madeup = None; The Parlour Test = ice_cream_shop; Ginger Example = bakery; Ruby Room Mfano = dance_club; The Arches
Test = event_venue; Fig Example = cafe; Marula Test Grounds = fairgrounds; Comet Example = comedy_club; The Tannery
Madeup = museum; Starling Test = hotel; Wazi Example Market = market
"""
# One name under 32 kinds of places to go.
KINDS_32 = """
theatre_venue movie_theater cinema museum art_museum art_gallery concert_hall music_venue opera_house
food_court food_hall
brewery distillery winery taproom speakeasy bowling_alley spa day_spa arcade escape_room karaoke_venue comedy_club
stadium_arena cultural_center zoo aquarium water_park amusement_park golf_course resort market
""".split()


def hard() -> list[tuple[str, str | None]]:
    pairs = [" ".join(n.split()).rsplit(" = ", 1) for n in HARD.split(";")]
    return [(name, None if kind == "None" else kind) for name, kind in pairs]


def hidden_of(pairs) -> list[tuple[str, str | None]]:
    return [(n, k) for n, k in pairs if decide(n, k, [SourceKind("overture", k, True)]).hide]


def test_of_a_hundred_more_half_of_them_hard_at_most_two_are_hidden():
    pairs = hard()
    assert len({n for n, _ in pairs}) == len(pairs) == 100
    words = (going_out.HOME_WORDS, going_out.SCHOOL_WORDS)
    assert sum(any(w.search(going_out.plain(n)) for w in words) for n, _ in pairs) >= 48
    assert len(hidden_of(pairs)) <= 2, hidden_of(pairs)


@pytest.mark.parametrize("name", ["Baobab Court", "Testville School", "Testwood Flats"])
def test_one_name_under_32_kinds_of_places_to_go_is_hidden_under_none(name):
    assert len(set(KINDS_32)) == 32
    assert hidden_of((name, k) for k in KINDS_32) == []
    assert all(decide(name, k, [SourceKind("fsq", k, True)]).kept == "clear_kind" for k in KINDS_32)


# 100 made-up names that are no place to go out to, with the kind a source gives them when it is wrong. The older rule
# hid 92 of them: all but the last six, which say nothing, and the two under "restaurant" and "hotel".
NOT_TO_GO = """
Testwood Flats = event_venue; Madeup Hill Flats = None; Acacia Example Flats = lodging; Mfano Flats Block C =
event_venue; Jacaranda Test Apartments = event_venue; Sunbird Made-up Apartments = lodging; Example Heights
Apartments = None; Riverside Test Apartments = historic_site; Palm Example Apartments = event_venue; Test Ridge Apts
= None; Madeup Court = event_venue; Baobab Test Court = None; Maple Example Court = event_venue; Ndege Made-up Court
= lodging; Kifaru Test Court = event_venue; Simba Example Courts = None; Umoja Test Estate = event_venue; Example
Hill Estate = None; Madeup Gardens Estate = event_venue; Jamii Test Estate Phase 3 = sport_or_fitness_facility;
Mfano Estate Gate B = historic_site; Lake Example Villas = lodging; Palm Test Villas = event_venue; Madeup Creek
Villas = None; Example Ladies Hostel = hostel; Test Boys Hostel = hostel; Campus Made-up Hostels = hostel; Mfano
Students Hostel = event_venue; Madeup Hill Residences = lodging; Example Park Residences = event_venue; Fleti za
Mfano = None; Nyumba za Kupangisha Testville = None; Vyumba vya Kupangisha Mfano = lodging; Maghorofa ya Testville =
None; Makazi ya Mfano = event_venue; Hosteli ya Wasichana Mfano = hostel; Bweni la Wavulana Mfano = hostel;
Testville Primary School = event_venue; Madeup Secondary School = event_venue; Example Girls High School =
auditorium; Mfano Boys High School = sports_ground; Hilltop Test School = library; St Example School =
historic_site; Madeup Junior School = playground; Sunrise Test School = swimming_pool; Lake Example International
School = event_venue; Testville Driving School = None; Madeup Nursing School = event_venue; Example Bible School =
None; Testville Special School = event_venue; Bright Example Academy = event_venue; Madeup Junior Academy = None;
Testville Christian Academy = auditorium; Star Example Academy = event_venue; Little Test Academy = playground;
Mfano Football Academy = sport_or_fitness_facility; Madeup University = event_venue; Example University of Testing =
library; Testville University Graduation Square = event_venue; Madeup Medical College = event_venue; Example
Technical College = None; Testville Teachers College = auditorium; Mfano Business College = conference_center;
Madeup Kindergarten = playground; Example Kindergarten and Play = event_venue; Little Testers Nursery = None; Madeup
Day Care = event_venue; Example Daycare Centre = playground; Testville Day-Care = None; Shule ya Msingi Mfano =
event_venue; Shule ya Upili Testville = None; Chuo cha Ufundi Mfano = event_venue; Chuo Kikuu cha Testville =
library; Akademi ya Mfano = event_venue; Chekechea ya Mfano = None; Kituo cha Watoto Testville = event_venue;
Example Court Swimming Pool = swimming_pool; Madeup Estate Playground = playground; Testville School Hall =
event_venue; Example College Library = library; Mfano School Field = sports_ground; Madeup Estate Community Hall =
event_venue; Testwood Court = restaurant; Madeup Apartments = hotel; Example Estate = park; Testville Academy = gym;
Mfano College = stadium_arena; Madeup Villas = resort; Example Nursery = garden; Testville Estate Office = market;
Live Well Example Apartments = event_venue; Testville Old Gate = historic_site; Madeup Chief's Camp = historic_site;
Example Water Tower = historic_site; Madeup Heights = event_venue; Testville Hardware = None; Example Towers =
event_venue; Mfano Plaza = None; Madeup Gardens Phase 2 = lodging; Testville Clinic Hall = event_venue
"""
# What the rule of before hid of them and this one does not: one goes there by its kind, so a person looks; and "live".
LOST = {
    "Example Estate",
    "Testville Academy",
    "Mfano College",
    "Madeup Villas",
    "Example Nursery",
    "Testville Estate Office",
    "Live Well Example Apartments",
}


def test_what_is_no_place_to_go_is_hidden_as_before_but_for_the_named_ones():
    pairs = [tuple(" ".join(n.split()).rsplit(" = ", 1)) for n in NOT_TO_GO.split(";")]
    assert len({n for n, _ in pairs}) == len(pairs) == 100
    hidden = {n for n, _ in hidden_of((n, None if k == "None" else k) for n, k in pairs)}
    kept = {n for n, _ in pairs} - hidden
    both_keep = {"Testwood Court", "Madeup Apartments", *(" ".join(n.split()).rsplit(" = ", 1)[0]
                                                          for n in NOT_TO_GO.split(";")[-6:])}
    assert kept == LOST | both_keep
    assert len(hidden) == 85


def known_kinds() -> set[str]:
    """Every kind that a loader writes or reads, and every kind of our own lists."""
    from tonightly_ingest import categories as c
    from tonightly_ingest import fsq, osm, wikidata

    kinds = {*c.OVERTURE_NODES, *c.OVERTURE_ROOTS, *c.KIND_NODES, *c.OUTSIDE_NODES, *c.KINDS, c.OUTSIDE, *c.KEPT_OUT}
    kinds |= {sub for tags in (*osm.TAGS.values(), *c.ACTIVITY_ONLY_TYPES.values()) for _, sub in tags.values()}
    kinds |= {tag for tags in (*osm.TAGS.values(), *c.OSM_KINDS.values()) for tag in tags}
    kinds |= {sub for _, sub in (*fsq.LABELS.values(), *fsq.TOP_LEVELS.values(), *wikidata.CLASSES.values())}
    kinds |= {*fsq.LABELS, *c.FOURSQUARE_KINDS, *going_out.STAY_KINDS, *going_out.HISTORIC_KINDS}
    return {kind_key(k) for k in kinds | going_out.NOT_SHOWN_KINDS}


def test_every_kind_we_know_has_its_mark():
    assert known_kinds() - set(KINDS) == set()
    assert all(kind_key(k) == k for k in KINDS)
    assert set(KINDS.values()) == {GO, VAGUE, NOT}


def test_the_mark_decides_whether_a_name_can_hide():
    for kind, says in KINDS.items():
        verdict = decide("Testville School", kind, [SourceKind("overture", kind, True)])
        if says == GO:
            assert (verdict.hide, verdict.kept) == (False, "clear_kind"), kind
        else:
            assert verdict.hide, kind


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
    "theatre_venue",
    "Art Museum",
    "speakeasy",
]


@pytest.mark.parametrize("kind", CLEAR)
@pytest.mark.parametrize(("name", "rule"), [("Baobab Court", HOME), ("Testville College", SCHOOL)])
def test_a_source_that_says_a_place_to_go_is_not_overruled_by_a_name(kind, name, rule):
    verdict = decide(name, kind, [SourceKind("overture", kind, True)])
    assert (verdict.hide, verdict.rule, verdict.kept) == (False, rule, "clear_kind")
    # Also when the place stands under another kind and its source says it.
    assert decide(name, "event_venue", [SourceKind("overture", kind, True)]).kept == "clear_kind"


VAGUE_OR_NOT = ["event_venue", "barber", "hostel", "library", "industrial_park", "embark_point", None]


@pytest.mark.parametrize("kind", VAGUE_OR_NOT)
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
