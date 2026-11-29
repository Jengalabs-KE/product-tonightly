"""Map source categories onto Tonightly's 10 top-level categories.

The 10 follow the taxonomy in knowledge/research/2026-11-29-venues-hospitality-business-discovery.md
(section 2). Places that fit none of them (shops, services, offices, clinics, places of worship)
go to OTHER: they are in the app so every place exists, but they are not going-out picks.

Keep CATEGORIES and OTHER in step with packages/core/src/categories.ts and
public.is_category() in the database.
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
OTHER = "other"
PLACE_CATEGORIES = (*CATEGORIES, OTHER)

FALLBACK = OTHER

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
    # events (concerts, shows, sports: venues that host them)
    "event_venue": "events",
    "stadium_arena": "events",
    "auditorium": "events",
    "fairgrounds": "events",
    "circus_venue": "events",
    "race_track": "events",
    # business (expos, conferences, networking, meetups: the venues for them)
    "convention_center": "business",
    "conference_center": "business",
    "exhibition_center": "business",
    "coworking_space": "business",
    "business_center": "business",
    # culture (art, theatre, festivals)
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
    # family (kids, markets, parks)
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
    "forest": "family",
    "hiking_trail": "family",
    "recreational_trail_or_path": "family",
    "farmers_market": "family",
    "market": "family",
    "flea_market": "family",
    # wellness (spas, gyms, yoga, retreats). Salons and barbers are everyday services: other.
    "wellness_service": "wellness",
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
    "golf_course": "wellness",
    # hospitality (hotels, staycations, day passes)
    "lodging": "hospitality",
    "hotel": "hospitality",
    "guest_house": "hospitality",
    "hostel": "hospitality",
    "bed_and_breakfast": "hospitality",
    "inn": "hospitality",
    "service_apartment": "hospitality",
    "private_lodging": "hospitality",
    "holiday_rental_home": "hospitality",
    "cabin": "hospitality",
    "cottage": "hospitality",
    # getaways (out-of-town trips: resorts, lodges, parks and nature). Tour-operator offices are
    # businesses, not trips, so they go to other.
    "resort": "getaways",
    "lodge": "getaways",
    "campground": "getaways",
    "rv_park": "getaways",
    "national_park": "getaways",
    "nature_reserve": "getaways",
    "beach": "getaways",
    "lake": "getaways",
    "waterfall": "getaways",
    "mountain": "getaways",
    "cave": "getaways",
    # exceptions to a parent rule
    "airport_lounge": OTHER,
    "internet_cafe": OTHER,
    "betting_center": OTHER,
    "lottery_vendor": OTHER,
    "psychic_advising": OTHER,
    "sport_league": OTHER,
    "sport_team": OTHER,
    "choir": OTHER,
    "sport_field": OTHER,
    "sport_court": OTHER,
    "soccer_field": OTHER,
}

# When nothing more specific matches, the top of the hierarchy decides.
OVERTURE_ROOTS: dict[str, str] = {
    "food_and_drink": "food",
    "arts_and_entertainment": "events",
    "lodging": "hospitality",
    "sports_and_recreation": "wellness",
}
# Note: the type of a place cannot tell how far it is from town. Getaways by distance and drive
# time (Naivasha, Nanyuki, Diani) come from the getaways workstream, not from this mapping.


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
