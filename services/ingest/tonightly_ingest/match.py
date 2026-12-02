"""Join an OpenStreetMap venue to the Overture record for the same place, or keep it apart.

Three signals: how alike the names are, how far apart the points are, and whether the categories
fit. A shared phone number or website counts as strong extra proof. Each OSM venue ends in one of
three lists:

- matched: clearly the same venue. The loader adds OSM as a second source on that place; both
  sources' values are kept per field.
- new: nothing like it nearby. The loader adds it as a new place.
- unsure: maybe the same venue (close but not close enough, two possible branches of a chain, one
  source says closed and the other does not, or two OSM records want one place). These go to the
  review list (candidates + verification_queue). They are never merged blind.

Pure Python, no database, so it is fast to test.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from difflib import SequenceMatcher

# Thresholds. Distances in metres.
SEARCH_RADIUS_M = 500
NAME_STRONG = 0.92  # same name, allowing small spelling differences
NAME_NEAR = 0.75  # "Java House Westlands" vs "Java House", "K1 Klubhouse" vs "K1 Club House"
MATCH_STRONG_M = 150  # same name within this distance: same venue
MATCH_NEAR_M = 60  # near name, same kind of venue, within this distance: same venue
MATCH_CONTACT_M = 250  # shared phone or website and a related (not identical) name within this: same venue
UNSURE_NEAR_M = 200  # near name within this distance, but not a match: ask a person
CELL_DEG = 0.005  # grid cell (~550 m at the equator); 3x3 cells cover the search radius

# Words that say what a place is, not which place it is. Removed before names are compared,
# unless nothing else is left.
GENERIC = frozenset(
    "the a an and restaurant restaurants resto bar bars pub cafe coffee lounge grill grills kitchen "
    "hotel hotels club nightclub ltd limited co company nairobi kenya ke".split()
)
# Kinds of venue that the two sources often label differently (a "bar" in one is a "restaurant"
# in the other). Categories in different groups never auto-match.
GROUPS = (
    frozenset({"food", "drinks", "nightlife"}),
    frozenset({"hospitality", "getaways"}),
    frozenset({"family", "culture", "events", "business", "wellness"}),
)
# The type words among GENERIC, in one spelling each. "Sky Bar" and "Sky Restaurant" can be two
# places (a hotel's bar and its restaurant); "Sky" and "Sky Bar" are one.
TYPE_WORDS = {
    "restaurant": "restaurant", "restaurants": "restaurant", "resto": "restaurant",
    "bar": "bar", "bars": "bar", "pub": "pub", "cafe": "cafe", "coffee": "cafe",
    "lounge": "lounge", "grill": "grill", "grills": "grill", "kitchen": "kitchen",
    "hotel": "hotel", "hotels": "hotel", "club": "club", "nightclub": "club",
}
NAME_TYPE_CLASH = 0.85  # best score for two names whose type words differ
CLOSED = "closed_permanently"


@dataclass(frozen=True)
class Venue:
    """The fields the matcher reads, from either source."""

    key: str  # Overture: the place id (database) or Overture id (dry run). OSM: "node/123".
    name: str
    lng: float
    lat: float
    category: str
    status: str = "unverified"
    phone: str | None = None
    website: str | None = None


@dataclass
class Pair:
    osm: Venue
    other: Venue | None
    name_score: float = 0.0
    distance_m: float = 0.0
    category_fit: str = "none"  # same | group | clash | none
    contact: bool = False
    type_clash: bool = False  # the names' type words differ: never an automatic match
    reason: str = ""

    def evidence(self) -> dict:
        return {
            "name_score": round(self.name_score, 3),
            "distance_m": round(self.distance_m, 1),
            "category_fit": self.category_fit,
            "shared_contact": self.contact,
            "reason": self.reason,
        }


@dataclass
class MatchResult:
    matched: list[Pair] = field(default_factory=list)
    new: list[Venue] = field(default_factory=list)
    unsure: list[Pair] = field(default_factory=list)

    def counts(self) -> dict[str, int]:
        return {"matched": len(self.matched), "new": len(self.new), "unsure": len(self.unsure)}


def normalise(name: str) -> str:
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    text = text.replace("&", " and ").replace("'", "").replace("’", "")
    return " ".join(re.sub(r"[^a-z0-9]+", " ", text).split())


def _core(norm: str) -> str:
    words = [w for w in norm.split() if w not in GENERIC]
    return " ".join(words) if words else norm


def type_words(name: str) -> frozenset[str]:
    return frozenset(TYPE_WORDS[w] for w in normalise(name).split() if w in TYPE_WORDS)


def type_clash(a: str, b: str) -> bool:
    """Both names say what the place is, and they share no such word ("Sky Bar" / "Sky Restaurant")."""
    ta, tb = type_words(a), type_words(b)
    return bool(ta and tb and not ta & tb)


def name_similarity(a: str, b: str) -> float:
    """Name score capped at NAME_TYPE_CLASH when the type words differ (see _name_similarity)."""
    score = _name_similarity(a, b)
    return min(score, NAME_TYPE_CLASH) if score > NAME_TYPE_CLASH and type_clash(a, b) else score


def _name_similarity(a: str, b: str) -> float:
    """0..1. Compares names with generic words removed, spaces ignored, and allows one name to
    contain the other ("Java House" in "Java House Westlands")."""
    na, nb = normalise(a), normalise(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    ca, cb = _core(na), _core(nb)
    if ca.replace(" ", "") == cb.replace(" ", ""):
        return 0.97
    ratio = max(SequenceMatcher(None, ca, cb).ratio(), SequenceMatcher(None, na, nb).ratio())
    ta, tb = set(ca.split()), set(cb.split())
    short, long_ = (ta, tb) if len(ta) <= len(tb) else (tb, ta)
    if short and short <= long_ and max(len(w) for w in short) >= 3:
        # Every distinctive word of the shorter name is in the longer one.
        ratio = max(ratio, 0.85 if len(short) == len(long_) else 0.8)
    return ratio


def distance_m(a: Venue, b: Venue) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp, dl = p2 - p1, math.radians(b.lng - a.lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def category_fit(a: str, b: str) -> str:
    if a == b:
        return "same"
    if any(a in g and b in g for g in GROUPS):
        return "group"
    if "other" in (a, b):
        # Overture files many bars and eateries under everyday nodes; neither a clash nor proof.
        return "group"
    return "clash"


def _phone_key(p: str | None) -> str | None:
    digits = re.sub(r"\D", "", p or "")
    return digits[-9:] if len(digits) >= 9 else None


def _site_key(w: str | None) -> str | None:
    if not w:
        return None
    w = re.sub(r"^https?://", "", w.strip().lower())
    w = re.sub(r"^www\.", "", w).rstrip("/")
    if not w or any(s in w for s in ("facebook.com", "instagram.com", "linktr.ee", "google.com")):
        return None  # shared hosts say nothing about which venue it is
    return w


def shared_contact(a: Venue, b: Venue) -> bool:
    pa, pb = _phone_key(a.phone), _phone_key(b.phone)
    if pa and pa == pb:
        return True
    sa, sb = _site_key(a.website), _site_key(b.website)
    return bool(sa and sa == sb)


def _pair(osm: Venue, other: Venue, contact: bool) -> Pair:
    return Pair(
        osm=osm,
        other=other,
        name_score=name_similarity(osm.name, other.name),
        distance_m=distance_m(osm, other),
        category_fit=category_fit(osm.category, other.category),
        contact=contact,
        type_clash=type_clash(osm.name, other.name),
    )


def verdict(p: Pair) -> str:
    """'match', 'unsure' or 'none' for one pair, before chain and status checks."""
    n, d, fit = p.name_score, p.distance_m, p.category_fit
    if d > SEARCH_RADIUS_M:
        return "none"
    if fit != "clash" and not (p.type_clash and not p.contact) and (
        (n >= NAME_STRONG and d <= MATCH_STRONG_M)
        or (n >= NAME_NEAR and d <= MATCH_NEAR_M)
        or (p.contact and 0.6 <= n < NAME_STRONG and d <= MATCH_CONTACT_M)
    ):
        return "match"
    if n >= NAME_STRONG or (n >= NAME_NEAR and d <= UNSURE_NEAR_M) or (p.contact and n >= 0.5):
        return "unsure"
    return "none"


def _rank(p: Pair) -> float:
    return p.name_score + (0.3 if p.contact else 0.0) - p.distance_m / 1000


class _Grid:
    def __init__(self, venues: Iterable[Venue]):
        self.cells: dict[tuple[int, int], list[Venue]] = defaultdict(list)
        for v in venues:
            self.cells[self._cell(v.lng, v.lat)].append(v)

    @staticmethod
    def _cell(lng: float, lat: float) -> tuple[int, int]:
        return math.floor(lng / CELL_DEG), math.floor(lat / CELL_DEG)

    def near(self, v: Venue) -> Iterable[Venue]:
        cx, cy = self._cell(v.lng, v.lat)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                yield from self.cells.get((cx + dx, cy + dy), ())


def match(osm_venues: Iterable[Venue], others: Iterable[Venue]) -> MatchResult:
    """Sort every OSM venue into matched, new or unsure against the other source's venues."""
    osm_venues = list(osm_venues)
    grid = _Grid(others)
    osm_grid = _Grid(osm_venues)
    result = MatchResult()
    proposals: list[Pair] = []

    for o in osm_venues:
        near = [c for c in grid.near(o) if distance_m(o, c) <= SEARCH_RADIUS_M]
        # A phone or website proves the same branch only if it names exactly one place on each
        # side. A chain's shared website or call-centre number names many.
        sharing = [c for c in near if shared_contact(o, c)]
        crowded = any(x is not o and shared_contact(o, x) and distance_m(o, x) <= SEARCH_RADIUS_M
                      for x in osm_grid.near(o))
        unique = {id(sharing[0])} if len(sharing) == 1 and not crowded else set()
        scored = [(verdict(p), p) for p in (_pair(o, c, id(c) in unique) for c in grid.near(o))]
        matches = sorted((p for v, p in scored if v == "match"), key=_rank, reverse=True)
        unsure = sorted((p for v, p in scored if v == "unsure"), key=_rank, reverse=True)
        if matches:
            best = matches[0]
            if len(matches) > 1 and best.name_score - matches[1].name_score < 0.05 and not best.contact:
                # Two branches of the same chain, both close: a person picks the right one.
                best.reason = "two_candidates"
                result.unsure.append(best)
            elif (best.osm.status == CLOSED) != (best.other.status == CLOSED):
                best.reason = "status_conflict"
                result.unsure.append(best)
            else:
                proposals.append(best)
        elif unsure:
            unsure[0].reason = "weak_match"
            result.unsure.append(unsure[0])
        else:
            result.new.append(o)

    # One OSM record per place: if two claim the same place, the best keeps it.
    by_target: dict[str, list[Pair]] = defaultdict(list)
    for p in proposals:
        by_target[p.other.key].append(p)
    for pairs in by_target.values():
        pairs.sort(key=_rank, reverse=True)
        result.matched.append(pairs[0])
        for loser in pairs[1:]:
            loser.reason = "place_taken"
            result.unsure.append(loser)
    result.matched.sort(key=lambda p: p.osm.key)
    result.unsure.sort(key=lambda p: p.osm.key)
    return result
