import pytest

from tonightly_ingest.categories import (
    CATEGORIES,
    FOURSQUARE_KINDS,
    KIND_CATEGORY,
    KIND_NODES,
    KINDS,
    OSM_KINDS,
    OUTSIDE_CATEGORIES,
    OVERTURE_NODES,
    OVERTURE_ROOTS,
    PLACE_CATEGORIES,
    UNCLEAR,
    VERDICTS,
    classify_kind,
    classify_overture,
)


@pytest.mark.parametrize(
    ("primary", "hierarchy", "basic", "expected"),
    [
        ("hotel_bar", ["food_and_drink", "alcoholic_beverage_venue", "bar", "hotel_bar"], "bar", "drinks"),
        ("italian_restaurant", ["food_and_drink", "restaurant", "italian_restaurant"], "restaurant", "food"),
        ("cocktail_bar", ["food_and_drink", "alcoholic_beverage_venue", "bar", "cocktail_bar"], "bar", "drinks"),
        ("lounge", ["food_and_drink", "lounge"], "lounge", "nightlife"),
        ("airport_lounge", ["food_and_drink", "lounge", "airport_lounge"], "lounge", "other"),
        ("dance_club", ["arts_and_entertainment", "dance_club"], "dance_club", "nightlife"),
        ("event_venue", ["arts_and_entertainment", "event_venue"], "event_venue", "events"),
        ("art_museum", ["arts_and_entertainment", "museum", "art_museum"], "museum", "culture"),
        ("hotel", ["lodging", "hotel"], "hotel", "hospitality"),
        ("resort", ["lodging", "resort"], "resort", "getaways"),
        ("yoga_studio", ["sports_and_recreation", "fitness_studio", "yoga_studio"], "fitness_studio", "wellness"),
        ("zoo", ["arts_and_entertainment", "zoo"], "zoo", "family"),
        ("national_park", ["sports_and_recreation", "park", "national_park"], "national_park", "getaways"),
        ("dentist", ["health_care", "dental_clinic", "dentist"], "dental_clinic", "other"),
        ("coworking_space", ["services_and_business", "coworking_space"], "coworking_space", "business"),
        ("hair_salon", ["lifestyle_services", "personal_or_beauty_service", "hair_salon"], None, "other"),
        ("day_spa", ["lifestyle_services", "wellness_service", "spa", "day_spa"], None, "wellness"),
        ("tour_operator", ["travel_and_transportation", "travel_service", "tour_operator"], None, "other"),
        ("farmers_market", ["shopping", "farmers_market"], "farmers_market", "family"),
        ("holiday_rental_home", ["lodging", "holiday_rental_home"], "lodging", "hospitality"),
        (None, None, None, "other"),
    ],
)
def test_classify(primary, hierarchy, basic, expected):
    category, sub = classify_overture(primary, hierarchy, basic)
    assert category == expected
    assert sub == (primary or basic)


