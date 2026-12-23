"""Is this Google page our place? By the loader's own rules (services/vendor-import, match.py).

A result is taken only when the loader would merge it with our place on its own (score 0.9 or more,
and only one such match). Everything it would give to a person, and every near thing that is not
certain, is "unsure": written to a list for a person and never stored.
"""

from __future__ import annotations

from dataclasses import dataclass

from ._reuse import SHARED_HOSTS, clean, match, privacy
from .parse import Found
from .takedown import distance_m


@dataclass(frozen=True)
class Target:
    """One of our places."""

    place_id: str
    name: str
    lat: float
    lng: float
    category: str
    area: str | None = None
    city: str | None = None
    phone: str | None = None
    website: str | None = None
    url: str | None = None  # the page we matched last time
    views: int = 0
    instagram: str | None = None  # only for opt-outs, like the outside IDs
    external_ids: tuple[str, ...] = ()

    def distance(self, lat: float, lng: float) -> float:
        return distance_m(self.lat, self.lng, lat, lng)


@dataclass(frozen=True)
class Choice:
    action: str  # "open" (read this result's page) | "unsure" | "none"
    found: Found | None = None
    reason: str = ""
    score: float = 0.0


def own_site(website: str | None) -> str | None:
    """The host of a venue's own website. None for a page on a host many venues share (Instagram,
    Facebook, a booking site): two venues there share a host and nothing else."""
    host = (clean.domain(website) or "").rstrip(".")
    if not host or any(host == s or host.endswith("." + s) for s in SHARED_HOSTS):
        return None
    return host


def _reach(name: str, category: str | None, other: Target) -> float:
    large = match.is_large(name, category) or match.is_large(other.name, other.category)
    return match.NEAR_LARGE_M if large else match.NEAR_M


def _likeness(target: Target, f: Found) -> tuple[float, float]:
    d = target.distance(f.lat, f.lng) if f.lat is not None and f.lng is not None else float("inf")
    return match.name_similarity(f.name, target.name), d


def choose(target: Target, results: list[Found]) -> Choice:
    """Which search result, if any, is worth one page. A result list gives only names and pins, so
    this never accepts a match: `decide` does, on the place page."""
    near = []
    for f in results:
        name, d = _likeness(target, f)
        if name >= match.HUMAN_FROM and d <= _reach(f.name, None, target):
            near.append((f, name, d))
    if not near:
        return Choice("none", reason="no result has a like name close by")
    near.sort(key=lambda x: (-x[1], x[2]))
    same = [x for x in near if x[1] >= 0.95]
    if len(same) == 1:
        return Choice("open", same[0][0], "one result with the same name close by", same[0][1])
    if len(same) > 1:
        return Choice("unsure", same[0][0], "two or more results with the same name close by", same[0][1])
    best, name, _ = near[0]
    # A name that is only alike can be taken only with a shared phone or website as proof.
    if (target.phone or own_site(target.website)) and len(near) == 1:
        return Choice("open", best, "one like name close by; the phone or website may settle it", name)
    return Choice("unsure", best, "the name is only alike", name)


def candidate(facts: dict, google_category: str, ours: Target) -> match.Candidate:
    phone = clean.phone_key(privacy.normalise_business_phone(facts.get("phone")))
    site = own_site(facts.get("website"))
    return match.Candidate(
        ours.place_id,
        ours.name,
        ours.category,
        ours.distance(facts["lat"], facts["lng"]),
        same_phone=phone is not None and phone == clean.phone_key(ours.phone),
        same_website=site is not None and site == own_site(ours.website),
    )


def decide(facts: dict, google_category: str, target: Target, neighbours: list[Target]) -> match.Decision:
    """`facts` is a place page (parse.place) with a name and a pin. "same" for the target and only
    then is a match; the neighbours are our other places close by, so a page that fits one of them
    better, or two equally, is not taken."""
    others = [n for n in neighbours if n.place_id != target.place_id]
    found = match.decide(facts["name"], google_category,
                         [candidate(facts, google_category, t) for t in [target, *others]])
    if found.action == "same" and found.place_id == target.place_id:
        return found
    if found.action == "new":
        return match.Decision("new", None, found.score, found.parts, "no_match")
    reason = found.reason if found.place_id == target.place_id else "fits_another_of_our_places"
    return match.Decision("queue", found.place_id, found.score, found.parts, reason)
