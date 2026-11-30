"""Google Maps categories ("Kenyan restaurant", "Night club") to our 11 top-level categories.

The vendor's main category decides first; its other categories only if the main one has no rule.
Anything else is `other` ("Everyday"). The vendor's main category is kept as `subcategory`, so a
remap loses nothing (the same rule as the Overture import in services/ingest).
"""

from __future__ import annotations

import re

# Order matters: the first rule whose words appear wins ("hotel bar" is drinks, "bar" before
# "hotel"; "sports bar" is drinks, not events).
RULES: list[tuple[str, tuple[str, ...]]] = [
    (
        "nightlife",
        (
            "night club",
            "nightclub",
            "dance club",
            "disco",
            "karaoke",
            "jazz club",
            "live music",
            "comedy club",
            "dance hall",
        ),
    ),
    (
        "drinks",
        ("bar", "pub", "brewery", "brewpub", "wine", "cocktail", "beer", "lounge", "tavern", "taproom", "distillery"),
    ),
    (
        "food",
        (
            "restaurant",
            "cafe",
            "café",
            "coffee",
            "bakery",
            "food court",
            "grill",
            "pizza",
            "fast food",
            "steak",
            "bistro",
            "diner",
            "eatery",
            "nyama choma",
            "takeaway",
            "ice cream",
            "dessert",
            "tea house",
            "brunch",
            "barbecue",
            "buffet",
            "sushi",
            "burger",
            "chicken",
        ),
    ),
    (
        "hospitality",
        (
            "hotel",
            "resort",
            "lodge",
            "guest house",
            "hostel",
            "inn",
            "motel",
            "serviced apartment",
            "bed & breakfast",
            "bed and breakfast",
        ),
    ),
    (
        "events",
        (
            "stadium",
            "arena",
            "concert hall",
            "event venue",
            "amphitheater",
            "amphitheatre",
            "auditorium",
            "sports complex",
        ),
    ),
    (
        "culture",
        (
            "museum",
            "art gallery",
            "gallery",
            "theater",
            "theatre",
            "cultural",
            "cinema",
            "movie",
            "library",
            "monument",
            "historical",
        ),
    ),
    ("wellness", ("spa", "gym", "fitness", "yoga", "massage", "wellness", "pilates", "sauna")),
    (
        "family",
        (
            "park",
            "zoo",
            "amusement",
            "playground",
            "market",
            "bowling",
            "water park",
            "go-kart",
            "trampoline",
            "arcade",
            "aquarium",
            "nature reserve",
            "farm",
        ),
    ),
    ("business", ("conference", "convention", "coworking", "exhibition", "banquet", "business center")),
]

_WORD_CACHE: dict[str, re.Pattern[str]] = {}


def _has(label: str, word: str) -> bool:
    pat = _WORD_CACHE.get(word)
    if pat is None:
        pat = re.compile(r"(?<![a-z])" + re.escape(word) + r"(?![a-z])")
        _WORD_CACHE[word] = pat
    return bool(pat.search(label))


def classify(main: str | None, others: list[str] | None = None) -> tuple[str, str | None]:
    """Returns (category, subcategory) for a vendor's main and other categories."""
    labels = [c.strip().lower() for c in [main or "", *(others or [])] if isinstance(c, str) and c.strip()]
    sub = labels[0] if labels else None
    for label in labels:
        for category, words in RULES:
            if any(_has(label, w) for w in words):
                return category, sub
    return "other", sub
