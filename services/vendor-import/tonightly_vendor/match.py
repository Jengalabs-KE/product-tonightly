"""Matching a vendor place to the places we already have (docs/product/08, "De-duplication").

1. Candidate pairs: within 100 m (300 m for large venues such as malls, hotels and stadiums), or
   the same phone, website or vendor place ID.
2. Score: name similarity (after removing words like "restaurant", "bar", "Nairobi"), distance,
   phone match, website match, category match.
3. Above 0.9: merge automatically. 0.6 to 0.9: a person decides (the verification queue).
   Below 0.6: a separate place.

Chains (same name and phone, different branches) are the trap: a phone or website match only
counts when the two are within 1 km, so branches across town never merge.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from difflib import SequenceMatcher

AUTO_MERGE = 0.9
HUMAN_FROM = 0.6
NEAR_M = 100.0
NEAR_LARGE_M = 300.0
SAME_CONTACT_MAX_M = 1000.0

# Words that say what a place is, or where, not which one it is.
STOP_WORDS = frozenset(
    """
the a an and & of at in on by la le el
restaurant restaurants resto cafe café coffee bar bars pub lounge grill grills club nightclub
hotel hotels kitchen eatery bistro diner house place spot joint
nairobi kenya westlands kilimani karen cbd lavington kileleshwa gigiri parklands
ltd limited co company
""".split()
)

# Words that only say where a place is: dropped when comparing names as written.
PLACE_WORDS = frozenset("nairobi kenya westlands kilimani karen cbd lavington kileleshwa gigiri parklands".split())

LARGE_WORDS = ("mall", "hotel", "stadium", "arena", "resort", "centre", "center", "park", "campus", "hospital")


def norm_name(name: str) -> list[str]:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    s = s.replace("'", "")
    words = re.findall(r"[a-z0-9]+", s)
    kept = [w for w in words if w not in STOP_WORDS]
    return kept or words


def same_as_written(a: str, b: str) -> bool:
    """The same name, ignoring case, punctuation, "the", place words and a trailing kind word that
    only one side has ("Mama Oliech" and "Mama Oliech Restaurant")."""

    def words(s: str) -> list[str]:
        s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("'", "")
        return [w for w in re.findall(r"[a-z0-9]+", s) if w not in PLACE_WORDS and w != "the"]

    wa, wb = words(a), words(b)
    if wa == wb:
        return True
    short, long_ = sorted((wa, wb), key=len)
    return len(long_) == len(short) + 1 and long_[: len(short)] == short and long_[-1] in STOP_WORDS


def name_similarity(a: str, b: str) -> float:
    """0 to 1. The better of word overlap and spelling closeness of the cleaned names."""
    ta, tb = norm_name(a), norm_name(b)
    if not ta or not tb:
        return 0.0
    # Word overlap counts repeats ("Cedar Point" and "Cedar Point Point" are not the same name).
    ca, cb = Counter(ta), Counter(tb)
    overlap = sum((ca & cb).values()) / sum((ca | cb).values())
    # One name wholly inside the other ("Mtaa" and "Mtaa Social") is close, not equal.
    contained = 0.85 if (not ca - cb or not cb - ca) else 0.0
    spelling = SequenceMatcher(None, " ".join(ta), " ".join(tb)).ratio()
    return round(max(overlap, contained, spelling), 4)


def is_large(name: str, category: str | None) -> bool:
    n = name.lower()
    return category == "hospitality" or any(w in n for w in LARGE_WORDS)


@dataclass(frozen=True)
class Candidate:
    place_id: str
    name: str
    category: str | None
    distance_m: float
    same_phone: bool = False
    same_website: bool = False
    same_vendor_id: bool = False
    listing_status: str = "live"


@dataclass(frozen=True)
class Scored:
    candidate: Candidate
    score: float
    parts: dict


def score(vendor_name: str, vendor_category: str, c: Candidate) -> Scored:
    if c.same_vendor_id:
        return Scored(c, 1.0, {"vendor_id": 1.0})
    limit = NEAR_LARGE_M if (is_large(vendor_name, vendor_category) or is_large(c.name, c.category)) else NEAR_M
    name = name_similarity(vendor_name, c.name)
    if c.distance_m <= limit / 2:
        near = 1.0
    elif c.distance_m <= limit:
        near = 1.0 - (c.distance_m - limit / 2) / limit  # 1.0 down to 0.5 at the limit
    else:
        near = 0.0
    contact_ok = c.distance_m <= SAME_CONTACT_MAX_M
    phone = 0.25 if (c.same_phone and contact_ok) else 0.0
    web = 0.2 if (c.same_website and contact_ok) else 0.0
    cat = 0.1 if (c.category and c.category == vendor_category) else 0.0
    total = 0.6 * name + 0.3 * near + cat + phone + web
    # Far apart and found only through a shared phone or website: a person looks (chains, moves).
    if near == 0.0:
        total = min(total, AUTO_MERGE - 0.01)
    # Names that share nothing are different places, even next door with one phone (hotel outlets).
    if name < 0.35:
        total = min(total, AUTO_MERGE - 0.01)
    # Names only partly alike (outlets of one hotel or mall share words and a phone): a person
    # decides, unless a shared contact and the same kind of place both say it is one venue.
    if name < 0.8 and not ((phone or web) and cat):
        total = min(total, AUTO_MERGE - 0.01)
    # Without a shared phone or website, merging on our own needs the same name (after removing
    # words like "restaurant") and the same kind of place: "Cedar Point Hotel" and "Cedar Point
    # Hotel Lounge" are two venues in one building.
    if not (phone or web) and (name < 0.95 or not cat):
        total = min(total, AUTO_MERGE - 0.01)
    # Names that differ as written, more than 50 m apart, nothing shared: a person decides
    # ("Marula Eatery" and "Marula Spot" are equal only once the generic words are gone).
    if not (phone or web) and c.distance_m > NEAR_M / 2 and not same_as_written(vendor_name, c.name):
        total = min(total, AUTO_MERGE - 0.01)
    # Far apart: a shared phone or website alone is a chain's other branch, not the same place.
    if c.distance_m > SAME_CONTACT_MAX_M:
        total = min(total, HUMAN_FROM - 0.01)
    parts = {
        "name": name,
        "near": round(near, 3),
        "category": cat,
        "phone": phone,
        "website": web,
        "distance_m": round(c.distance_m, 1),
    }
    return Scored(c, round(min(total, 1.0), 4), parts)


@dataclass(frozen=True)
class Decision:
    action: str  # "same" (merge into place_id), "queue" (a person), "new"
    place_id: str | None
    score: float
    parts: dict
    reason: str = ""


def decide(vendor_name: str, vendor_category: str, candidates: list[Candidate]) -> Decision:
    if not candidates:
        return Decision("new", None, 0.0, {})
    ranked = sorted((score(vendor_name, vendor_category, c) for c in candidates), key=lambda s: -s.score)
    best = ranked[0]
    if best.candidate.same_vendor_id:
        return Decision("same", best.candidate.place_id, 1.0, best.parts, "vendor_id")
    if best.score >= AUTO_MERGE:
        # Two strong matches: we cannot tell which, so a person decides.
        if len(ranked) > 1 and ranked[1].score >= AUTO_MERGE:
            return Decision("queue", best.candidate.place_id, best.score, best.parts, "two_strong_matches")
        return Decision("same", best.candidate.place_id, best.score, best.parts, "auto_merge")
    if best.score >= HUMAN_FROM:
        return Decision("queue", best.candidate.place_id, best.score, best.parts, "mid_confidence")
    return Decision("new", None, best.score, best.parts, "no_match")
