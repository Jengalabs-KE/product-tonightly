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
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from difflib import SequenceMatcher

# Thresholds. Distances in metres.
SEARCH_RADIUS_M = 500
NAME_STRONG = 0.92  # same name, allowing small spelling differences
NAME_NEAR = 0.75  # "Java House Westlands" vs "Java House", "K1 Klubhouse" vs "K1 Club House"
MATCH_STRONG_M = 150  # same name within this distance: same venue
MATCH_NEAR_M = 60  # near name, same kind of venue, within this distance: same venue
NAME_CONTACT = 0.85  # a spelling variant; "KFC" / "KFC Sarit Centre" (0.80) is a branch, not a variant
MATCH_CONTACT_M = 250  # a phone or website no one else holds and a spelling-variant name within this: same venue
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
NAME_NUMBERED = 0.84  # best score for two names whose numbers differ: below NAME_CONTACT
CLOSED = "closed_permanently"
TWIN_MAX_M = 50  # two records of ONE file are one venue only this close; further apart can be two branches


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
    brand: bool = False  # OSM `brand` tag: phone and website belong to the chain, not this branch
    blocked: bool = False  # a place we took down, or one under an open takedown: never a target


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
    removed_twin: Venue | None = None  # a removed or held place that ranked above `other`: named, never a target

    def evidence(self) -> dict:
        out = {
            "name_score": round(self.name_score, 3),
            "distance_m": round(self.distance_m, 1),
            "category_fit": self.category_fit,
            "shared_contact": self.contact,
            "reason": self.reason,
        }
        if self.removed_twin is not None:
            out["also_removed_or_held"] = self.removed_twin.key
        return out


@dataclass
class MatchResult:
    matched: list[Pair] = field(default_factory=list)
    new: list[Venue] = field(default_factory=list)
    unsure: list[Pair] = field(default_factory=list)
    # A certain ("match" grade) twin of a place that is removed or under a takedown: nothing is
    # added or queued. An unsure twin of such a place is in `unsure`, never here.
    skipped: list[Pair] = field(default_factory=list)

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


def _numbers(name: str) -> frozenset[str]:
    return frozenset(w for w in normalise(name).split() if w.isdigit())


def name_similarity(a: str, b: str) -> float:
    """Name score capped below NAME_CONTACT when the type words differ or the numbers differ.

    "Sky Bar" / "Sky Restaurant" can be two places; "Java House" / "Java House 2" are two branches,
    not a spelling variant (see _name_similarity)."""
    score = _name_similarity(a, b)
    if score > NAME_TYPE_CLASH and type_clash(a, b):
        score = NAME_TYPE_CLASH
    if score >= NAME_CONTACT and _numbers(a) != _numbers(b):
        score = min(score, NAME_NUMBERED)
    return score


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


# Social, messaging, booking, review, maps and short-link hosts. Many venues share each one, so a
# page on them says nothing about which venue it is. A host and all its subdomains are refused.
SHARED_HOSTS = (
    "facebook.com", "fb.com", "fb.me", "fb.watch", "instagram.com", "linktr.ee", "linktree.com",
    "google.com", "goo.gl", "g.page", "g.co", "wa.me", "whatsapp.com", "t.me", "telegram.me",
    "x.com", "twitter.com", "t.co", "tiktok.com", "youtube.com", "youtu.be", "linkedin.com",
    "pinterest.com", "snapchat.com", "tripadvisor.com", "tripadvisor.co.ke", "booking.com",
    "opentable.com", "resy.com", "yelp.com", "foursquare.com", "ubereats.com", "glovoapp.com",
    "bolt.eu", "airbnb.com", "eventbrite.com", "ticketmaster.com", "bit.ly", "tinyurl.com",
    "goo.su", "ow.ly", "is.gd", "rb.gy", "cutt.ly", "lnkd.in", "linkin.bio", "beacons.ai",
    "wixsite.com", "business.site", "square.site", "weebly.com", "wordpress.com", "blogspot.com",
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com",
)


def _host(w: str | None) -> str | None:
    """The bare host of a website value, or None for an empty value or an email address."""
    if not w:
        return None
    w = w.strip().lower()
    if w.startswith("mailto:"):
        return None
    has_scheme = re.match(r"^[a-z][a-z0-9+.-]*://", w) is not None
    w = re.sub(r"^[a-z][a-z0-9+.-]*://", "", w)
    first = re.split(r"[/?#]", w, maxsplit=1)[0]
    if "@" in first and not has_scheme:
        return None  # an email address, not a site
    first = first.rpartition("@")[2]  # user@host inside a URL
    first = re.sub(r":\d*$", "", first)
    first = re.sub(r"^www\.", "", first).rstrip(".")
    return first or None


