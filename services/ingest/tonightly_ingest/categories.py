"""Map source categories onto Tonightly's 10 top-level categories.

Keep CATEGORIES in step with packages/core/src/categories.ts and public.is_category() in the
database. "business" is the catch-all for everyday places (shops, services, offices, clinics,
places of worship): they are in the app so every place exists, but they are not going-out picks.
"""

from __future__ import annotations

from collections.abc import Sequence

CATEGORIES = (
    "food",
    "drinks",
    "nightlife",
    "events",
    "hospitality",
    "business",
    "family",
    "culture",
    "wellness",
    "getaways",
)

FALLBACK = "business"

# Overture taxonomy node -> our category. The most specific node in a place's hierarchy that is
# listed here wins, so "hotel_bar" (food_and_drink > alcoholic_beverage_venue > bar > hotel_bar)
# lands in drinks, and a single exception like "airport_lounge" can override its parent.
OVERTURE_NODES: dict[str, str] = {
    # food
    "restaurant": "food",
    "casual_eatery": "food",
    "fast_food_restaurant": "food",
    "cafe": "food",
    "coffee_shop": "food",
    "tea_room": "food",
    "bakery": "food",
    "dessert_shop": "food",
    "ice_cream_shop": "food",
    "food_truck_stand": "food",
    # drinks
    "alcoholic_beverage_venue": "drinks",
    "bar": "drinks",
    "pub": "drinks",
    "gastropub": "drinks",
    "beer_garden": "drinks",
    "brewery": "drinks",
    "distillery": "drinks",
    "winery": "drinks",
    "non_alcoholic_beverage_venue": "drinks",
    "smoothie_juice_bar": "drinks",
    "bubble_tea_shop": "drinks",
    # nightlife
    "lounge": "nightlife",
    "hookah_bar": "nightlife",
    "dance_club": "nightlife",
    "music_venue": "nightlife",
    "jazz_and_blues_venue": "nightlife",
    "karaoke_venue": "nightlife",
    "comedy_club": "nightlife",
    "casino": "nightlife",
    "adult_entertainment_venue": "nightlife",
    # events (venues that host events)
    "event_venue": "events",
    "stadium_arena": "events",
    "auditorium": "events",
    "fairgrounds": "events",
    "circus_venue": "events",
    "convention_center": "events",
    "race_track": "events",
    # culture
    "museum": "culture",
    "art_gallery": "culture",
    "theatre_venue": "culture",
    "performing_arts_venue": "culture",
    "movie_theater": "culture",
    "drive_in_theater": "culture",
    "cultural_center": "culture",
    "historic_site": "culture",
    "monument": "culture",
    "sculpture_statue": "culture",
    "castle": "culture",
    "palace": "culture",
    "library": "culture",
    # family
    "amusement_park": "family",
    "amusement_attraction": "family",
    "water_park": "family",
    "zoo": "family",
    "aquarium": "family",
    "animal_attraction": "family",
    "wildlife_sanctuary": "family",
    "planetarium": "family",
    "arcade": "family",
    "gaming_venue": "family",
    "escape_room": "family",
    "bowling_alley": "family",
    "miniature_golf_course": "family",
    "go_kart_club": "family",
    "laser_tag": "family",
    "paintball": "family",
    "skating_rink": "family",
    "ice_skating_rink": "family",
    "roller_skating_rink": "family",
    "skate_park": "family",
    "playground": "family",
    "park": "family",
    "dog_park": "family",
    "garden": "family",
    "botanical_garden": "family",
    # wellness
    "wellness_service": "wellness",
    "personal_or_beauty_service": "wellness",
    "spa": "wellness",
    "day_spa": "wellness",
    "health_spa": "wellness",
    "massage_therapy": "wellness",
    "meditation_center": "wellness",
    "gym": "wellness",
    "fitness_studio": "wellness",
    "sport_or_fitness_facility": "wellness",
    "swimming_pool": "wellness",
    "sport_or_recreation_club": "wellness",
    "sport_field": "wellness",
    "sport_court": "wellness",
    "golf_course": "wellness",
    # hospitality (places to stay in town)
    "lodging": "hospitality",
    "hotel": "hospitality",
    "guest_house": "hospitality",
    "hostel": "hospitality",
    "bed_and_breakfast": "hospitality",
    "inn": "hospitality",
    "service_apartment": "hospitality",
    "private_lodging": "hospitality",
    # getaways (out of town, nature, trips)
    "resort": "getaways",
    "lodge": "getaways",
    "cabin": "getaways",
    "cottage": "getaways",
    "holiday_rental_home": "getaways",
    "campground": "getaways",
    "rv_park": "getaways",
    "national_park": "getaways",
    "nature_reserve": "getaways",
    "beach": "getaways",
    "lake": "getaways",
    "waterfall": "getaways",
    "mountain": "getaways",
    "forest": "getaways",
    "cave": "getaways",
    "hiking_trail": "getaways",
    "recreational_trail_or_path": "getaways",
    "tour_operator": "getaways",
    "sightseeing_tour_agency": "getaways",
    "boat_tour": "getaways",
    "bus_tour": "getaways",
    # exceptions to a parent rule
    "airport_lounge": "business",
    "internet_cafe": "business",
    "betting_center": "business",
    "lottery_vendor": "business",
    "psychic_advising": "business",
    "sport_league": "business",
    "sport_team": "business",
    "choir": "business",
}

# When nothing more specific matches, the top of the hierarchy decides.
OVERTURE_ROOTS: dict[str, str] = {
    "food_and_drink": "food",
    "arts_and_entertainment": "events",
    "lodging": "hospitality",
    "sports_and_recreation": "wellness",
    "geographic_entities": "getaways",
}


def classify_overture(
    primary: str | None,
    hierarchy: Sequence[str] | None,
    basic_category: str | None = None,
) -> tuple[str, str | None]:
    """Return (category, subcategory) for one Overture place.

    The subcategory is the most specific Overture category we know (taxonomy.primary), so no
    detail is lost when the top-level mapping changes.
    """
    nodes = list(reversed(list(hierarchy or [])))
    if primary and primary not in nodes:
        nodes.insert(0, primary)
    if basic_category:
        nodes.append(basic_category)
    subcategory = primary or basic_category

    for node in nodes:
        if node in OVERTURE_NODES:
            return OVERTURE_NODES[node], subcategory
    if hierarchy:
        root = hierarchy[0]
        if root in OVERTURE_ROOTS:
            return OVERTURE_ROOTS[root], subcategory
    return FALLBACK, subcategory
