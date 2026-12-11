"""Map source categories onto Tonightly's 10 top-level categories.

The 10 follow the taxonomy in knowledge/research/2026-11-29-venues-hospitality-business-discovery.md
(section 2). Places that fit none of them (shops, services, offices, clinics, places of worship)
go to OTHER: they are in the app so every place exists, but they are not going-out picks.

Keep CATEGORIES and OTHER in step with packages/core/src/categories.ts and
public.is_category() in the database.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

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


# Things to do (docs/product/20 part 1) -----------------------------------------------------------

# The ten kinds, as in app_config 'activities.kinds'. No open-map tag we download says clearly
# "classes_and_making" or "views_and_sundowners", so the map below never gives those two.
ACTIVITY_KINDS = (
    "outdoors",
    "wildlife",
    "sights_and_culture",
    "active_and_sport",
    "games_and_fun",
    "classes_and_making",
    "wellness",
    "family_and_kids",
    "shows_and_screens",
    "views_and_sundowners",
)

# Day parts in city time (docs/product/20 part 2): morning 06-12, afternoon 12-17, sundowner 17-19,
# evening 19-23, late 23-05.
_DAY = ("morning", "afternoon")
_DAY_TO_SUNDOWN = ("morning", "afternoon", "sundowner")
_ALL_DAY = ("morning", "afternoon", "sundowner", "evening")
_FROM_NOON = ("afternoon", "sundowner", "evening")
_NIGHT = ("evening", "late")

# OpenStreetMap "key=value" -> (kind, day parts). The day parts are what the type of venue suggests;
# they are used only when neither the map record nor its place has opening hours.
# Every tag here is one the things-to-do download asks for (osm.TAGS plus ACTIVITY_ONLY_TYPES).
# Left out on purpose, as not a thing to do: lodging, resorts and camp sites, libraries, casinos,
# stadiums, halls for hire, conference, exhibition and coworking venues, and places to eat or drink.
# Nightclubs are left out too: docs/product/20 files them under "Bars and clubs", a kind the database
# does not have yet, and no other kind fits them.
ACTIVITY_TAGS: dict[str, tuple[str, tuple[str, ...]]] = {
    "leisure=park": ("outdoors", _DAY_TO_SUNDOWN),
    "leisure=garden": ("outdoors", _DAY),
    "leisure=nature_reserve": ("outdoors", _DAY),
    "tourism=zoo": ("wildlife", _DAY),
    "tourism=aquarium": ("wildlife", _DAY),
    "tourism=museum": ("sights_and_culture", _DAY),
    "tourism=gallery": ("sights_and_culture", _DAY),
    "tourism=attraction": ("sights_and_culture", _DAY),
    "amenity=arts_centre": ("sights_and_culture", _ALL_DAY),
    "amenity=marketplace": ("sights_and_culture", _DAY),
    "leisure=sports_centre": ("active_and_sport", _ALL_DAY),
    "leisure=fitness_centre": ("active_and_sport", _ALL_DAY),
    "leisure=golf_course": ("active_and_sport", _DAY),
    "leisure=ice_rink": ("active_and_sport", _FROM_NOON),
    "leisure=amusement_arcade": ("games_and_fun", _FROM_NOON),
    "leisure=bowling_alley": ("games_and_fun", _FROM_NOON),
    "leisure=escape_game": ("games_and_fun", _FROM_NOON),
    "leisure=miniature_golf": ("games_and_fun", ("afternoon", "sundowner")),
    "leisure=dance": ("games_and_fun", _NIGHT),
    "amenity=karaoke_box": ("games_and_fun", _NIGHT),
    "leisure=spa": ("wellness", _DAY_TO_SUNDOWN),
    "leisure=sauna": ("wellness", _ALL_DAY),
    "leisure=playground": ("family_and_kids", _DAY),
    "leisure=water_park": ("family_and_kids", _DAY),
    "leisure=trampoline_park": ("family_and_kids", _DAY_TO_SUNDOWN),
    "tourism=theme_park": ("family_and_kids", _DAY),
    "amenity=cinema": ("shows_and_screens", _FROM_NOON),
    "amenity=theatre": ("shows_and_screens", ("sundowner", "evening")),
    "amenity=music_venue": ("shows_and_screens", _NIGHT),
    "amenity=dancing_school": ("classes_and_making", _ALL_DAY),
    "amenity=cooking_school": ("classes_and_making", _DAY_TO_SUNDOWN),
    "tourism=viewpoint": ("views_and_sundowners", ("morning", "afternoon", "sundowner")),
}

# Tags the things-to-do download asks for on top of the place download (osm.TAGS), with the place
# category and subcategory the database's day-part rules read. They are not imported as places.
ACTIVITY_ONLY_TYPES: dict[str, dict[str, tuple[str, str]]] = {
    "amenity": {
        "dancing_school": ("culture", "dancing_school"),
        "cooking_school": ("culture", "cooking_school"),
    },
    "tourism": {"viewpoint": ("culture", "viewpoint")},
}

# A "sport" tag says more than "sports centre" or "gym" does. It is read only on those two (the
# download does not ask for sport alone).
ACTIVITY_SPORT_BASES = ("leisure=sports_centre", "leisure=fitness_centre")
ACTIVITY_SPORT_TAGS: dict[str, tuple[str, tuple[str, ...]]] = {
    "sport=yoga": ("wellness", _DAY_TO_SUNDOWN),
    "sport=10pin": ("games_and_fun", _FROM_NOON),
    "sport=billiards": ("games_and_fun", _FROM_NOON),
    "sport=paintball": ("games_and_fun", _DAY),
    "sport=laser_tag": ("games_and_fun", _FROM_NOON),
    "sport=swimming": ("active_and_sport", _DAY_TO_SUNDOWN),
    "sport=climbing": ("active_and_sport", _ALL_DAY),
    "sport=karting": ("active_and_sport", _DAY_TO_SUNDOWN),
    "sport=equestrian": ("active_and_sport", _DAY),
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


# Plansy kinds (plan/17 T21, Nilay 8 Dec 2026) --------------------------------------------------
#
# One going-out list on top of the 10 categories: every place gets one kind. The 10 categories stay
# what screens and filters read; the kind only decides two things:
#   * a place judged "everyday" (shops, offices, clinics) gets category "other", which the app hides;
#   * a going-out kind on a place that sits in "other" moves it to the matching category.
# T21's list names no museum, park, spa, hotel or getaway. Those are going-out places today, so
# they get no kind and keep their category: the verdict OUTSIDE ("going out, outside the list").
# They are never called everyday only because the list has no word for them.
#
# Keep KINDS in step with public.place_kinds (supabase/migrations/20261209140300_ps203_place_kinds.sql)
# and PLACE_KINDS in apps/admin/src/contract/admin.ts.

KINDS = ("restaurant", "bar", "club", "lounge", "cafe", "rooftop", "live_music", "event_venue", "everyday")
GOING_OUT_KINDS = tuple(k for k in KINDS if k != "everyday")
OUTSIDE = "outside"
UNCLEAR = "unclear"
VERDICTS = (*KINDS, OUTSIDE)

# The category a going-out kind gives a place that sits in "other" (a place already in one of the
# 10 keeps its category).
KIND_CATEGORY: dict[str, str] = {
    "restaurant": "food",
    "cafe": "food",
    "bar": "drinks",
    "rooftop": "drinks",
    "club": "nightlife",
    "lounge": "nightlife",
    "live_music": "nightlife",
    "event_venue": "events",
}

# Categories whose places are going-out but outside T21's list.
OUTSIDE_CATEGORIES = frozenset({"culture", "family", "wellness", "hospitality", "getaways"})

# Source node -> kind. Overture taxonomy nodes; OSM tags are first turned into the same names by
# osm.TAGS (subcategory), so this one table covers both.
KIND_NODES: dict[str, str] = {
    # restaurant
    "restaurant": "restaurant",
    "casual_eatery": "restaurant",
    "fast_food_restaurant": "restaurant",
    "food_truck_stand": "restaurant",
    "food_court": "restaurant",
    "buffet_restaurant": "restaurant",
    "steakhouse": "restaurant",
    "pizzeria": "restaurant",
    "nyama_choma": "restaurant",
    # cafe
    "cafe": "cafe",
    "coffee_shop": "cafe",
    "tea_room": "cafe",
    "bakery": "cafe",
    "dessert_shop": "cafe",
    "ice_cream_shop": "cafe",
    "smoothie_juice_bar": "cafe",
    "bubble_tea_shop": "cafe",
    "non_alcoholic_beverage_venue": "cafe",
    # bar
    "alcoholic_beverage_venue": "bar",
    "bar": "bar",
    "pub": "bar",
    "gastropub": "bar",
    "beer_garden": "bar",
    "brewery": "bar",
    "distillery": "bar",
    "winery": "bar",
    "karaoke_venue": "bar",
    # club
    "dance_club": "club",
    "night_club": "club",
    "nightclub": "club",
    "adult_entertainment_venue": "club",
    # lounge
    "lounge": "lounge",
    "hookah_bar": "lounge",
    "cigar_lounge": "lounge",
    # rooftop
    "rooftop_bar": "rooftop",
    "rooftop_restaurant": "rooftop",
    # live music
    "music_venue": "live_music",
    "jazz_and_blues_venue": "live_music",
    "live_music_venue": "live_music",
    "concert_hall": "live_music",
    # event venue (shows, sports, expos and conferences)
    "event_venue": "event_venue",
    "stadium_arena": "event_venue",
    "auditorium": "event_venue",
    "fairgrounds": "event_venue",
    "circus_venue": "event_venue",
    "race_track": "event_venue",
    "comedy_club": "event_venue",
    "theatre_venue": "event_venue",
    "performing_arts_venue": "event_venue",
    "convention_center": "event_venue",
    "conference_center": "event_venue",
    "exhibition_center": "event_venue",
    "banquet_hall": "event_venue",
    # everyday: offices and services, and the exceptions that are not nights out
    "coworking_space": "everyday",
    "business_center": "everyday",
    "office": "everyday",
    "corporate_office": "everyday",
    "airport_lounge": "everyday",
    "internet_cafe": "everyday",
    "betting_center": "everyday",
    "lottery_vendor": "everyday",
    "psychic_advising": "everyday",
    "sport_league": "everyday",
    "sport_team": "everyday",
    "choir": "everyday",
    "sport_field": "everyday",
    "sport_court": "everyday",
    "soccer_field": "everyday",
    "hair_salon": "everyday",
    "barber": "everyday",
    "dentist": "everyday",
    "dental_clinic": "everyday",
    "pharmacy": "everyday",
    "bank": "everyday",
    "atm": "everyday",
    "gas_station": "everyday",
    "supermarket": "everyday",
    "grocery_store": "everyday",
    "convenience_store": "everyday",
    "school": "everyday",
    "hospital": "everyday",
    "medical_clinic": "everyday",
    "place_of_worship": "everyday",
    "church_cathedral": "everyday",
    "mosque": "everyday",
    "car_dealer": "everyday",
    "auto_repair": "everyday",
    "real_estate_agent": "everyday",
    "lawyer": "everyday",
    "accountant": "everyday",
    "tour_operator": "everyday",
    "travel_agency": "everyday",
}
# Going-out nodes outside T21's list whose category alone would not say so.
OUTSIDE_NODES = frozenset({"casino", "movie_theater", "drive_in_theater"})

# Overture roots whose places are everyday unless a node above says otherwise. Both the current
# root names and the older ones, so an older release still sorts.
EVERYDAY_ROOTS = frozenset({
    "health_care", "health_and_medical", "lifestyle_services", "services_and_business",
    "professional_services", "shopping", "retail", "education", "public_service_and_government",
    "community_and_government", "religious_organization", "automotive", "financial_service",
    "real_estate", "home_service", "business_to_business", "private_establishments_and_corporates",
    "mass_media", "pets", "travel_and_transportation", "travel",
})

# OSM tag values the place-data importer does not bring in as venues, but a place can carry
# (from a merge, a venue claim or a later importer).
OSM_KINDS: dict[str, dict[str, str]] = {
    "amenity": {
        "restaurant": "restaurant", "fast_food": "restaurant", "food_court": "restaurant",
        "cafe": "cafe", "ice_cream": "cafe",
        "bar": "bar", "pub": "bar", "biergarten": "bar", "karaoke_box": "bar",
        "nightclub": "club", "stripclub": "club",
        "hookah_lounge": "lounge",
        "music_venue": "live_music",
        "events_venue": "event_venue", "conference_centre": "event_venue", "exhibition_centre": "event_venue",
        "theatre": "event_venue",
        "coworking_space": "everyday", "bank": "everyday", "atm": "everyday", "pharmacy": "everyday",
        "clinic": "everyday", "hospital": "everyday", "doctors": "everyday", "dentist": "everyday",
        "school": "everyday", "university": "everyday", "college": "everyday", "kindergarten": "everyday",
        "place_of_worship": "everyday", "fuel": "everyday", "car_wash": "everyday", "parking": "everyday",
        "post_office": "everyday", "police": "everyday", "townhall": "everyday", "bureau_de_change": "everyday",
        "internet_cafe": "everyday", "money_transfer": "everyday",
    },
    "leisure": {"dance": "club", "stadium": "event_venue"},
}
# Any of these OSM keys on a place that has no going-out tag means a shop, office or service.
OSM_EVERYDAY_KEYS = ("shop", "office", "craft", "healthcare")

# Foursquare category names (lower case). Made-up samples of the open places category labels;
# a name not listed and not caught by a suffix rule is unclear.
FOURSQUARE_KINDS: dict[str, str] = {
    "restaurant": "restaurant",
    "fast food restaurant": "restaurant",
    "steakhouse": "restaurant",
    "pizzeria": "restaurant",
    "food court": "restaurant",
    "café": "cafe",
    "cafe": "cafe",
    "coffee shop": "cafe",
    "tea room": "cafe",
    "bakery": "cafe",
    "dessert shop": "cafe",
    "juice bar": "cafe",
    "bar": "bar",
    "pub": "bar",
    "beer garden": "bar",
    "brewery": "bar",
    "sports bar": "bar",
    "karaoke bar": "bar",
    "night club": "club",
    "nightclub": "club",
    "dance club": "club",
    "lounge": "lounge",
    "hookah bar": "lounge",
    "rooftop bar": "rooftop",
    "music venue": "live_music",
    "jazz club": "live_music",
    "jazz and blues venue": "live_music",
    "concert hall": "live_music",
    "event space": "event_venue",
    "convention center": "event_venue",
    "stadium": "event_venue",
    "comedy club": "event_venue",
    "theater": "event_venue",
    "office": "everyday",
    "coworking space": "everyday",
    "bank": "everyday",
    "atm": "everyday",
    "pharmacy": "everyday",
    "grocery store": "everyday",
    "supermarket": "everyday",
    "gas station": "everyday",
    "dentist": "everyday",
    "hair salon": "everyday",
    "school": "everyday",
    "church": "everyday",
    "museum": OUTSIDE,
    "art gallery": OUTSIDE,
    "park": OUTSIDE,
    "spa": OUTSIDE,
    "gym": OUTSIDE,
    "hotel": OUTSIDE,
    "movie theater": OUTSIDE,
}
# Juice and snack bars serve no drinks in the "bar" sense.
_NOT_BARS = ("juice bar", "snack bar", "salad bar", "oxygen bar", "nail bar", "brow bar")


@dataclass(frozen=True)
class KindGuess:
    """The mapping's answer for one place.

    verdict: one of KINDS, OUTSIDE (going out, no kind in the list) or UNCLEAR (ask the model).
    confidence: 0..1; UNCLEAR is always 0.
    why: short, for the review queue and the run report (source words only, no personal data).
    """

    verdict: str
    confidence: float
    why: str

    @property
    def unclear(self) -> bool:
        return self.verdict == UNCLEAR


def _node_kind(node: str) -> tuple[str, float] | None:
    if node in KIND_NODES:
        return KIND_NODES[node], 0.95
    if node in OUTSIDE_NODES:
        return OUTSIDE, 0.9
    if node.startswith("rooftop"):
        return "rooftop", 0.85
    if node.endswith("_restaurant"):
        return "restaurant", 0.9
    if node.endswith("_cafe") or node.endswith("_coffee_shop"):
        return "cafe", 0.85
    if node.endswith("_bar") and node.replace("_", " ") not in _NOT_BARS:
        return "bar", 0.85
    if node.endswith("_club") and ("night" in node or "dance" in node):
        return "club", 0.85
    if node.endswith("_lounge"):
        return "lounge", 0.8
    if node.endswith("_office"):
        return "everyday", 0.85
    return None


# Top-level Foursquare groups where a place is going out: never "everyday".
_FSQ_GOING_OUT_TOPS = ("dining and drinking", "nightlife spot", "arts and entertainment")
# Top-level groups where a " shop" or " store" label means an everyday place.
_FSQ_SHOP_TOPS = ("retail", "business and professional services")


def _foursquare_kind(label: str) -> tuple[str, float] | None:
    """Map one Foursquare label. Pass the whole path ("Retail > Clothing Store") when you have it:
    the top group decides whether a " shop" or " store" name is an everyday place."""
    parts = [" ".join(p.lower().split()) for p in label.split(">")]
    parts = [p for p in parts if p]
    if not parts:
        return None
    name = parts[-1]
    top = parts[0] if len(parts) > 1 else ""
    hit = _foursquare_name_kind(name, top)
    if hit and hit[0] == "everyday" and top in _FSQ_GOING_OUT_TOPS:
        return None
    return hit


def _foursquare_name_kind(name: str, top: str) -> tuple[str, float] | None:
    if name in FOURSQUARE_KINDS:
        return FOURSQUARE_KINDS[name], 0.9
    if "rooftop" in name:
        return "rooftop", 0.85
    if name.endswith(" restaurant") or name.endswith(" joint"):
        return "restaurant", 0.85
    if name.endswith(" café") or name.endswith(" cafe") or name.endswith(" coffee shop"):
        return "cafe", 0.85
    if name.endswith(" bar") and name not in _NOT_BARS:
        return "bar", 0.85
    if name.endswith(" office") and top not in _FSQ_GOING_OUT_TOPS:
        return "everyday", 0.8
    if (name.endswith(" store") or name.endswith(" shop")) and top in _FSQ_SHOP_TOPS:
        return "everyday", 0.8
    return None


def classify_kind(
    category: str | None,
    subcategory: str | None = None,
    *,
    overture_nodes: Sequence[str] = (),
    osm_tags: dict[str, str] | None = None,
    foursquare: Sequence[str] = (),
) -> KindGuess:
    """Map a place's source categories to a Plansy kind, OUTSIDE, or UNCLEAR. Pure: no I/O.

    category, subcategory: the place's columns (subcategory is the source's own node).
    overture_nodes: Overture taxonomy hierarchy, root first (as Overture gives it).
    osm_tags: the OSM tags that name what a place is (amenity, leisure, tourism, shop, office, ...).
    foursquare: Foursquare category labels.
    The most specific evidence wins: the place's own node, then its Overture nodes, OSM tags and
    Foursquare labels, then its category (museums, parks, spas, hotels: OUTSIDE), then the
    Overture root (shops, clinics, offices: everyday).
    """
    tags = osm_tags or {}
    labels = [lbl for lbl in foursquare if lbl]
    nodes: list[str] = []
    if subcategory:
        nodes.append(subcategory)
    nodes += [n for n in reversed(list(overture_nodes)) if n and n not in nodes]

    # A rooftop is a kind of its own, whatever else the place is.
    if any("rooftop" in n for n in nodes) or any("rooftop" in lbl.lower() for lbl in labels) \
            or tags.get("rooftop") == "yes":
        return KindGuess("rooftop", 0.85, "source says rooftop")

    for node in nodes:
        hit = _node_kind(node)
        if hit:
            return KindGuess(hit[0], hit[1], f"source category {node}")

    for key, table in OSM_KINDS.items():
        value = tags.get(key)
        if value in table:
            return KindGuess(table[value], 0.9, f"map tag {key}={value}")

    for label in labels:
        hit = _foursquare_kind(label)
        if hit:
            return KindGuess(hit[0], hit[1], f"source category {label}")

    if category in OUTSIDE_CATEGORIES:
        return KindGuess(OUTSIDE, 0.9, f"{category} is going out, outside the list")

    for key in OSM_EVERYDAY_KEYS:
        if tags.get(key) and tags.get(key) != "no":
            return KindGuess("everyday", 0.85, f"map tag {key}={tags[key]}")

    root = overture_nodes[0] if overture_nodes else None
    if root in EVERYDAY_ROOTS:
        return KindGuess("everyday", 0.85, f"source group {root}")

    return KindGuess(UNCLEAR, 0.0, "no source category we know")
