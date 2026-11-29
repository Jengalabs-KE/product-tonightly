import pytest

from tonightly_ingest.categories import (
    CATEGORIES,
    OVERTURE_NODES,
    OVERTURE_ROOTS,
    PLACE_CATEGORIES,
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


def test_every_rule_points_at_one_of_our_categories():
    assert set(OVERTURE_NODES.values()) <= set(PLACE_CATEGORIES)
    assert set(OVERTURE_ROOTS.values()) <= set(CATEGORIES)
    assert len(CATEGORIES) == 10
    assert "other" not in CATEGORIES