@pytest.mark.parametrize(
    ("category", "sub", "nodes", "tags", "fsq", "expected"),
    [
        # Overture nodes
        ("food", "italian_restaurant", ["food_and_drink", "restaurant", "italian_restaurant"], None, (), "restaurant"),
        ("food", "coffee_shop", ["food_and_drink", "cafe", "coffee_shop"], None, (), "cafe"),
        ("drinks", "cocktail_bar", ["food_and_drink", "alcoholic_beverage_venue", "bar", "cocktail_bar"], None, (),
         "bar"),
        ("drinks", "hotel_bar", ["food_and_drink", "bar", "hotel_bar"], None, (), "bar"),
        ("nightlife", "dance_club", ["arts_and_entertainment", "dance_club"], None, (), "club"),
        ("nightlife", "lounge", ["food_and_drink", "lounge"], None, (), "lounge"),
        ("nightlife", "hookah_bar", ["food_and_drink", "bar", "hookah_bar"], None, (), "lounge"),
        ("nightlife", "jazz_and_blues_venue", ["arts_and_entertainment", "music_venue", "jazz_and_blues_venue"],
         None, (), "live_music"),
        ("events", "event_venue", ["arts_and_entertainment", "event_venue"], None, (), "event_venue"),
        ("business", "conference_center", ["services_and_business", "conference_center"], None, (), "event_venue"),
        ("drinks", "rooftop_bar", ["food_and_drink", "bar", "rooftop_bar"], None, (), "rooftop"),
        ("food", "smoothie_juice_bar", ["food_and_drink", "smoothie_juice_bar"], None, (), "cafe"),
        # offices are everyday, even where the old mapping called them business
        ("business", "coworking_space", ["services_and_business", "coworking_space"], None, (), "everyday"),
        ("business", "business_center", ["services_and_business", "business_center"], None, (), "everyday"),
        ("other", "airport_lounge", ["food_and_drink", "lounge", "airport_lounge"], None, (), "everyday"),
        ("other", "dentist", ["health_care", "dental_clinic", "dentist"], None, (), "everyday"),
        ("other", "hair_salon", ["lifestyle_services", "personal_or_beauty_service", "hair_salon"], None, (),
         "everyday"),
        ("other", "mobile_phone_store", ["shopping", "electronics_store", "mobile_phone_store"], None, (), "everyday"),
        # going out, outside T21's list: no kind, never everyday
        ("culture", "art_museum", ["arts_and_entertainment", "museum", "art_museum"], None, (), "outside"),
        ("family", "park", ["sports_and_recreation", "park"], None, (), "outside"),
        ("family", "zoo", ["arts_and_entertainment", "zoo"], None, (), "outside"),
        ("wellness", "day_spa", ["lifestyle_services", "wellness_service", "spa", "day_spa"], None, (), "outside"),
        ("hospitality", "hotel", ["lodging", "hotel"], None, (), "outside"),
        ("getaways", "national_park", ["sports_and_recreation", "park", "national_park"], None, (), "outside"),
        ("family", "farmers_market", ["shopping", "farmers_market"], None, (), "outside"),
        ("culture", "movie_theater", ["arts_and_entertainment", "movie_theater"], None, (), "outside"),
        ("nightlife", "casino", ["arts_and_entertainment", "casino"], None, (), "everyday"),  # kept out of the app
        # OSM (the importer turns tags into these subcategories first)
        ("drinks", "pub", [], {"amenity": "pub"}, (), "bar"),
        ("nightlife", "dance_club", [], {"amenity": "nightclub"}, (), "club"),
        ("food", "food_court", [], {"amenity": "food_court"}, (), "restaurant"),
        ("culture", "museum", [], {"tourism": "museum"}, (), "outside"),
        ("other", None, [], {"amenity": "bank"}, (), "everyday"),
        ("other", None, [], {"office": "company"}, (), "everyday"),
        ("other", None, [], {"shop": "supermarket"}, (), "everyday"),
        ("drinks", "bar", [], {"amenity": "bar", "rooftop": "yes"}, (), "rooftop"),
        # Foursquare labels (made-up samples)
        ("other", None, [], None, ["Ethiopian Restaurant"], "restaurant"),
        ("other", None, [], None, ["Cocktail Bar"], "bar"),
        ("other", None, [], None, ["Night Club"], "club"),
        ("other", None, [], None, ["Rooftop Bar"], "rooftop"),
        ("other", None, [], None, ["Jazz Club"], "live_music"),
        ("other", None, [], None, ["Event Space"], "event_venue"),
        ("other", None, [], None, ["Coworking Space"], "everyday"),
        ("other", None, [], None, ["Office"], "everyday"),
        ("other", None, [], None, ["Juice Bar"], "cafe"),
        ("other", None, [], None, ["Museum"], "outside"),
        # Foursquare full paths (the ps201 loader writes these): the top group decides
        ("other", None, [], None, ["Dining and Drinking > Bar > Cocktail Bar"], "bar"),
        ("other", None, [], None, ["Retail > Clothing Store"], "everyday"),
        ("other", None, [], None, ["Business and Professional Services > Office"], "everyday"),
        ("other", None, [], None, ["Dining and Drinking > Bakery"], "cafe"),
        ("other", None, [], None, ["Dining and Drinking > Donut Shop"], "unclear"),
        ("other", None, [], None, ["Dining and Drinking > Dessert Shop > Frozen Yogurt Shop"], "unclear"),
        ("other", None, [], None, ["Dining and Drinking > Cafe, Coffee, and Tea House > Smoothie Shop"], "unclear"),
        ("other", None, [], None, ["Dining and Drinking > Bakery > Cupcake Shop"], "unclear"),
        ("other", None, [], None, ["Dining and Drinking > Bakery > Bagel Shop"], "unclear"),
        ("other", None, [], None, ["Dining and Drinking > Bakery > Pastry Shop"], "unclear"),
        ("other", None, [], None, ["Nightlife Spot > Hookah Store"], "unclear"),
        ("other", None, [], None, ["Arts and Entertainment > Gift Shop"], "unclear"),
        ("other", None, [], None, ["Arts and Entertainment > Ticket Office"], "unclear"),
        # a bare " shop" or " store" label we do not list is unclear, not everyday
        ("other", None, [], None, ["Clothing Store"], "unclear"),
        ("other", None, [], None, ["Donut Shop"], "unclear"),
        # unclear: nothing we know
        ("other", None, [], None, ["Zorbing Arena"], "unclear"),
        ("other", None, [], None, (), "unclear"),
        ("food", "snack_bar", ["food_and_drink", "snack_bar"], None, (), "unclear"),
        ("nightlife", None, [], None, (), "unclear"),
    ],
)
def test_classify_kind(category, sub, nodes, tags, fsq, expected):
    guess = classify_kind(category, sub, overture_nodes=nodes, osm_tags=tags, foursquare=fsq)
    assert guess.verdict == expected
    if expected == UNCLEAR:
        assert guess.confidence == 0
    else:
        assert 0.7 <= guess.confidence <= 1
        assert guess.why