def _is_shared_host(h: str) -> bool:
    return any(h == s or h.endswith("." + s) for s in SHARED_HOSTS)


def _site_key(w: str | None) -> str | None:
    h = _host(w)
    if not h or _is_shared_host(h):
        return None  # shared hosts say nothing about which venue it is
    return h


def _wa_phone_key(w: str | None) -> str | None:
    """wa.me/<number> is a phone number, so it counts the way a phone does."""
    m = re.match(r"^(?:[a-z][a-z0-9+.-]*://)?(?:www\.)?wa\.me/\+?([\d\s-]+)", (w or "").strip().lower())
    return _phone_key(m.group(1)) if m else None


def _phone_keys(v: Venue) -> set[str]:
    return {k for k in (_phone_key(v.phone), _wa_phone_key(v.website)) if k}


def shared_contact(a: Venue, b: Venue) -> bool:
    if _phone_keys(a) & _phone_keys(b):
        return True
    sa, sb = _site_key(a.website), _site_key(b.website)
    return bool(sa and sa == sb)


def _contact_keys(v: Venue) -> set[str]:
    if v.brand:
        return set()
    keys = {f"p:{k}" for k in _phone_keys(v)}
    keys |= {f"w:{k}" for k in [_site_key(v.website)] if k}
    return keys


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
    if fit != "clash" and not p.type_clash and (
        (n >= NAME_STRONG and d <= MATCH_STRONG_M)
        or (n >= NAME_NEAR and d <= MATCH_NEAR_M)
        # Never merged unless the names match: a shared contact stands in for distance, not for
        # the name. A name that only shares a prefix with the other is left to a person (below).
        or (p.contact and NAME_CONTACT <= n < NAME_STRONG and d <= MATCH_CONTACT_M)
    ):
        return "match"
    if n >= NAME_STRONG or (n >= NAME_NEAR and d <= UNSURE_NEAR_M) or (p.contact and n >= 0.5):
        return "unsure"
    return "none"


def _rank(p: Pair) -> float:
    return p.name_score + (0.3 if p.contact else 0.0) - p.distance_m / 1000


def _lng_cell_deg(row: int) -> float:
    """Width of a grid cell in degrees of longitude: it grows with latitude so it stays ~550 m wide."""
    lat = min(89.0, abs((row + 0.5) * CELL_DEG))
    return CELL_DEG / max(math.cos(math.radians(lat)), 0.02)


class _Grid:
    """Cells are CELL_DEG tall; their width in longitude widens toward the poles (see _lng_cell_deg)."""

    def __init__(self, venues: Iterable[Venue]):
        self.cells: dict[tuple[int, int], list[Venue]] = defaultdict(list)
        for v in venues:
            row = math.floor(v.lat / CELL_DEG)
            self.cells[(math.floor(v.lng / _lng_cell_deg(row)), row)].append(v)

    def add(self, v: Venue) -> None:
        row = math.floor(v.lat / CELL_DEG)
        self.cells[(math.floor(v.lng / _lng_cell_deg(row)), row)].append(v)

    def near(self, v: Venue) -> Iterable[Venue]:
        row = math.floor(v.lat / CELL_DEG)
        rows = (row - 1, row, row + 1)
        # Metres to degrees of longitude, at the row nearest a pole (the widest span).
        widest = max(_lng_cell_deg(r) for r in rows) / CELL_DEG
        span = SEARCH_RADIUS_M / 111_000 * widest
        for r in rows:
            width = _lng_cell_deg(r)
            for cx in range(math.floor((v.lng - span) / width), math.floor((v.lng + span) / width) + 1):
                yield from self.cells.get((cx, r), ())


