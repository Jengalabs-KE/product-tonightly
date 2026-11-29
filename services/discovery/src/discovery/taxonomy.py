"""The 10-category taxonomy (docs/product/16, section "What the hub covers").

Three ways in: schema.org types, Google Maps category names (vendor data), and
keywords in a title. Keyword matching is a first pass; the extraction model
replaces it later.
"""

from __future__ import annotations

import re

CATEGORIES = [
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
]

# schema.org types to category. Checked most specific first.
SCHEMA_TYPES: dict[str, str] = {
    "Restaurant": "food",
    "FoodEstablishment": "food",
    "CafeOrCoffeeShop": "food",
    "Bakery": "food",
    "FastFoodRestaurant": "food",
    "IceCreamShop": "food",
    "BarOrPub": "drinks",
    "Winery": "drinks",
    "Brewery": "drinks",
    "Distillery": "drinks",
    "NightClub": "nightlife",
    "ComedyClub": "nightlife",
    "Hotel": "hospitality",
    "LodgingBusiness": "hospitality",
    "Resort": "getaways",
    "Campground": "getaways",
    "DaySpa": "wellness",
    "HealthClub": "wellness",
    "SportsActivityLocation": "wellness",
    "ExerciseGym": "wellness",
    "ArtGallery": "culture",
    "MovieTheater": "culture",
    "Museum": "culture",
    "PerformingArtsTheater": "culture",
    "AmusementPark": "family",
    "Playground": "family",
    "Park": "family",
    "Zoo": "family",
    "ChildCare": "family",
    "ConventionCenter": "business",
    "EventVenue": "events",
    # Event subtypes
    "MusicEvent": "events",
    "ComedyEvent": "nightlife",
    "DanceEvent": "nightlife",
    "SocialEvent": "events",
    "Festival": "events",
    "SportsEvent": "events",
    "FoodEvent": "food",
    "BusinessEvent": "business",
    "EducationEvent": "business",
    "TheaterEvent": "culture",
    "ScreeningEvent": "culture",
    "ExhibitionEvent": "culture",
    "VisualArtsEvent": "culture",
    "LiteraryEvent": "culture",
    "ChildrensEvent": "family",
}

EVENT_TYPES = {
    "Event",
    "MusicEvent",
    "ComedyEvent",
    "DanceEvent",
    "SocialEvent",
    "Festival",
    "SportsEvent",
    "FoodEvent",
    "BusinessEvent",
    "EducationEvent",
    "TheaterEvent",
    "ScreeningEvent",
    "ExhibitionEvent",
    "VisualArtsEvent",
    "LiteraryEvent",
    "ChildrensEvent",
    "SaleEvent",
}

PLACE_TYPES = {
    "LocalBusiness",
    "EntertainmentBusiness",
    "TouristAttraction",
    "Place",
} | {t for t, c in SCHEMA_TYPES.items() if not t.endswith("Event") and t != "Festival"}

# Google Maps category words (vendor data) to category. First match wins, so
# more specific words come first.
GOOGLE_CATEGORY_WORDS: list[tuple[str, str]] = [
    ("night club", "nightlife"),
    ("nightclub", "nightlife"),
    ("karaoke", "nightlife"),
    ("comedy club", "nightlife"),
    ("live music", "nightlife"),
    ("cocktail", "drinks"),
    ("wine bar", "drinks"),
    ("brewery", "drinks"),
    ("brewpub", "drinks"),
    ("pub", "drinks"),
    ("lounge", "drinks"),
    ("bar", "drinks"),
    ("day spa", "wellness"),
    ("spa", "wellness"),
    ("gym", "wellness"),
    ("yoga", "wellness"),
    ("fitness", "wellness"),
    ("hotel", "hospitality"),
    ("guest house", "hospitality"),
    ("resort", "getaways"),
    ("lodge", "getaways"),
    ("campground", "getaways"),
    ("art gallery", "culture"),
    ("museum", "culture"),
    ("theater", "culture"),
    ("theatre", "culture"),
    ("cinema", "culture"),
    ("movie", "culture"),
    ("conference", "business"),
    ("convention", "business"),
    ("coworking", "business"),
    ("exhibition", "business"),
    ("event venue", "events"),
    ("stadium", "events"),
    ("amusement", "family"),
    ("playground", "family"),
    ("park", "family"),
    ("zoo", "family"),
    ("restaurant", "food"),
    ("cafe", "food"),
    ("café", "food"),
    ("coffee", "food"),
    ("bakery", "food"),
    ("food", "food"),
    ("grill", "food"),
    ("pizza", "food"),
    ("steak", "food"),
    ("bistro", "food"),
]

# Keywords in an event title. Each category has words and a weight; the
# highest score wins and "events" is the fallback.
KEYWORDS: dict[str, list[str]] = {
    "business": [
        "summit", "conference", "expo", "trade fair", "networking", "founders", "founder",
        "startup", "start-up", "pitch", "investor", "fintech", "meetup", "meet-up",
        "hackathon", "workshop", "masterclass", "webinar", "forum", "breakfast meeting",
        "tech", "ai ", "blockchain", "web3", "crypto", "industry", "b2b", "career",
        "panel", "policy", "leadership",
    ],
    "nightlife": [
        "dj", "party", "club night", "rave", "karaoke", "comedy", "stand-up", "standup",
        "afterparty", "after party", "amapiano", "gengetone", "open mic", "night out", "jazz",
        "reggae", "afrobeats", "afrobeat", "rhumba", "salsa", "live band", "dancehall", "hip hop",
    ],
    "drinks": [
        "wine", "cocktail", "happy hour", "beer", "whisky", "whiskey", "gin", "tasting",
        "mixology", "brewery",
    ],
    "food": [
        "brunch", "dinner", "lunch", "supper club", "food", "chef", "tasting menu",
        "nyama choma", "barbecue", "bbq", "restaurant week", "pop-up kitchen", "street food",
    ],
    "hospitality": ["day pass", "pool day", "staycation", "hotel brunch", "poolside"],
    "wellness": ["yoga", "run club", "spa", "wellness", "meditation", "fitness", "pilates", "hike"],
    "family": ["kids", "children", "family", "toddler", "school holiday"],
    "culture": [
        "film", "cinema", "screening", "art", "gallery", "exhibition", "theatre", "theater",
        "poetry", "book", "museum", "premiere", "photography", "dance performance",
    ],
    "getaways": ["naivasha", "nanyuki", "diani", "maasai mara", "watamu", "getaway", "road trip"],
    "events": ["concert", "live", "festival", "gig", "show", "match", "tour", "launch"],
}


def from_schema_types(types: list[str]) -> str | None:
    for t in types:
        if t in SCHEMA_TYPES:
            return SCHEMA_TYPES[t]
    return None


def from_google_categories(names: list[str]) -> str | None:
    for name in names:
        low = (name or "").lower()
        for word, cat in GOOGLE_CATEGORY_WORDS:
            if re.search(rf"\b{re.escape(word)}\b", low):
                return cat
    return None


def from_text(text: str, default: str = "events") -> tuple[str, list[str]]:
    """Category and matched keywords for a title (plus any short extra text)."""
    low = f" {(text or '').lower()} "
    best, best_score, best_hits = default, 0, []
    for cat, words in KEYWORDS.items():
        hits = [w for w in words if re.search(rf"(?<![a-z]){re.escape(w.strip())}(?![a-z])", low)]
        if len(hits) > best_score:
            best, best_score, best_hits = cat, len(hits), hits
    return best, best_hits


def is_valid(category: str | None) -> bool:
    return category in CATEGORIES