def test_kind_tables_point_at_our_values():
    assert len(KINDS) == 9
    assert set(KIND_NODES.values()) <= set(KINDS)
    assert set(FOURSQUARE_KINDS.values()) <= set(VERDICTS)
    for table in OSM_KINDS.values():
        assert set(table.values()) <= set(KINDS)
    assert set(KIND_CATEGORY) == set(KINDS) - {"everyday"}
    assert set(KIND_CATEGORY.values()) <= set(CATEGORIES)
    assert not OUTSIDE_CATEGORIES & {"food", "drinks", "nightlife", "events", "business"}


def test_every_osm_venue_tag_gets_a_kind_or_outside():
    for key, values in osm_tags_table().items():
        for value, (category, sub) in values.items():
            guess = classify_kind(category, sub, osm_tags={key: value})
            assert guess.verdict != UNCLEAR, f"{key}={value}"
            assert guess.verdict != "everyday" or category == "business", f"{key}={value}"


def test_every_going_out_overture_node_gets_a_kind_or_outside():
    for node, category in OVERTURE_NODES.items():
        guess = classify_kind(category, node, overture_nodes=[node])
        if category == "other":
            assert guess.verdict == "everyday", node
        else:
            assert guess.verdict != UNCLEAR, node
            # only offices may leave a going-out category for everyday
            assert guess.verdict != "everyday" or node in {"coworking_space", "business_center"}, node


def osm_tags_table():
    from tonightly_ingest.osm import TAGS

    return TAGS


def test_every_rule_points_at_one_of_our_categories():
    assert set(OVERTURE_NODES.values()) <= set(PLACE_CATEGORIES)
    assert set(OVERTURE_ROOTS.values()) <= set(CATEGORIES)
    assert len(CATEGORIES) == 10
    assert "other" not in CATEGORIES