def match(
    osm_venues: Iterable[Venue],
    others: Iterable[Venue],
    *,
    all_osm: Iterable[Venue] | None = None,
    all_others: Iterable[Venue] | None = None,
) -> MatchResult:
    """Sort every OSM venue into matched, new or unsure against the other source's venues.

    `osm_venues` and `others` are the venues still to be matched and the places they may join.
    `all_osm` and `all_others` are everything in the run: every OSM venue in the extract (linked
    and waiting ones too) and every place in the area (joined ones too). They are only counted,
    to tell whether a phone or website is unique. Left out, the two lists being matched are used.
    """
    osm_venues = list(osm_venues)
    others_list = list(others)
    grid = _Grid(others_list)
    result = MatchResult()
    proposals: list[Pair] = []

    # A phone or website proves the same venue only if it is unique across the whole run: held
    # by one place on the other side and one OSM venue in the extract. A chain's website or
    # call-centre number is held by many, wherever they are, and whether or not an earlier run
    # has already joined them.
    other_count: Counter[str] = Counter(
        k for c in (others_list if all_others is None else all_others) for k in _contact_keys(c))
    osm_count: Counter[str] = Counter(
        k for o in (osm_venues if all_osm is None else all_osm) for k in _contact_keys(o))

    def proof(o: Venue, c: Venue) -> bool:
        shared = _contact_keys(o) & _contact_keys(c)
        return any(other_count[k] == 1 and osm_count[k] == 1 for k in shared)

    for o in osm_venues:
        scored = [(verdict(p), p) for p in (_pair(o, c, proof(o, c)) for c in grid.near(o))]
        matches = sorted((p for v, p in scored if v == "match"), key=_rank, reverse=True)
        unsure = sorted((p for v, p in scored if v == "unsure"), key=_rank, reverse=True)
        if matches:
            best = matches[0]
            if best.other.blocked:
                best.reason = "removed_or_held"
                result.skipped.append(best)
            elif len(matches) > 1 and best.name_score - matches[1].name_score < 0.05 and not best.contact:
                # Two branches of the same chain, both close: a person picks the right one.
                best.reason = "two_candidates"
                result.unsure.append(best)
            elif (best.osm.status == CLOSED) != (best.other.status == CLOSED):
                best.reason = "status_conflict"
                result.unsure.append(best)
            else:
                proposals.append(best)
        elif unsure:
            # Maybe the twin of a removed or held place, maybe a different venue nearby (another
            # branch): never skipped, so never pinned to that place. A person decides.
            # A removed twin never hides a live one: the live place is offered, the removed one named.
            live = next((p for p in unsure if not p.other.blocked), None)
            if live is not None and unsure[0].other.blocked:
                live.removed_twin = unsure[0].other
            best = live or unsure[0]
            best.reason = "weak_match_blocked" if best.other.blocked else "weak_match"
            result.unsure.append(best)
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
    result.skipped.sort(key=lambda p: p.osm.key)
    return result


def group_duplicates(venues: Iterable[Venue], anchors: Iterable[Venue] = ()) -> tuple[dict[str, str], list[Pair]]:
    """Find records of one source that are the same venue, so they become one place.

    The same rules as `match` (name, distance, category), applied in a fixed order (by key) to one
    list: each record is compared with the records kept so far. A sure pair more than TWIN_MAX_M apart
    is only unsure here. `anchors` are records already waiting for a person (from an earlier run): they
    are kept from the start and are never joined to each other. Returns
    - joined: record key -> the key of the earlier record it is a twin of (that record is the one kept);
    - unsure: pairs where a record may be a twin of an earlier one but is not sure (or two earlier ones
      fit equally): the record is not kept and not joined; a person decides.
    A shared phone or website never proves a twin here: the two records of one venue always share it,
    and so does every branch of a chain. Only name and distance count."""
    joined: dict[str, str] = {}
    unsure: list[Pair] = []
    grid = _Grid(anchors)

    def grade(p: Pair) -> str:
        v = verdict(p)
        return "unsure" if v == "match" and p.distance_m > TWIN_MAX_M else v

    for v in sorted(venues, key=lambda x: x.key):
        scored = [(grade(p), p) for p in (_pair(v, c, False) for c in grid.near(v) if c.key != v.key)]
        matches = sorted((p for s, p in scored if s == "match"), key=_rank, reverse=True)
        weak = sorted((p for s, p in scored if s == "unsure"), key=_rank, reverse=True)
        if matches:
            best = matches[0]
            if len(matches) > 1 and best.name_score - matches[1].name_score < 0.05:
                best.reason = "two_candidates"
                unsure.append(best)
            else:
                joined[v.key] = best.other.key
        elif weak:
            weak[0].reason = "weak_match"
            unsure.append(weak[0])
        else:
            grid.add(v)
    return joined, unsure
