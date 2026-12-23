"""Which Plansy places and events have their own Wikipedia article. Pure functions, no network.

A link needs real evidence, both of:
- the article is geotagged within LINK_MAX_M of the place (EVENT_LINK_MAX_M of an event's venue), and
- its title names the place (match.py's name rules, at NAME_STRONG or better) or, for an event, is
  exactly the event's or its series' name.

Never linked: an article about a person, an area, a road, a natural feature or a whole chain, a
disambiguation page, or an article two items could claim. Anything doubtful is skipped and counted
by reason, so the coverage line says how many were checked, linked and skipped.

Removed, held (open takedown) and opted-out items never reach these functions as candidates:
`eligible()` drops them first, and the caller asks Wikipedia only around eligible items.
"""

from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field

from ._optout_link import url_key
from .match import NAME_NEAR, NAME_STRONG, name_similarity, normalise

LINK_MAX_M = 250  # article pin to place pin; a venue's article is pinned on the venue
EVENT_LINK_MAX_M = 2000  # a festival's article is often pinned on the grounds, not the stage
TILE_STEP_M = 4200  # grid of geosearch circles; a point is at most ~2970 m from its cell's centre
TILE_RADIUS_M = 5000  # one circle: the cell's corner (2970 m) plus EVENT_LINK_MAX_M, so nothing near is missed
TILE_LIMIT = 500  # geosearch's most results per request; a full tile is counted as a warning

# Places Plansy sends people out to. Business, wellness, getaways and "other" are not linked.
GOING_OUT = frozenset({"food", "drinks", "nightlife", "events", "culture", "family", "hospitality"})

# Coordinate types (GeoData) that are never a venue: areas, roads' cousins and nature.
NOT_A_VENUE_TYPES = frozenset({
    "country", "satellite", "adm1st", "adm2nd", "adm3rd", "city", "airport", "mountain", "isle",
    "waterbody", "forest", "river", "glacier", "pass", "railwaystation",
})

ROAD_WORDS = frozenset({
    "road", "street", "avenue", "highway", "drive", "lane", "way", "bypass", "expressway", "boulevard",
    "barabara", "mtaa", "interchange", "roundabout", "flyover",
})
AREA_WORDS = frozenset({
    "estate", "ward", "constituency", "county", "subcounty", "sub county", "district", "suburb",
    "neighbourhood", "neighborhood", "division", "location", "village", "town", "city",
})
# Words inside a title's brackets that say the article is about a person.
PERSON_QUALIFIERS = frozenset({
    "musician", "singer", "rapper", "dj", "actor", "actress", "politician", "businessman", "businesswoman",
    "chef", "comedian", "footballer", "athlete", "artist", "author", "writer", "producer", "entrepreneur",
    "presenter", "journalist", "model", "socialite", "born", "died", "person", "band member", "mc",
})
CHAIN_QUALIFIERS = frozenset({"chain", "company", "brand", "franchise", "group", "restaurant chain", "corporation"})

QUALIFIER = re.compile(r"^(?P<base>.*?)\s*\((?P<q>[^()]*)\)\s*$")


@dataclass(frozen=True)
class Item:
    kind: str  # "place" or "event"
    id: str
    name: str
    lat: float
    lng: float
    category: str = ""
    series_name: str | None = None  # events: the series title, when the event belongs to one
    blocked: bool = False  # removed, under an open takedown, or opted out (Wikipedia or buzz)


@dataclass(frozen=True)
class Article:
    lang: str
    title: str
    lat: float
    lng: float
    page_id: int
    coord_type: str | None = None  # GeoData "type": landmark, event, city, ... or None


@dataclass(frozen=True)
class Link:
    kind: str
    item_id: str
    lang: str
    title: str
    page_id: int
    how: str  # "geo+name" or "geo+exact_name"
    distance_m: float
    name_score: float

    @property
    def article_key(self) -> str:
        return article_key(self.lang, self.title)


@dataclass
class LinkResult:
    links: list[Link] = field(default_factory=list)
    skipped: Counter = field(default_factory=Counter)  # reason -> count of doubtful (item, article) pairs
    checked: int = 0  # eligible items considered
    excluded: int = 0  # items never considered (removed, held, opted out, not going-out, outside the box)

    def coverage(self) -> dict:
        linked_items = len({(lk.kind, lk.item_id) for lk in self.links})
        return {
            "items_checked": self.checked,
            "items_linked": linked_items,
            "links": len(self.links),
            "pairs_skipped": sum(self.skipped.values()),
            "skipped_by_reason": dict(sorted(self.skipped.items())),
            "items_excluded": self.excluded,
        }


def article_key(lang: str, title: str) -> str:
    return f"{lang}:{title.strip().replace('_', ' ')}"


def article_url(lang: str, title: str) -> str:
    from urllib.parse import quote

    return f"https://{lang}.wikipedia.org/wiki/{quote(title.strip().replace(' ', '_'), safe='()_,-.')}"


def parse_article_url(url: str) -> tuple[str, str]:
    """https://en.wikipedia.org/wiki/Some_Title -> ("en", "Some Title")."""
    from urllib.parse import unquote, urlsplit

    parts = urlsplit(url.strip())
    m = re.fullmatch(r"(?:(?P<lang>[a-z]{2,3})\.)(?:m\.)?wikipedia\.org", parts.hostname or "")
    if not m or not parts.path.startswith("/wiki/") or len(parts.path) <= len("/wiki/"):
        raise ValueError(f"not a Wikipedia article URL: {url}")
    return m.group("lang"), unquote(parts.path[len("/wiki/"):]).replace("_", " ")


def url_optout_ids(links: Iterable[tuple[str, str, str]], patterns: Iterable[str]) -> list[str]:
    """Ids of the (id, lang, title) links whose article URL is in `public.source_optouts` (scope url).
    The stored pattern is lower-cased and trimmed, and may be the plain or the percent-encoded form,
    the desktop or the mobile host, and any other form the shared rule knows (discovery/optout_link.py):
    both sides are decoded and lower-cased before they are compared."""
    out: set[tuple[str, str]] = set()
    for pat in patterns:
        try:
            lang, title = parse_article_url(f"https://{url_key(pat)}")
        except ValueError:
            continue
        out.add((lang, title.strip().lower()))
    return [i for i, lang, title in links if (lang, title.strip().replace("_", " ").lower()) in out]


def distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def split_title(title: str) -> tuple[str, str | None]:
    """"Carnivore (restaurant)" -> ("Carnivore", "restaurant")."""
    m = QUALIFIER.match(title.strip())
    if not m:
        return title.strip(), None
    return m.group("base").strip(), m.group("q").strip().lower()


def article_kind(a: Article) -> str | None:
    """Why this article can never be a venue's or event's own article, or None if it may be."""
    base, q = split_title(a.title)
    words = normalise(base).split()
    if q == "disambiguation":
        return "disambiguation"
    if q and (q in PERSON_QUALIFIERS or any(w in PERSON_QUALIFIERS for w in q.split())):
        return "person"
    if q and (q in CHAIN_QUALIFIERS or any(w in CHAIN_QUALIFIERS for w in q.split())):
        return "chain"
    if a.coord_type in NOT_A_VENUE_TYPES:
        return "area_or_feature"
    if words and (words[-1] in ROAD_WORDS or (q and q in ROAD_WORDS)):
        return "road"
    if words and (words[-1] in AREA_WORDS or (q and any(w in AREA_WORDS for w in q.split()))):
        return "area"
    if "," in base:  # "Westlands, Nairobi": a place-name form used for areas, not venues
        return "area"
    if base.lower().startswith(("list of ", "history of ", "culture of ", "tourism in ")):
        return "list_or_topic"
    return None


def eligible(items: Iterable[Item], bbox) -> tuple[list[Item], int]:
    """Items that may be looked up: in the box, not blocked, places in a going-out category."""
    keep: list[Item] = []
    dropped = 0
    for it in items:
        if it.blocked or not bbox.contains(it.lng, it.lat):
            dropped += 1
        elif it.kind == "place" and it.category not in GOING_OUT:
            dropped += 1
        elif it.kind not in ("place", "event"):
            dropped += 1
        else:
            keep.append(it)
    return keep, dropped


def chains(items: Iterable[Item]) -> frozenset[str]:
    """Normalised place names held by two or more places: a chain. Its article is about the chain."""
    counts = Counter(normalise(it.name) for it in items if it.kind == "place")
    return frozenset(n for n, c in counts.items() if c > 1 and n)


def _judge(it: Item, a: Article, chain_names: frozenset[str]) -> tuple[str, float, float]:
    """('link' | a skip reason | 'none', distance, name score) for one item and one article."""
    d = distance_m(it.lat, it.lng, a.lat, a.lng)
    limit = EVENT_LINK_MAX_M if it.kind == "event" else LINK_MAX_M
    base, _ = split_title(a.title)
    if it.kind == "event":
        names = [n for n in (it.name, it.series_name) if n]
        exact = any(normalise(base) == normalise(n) for n in names)
        score = max((name_similarity(base, n) for n in names), default=0.0)
        if d > limit:
            return ("far" if exact else "none"), d, score
        if exact:
            why = article_kind(a)
            return (why or "link"), d, score
        return ("doubtful_name" if score >= NAME_NEAR else "none"), d, score
    score = name_similarity(it.name, base)
    if score < NAME_NEAR:
        return "none", d, score
    if d > limit:
        return "far", d, score
    why = article_kind(a)
    if why:
        return why, d, score
    if normalise(it.name) in chain_names:
        return "chain", d, score
    if score < NAME_STRONG:
        return "doubtful_name", d, score
    return "link", d, score


def link(items: Iterable[Item], articles: Iterable[Article], bbox) -> LinkResult:
    """Match eligible items to articles. Each item keeps at most one article per language, and each
    article at most one item; any tie or clash is skipped, never guessed."""
    all_items = list(items)
    ok, dropped = eligible(all_items, bbox)
    result = LinkResult(checked=len(ok), excluded=dropped)
    chain_names = chains(it for it in all_items if not it.blocked)
    arts = list(articles)
    proposals: list[Link] = []
    for it in ok:
        by_lang: dict[str, list[Link]] = defaultdict(list)
        for a in arts:
            verdict, d, score = _judge(it, a, chain_names)
            if verdict == "none":
                continue
            if verdict != "link":
                result.skipped[verdict] += 1
                continue
            how = "geo+exact_name" if it.kind == "event" else "geo+name"
            by_lang[a.lang].append(Link(it.kind, it.id, a.lang, a.title, a.page_id, how, round(d, 1), round(score, 3)))
        for cands in by_lang.values():
            if len({c.page_id for c in cands}) > 1:
                result.skipped["two_articles"] += 1
                continue
            proposals.append(cands[0])
    # One article, one item. Two items claiming one article: neither gets it.
    by_article: dict[str, list[Link]] = defaultdict(list)
    for p in proposals:
        by_article[p.article_key].append(p)
    for pairs in by_article.values():
        if len({(p.kind, p.item_id) for p in pairs}) > 1:
            result.skipped["article_shared"] += len(pairs)
            continue
        result.links.append(pairs[0])
    result.links.sort(key=lambda lk: (lk.kind, lk.item_id, lk.lang))
    return result


Circle = tuple[float, float, float]  # (lat, lng, radius in metres)

SPLIT_MAX_DEPTH = 4  # a full circle is split into four smaller ones at most this many times (radius / 1.41 each)
SPLIT_MAX_REQUESTS = 120  # extra geosearch requests one `link` run may spend on splitting, all languages together


def split_circle(c: Circle) -> list[Circle]:
    """Four circles that together cover circle c: the four quarters' centres, radius c / sqrt(2) (+1% and
    rounded up, so the flat-earth arithmetic never leaves a gap)."""
    lat, lng, r = c
    dlat = (r / 2) / 111_320
    dlng = (r / 2) / (111_320 * max(math.cos(math.radians(lat)), 0.05))
    radius = math.ceil(r / math.sqrt(2) * 1.01)
    return [(round(lat + sy * dlat, 6), round(lng + sx * dlng, 6), float(radius))
            for sy in (-1, 1) for sx in (-1, 1)]


def inside_circles(lat: float, lng: float, margin_m: float, circles: Iterable[Circle]) -> bool:
    """Is the point within `margin_m` of the inside of any of the circles?"""
    return any(distance_m(lat, lng, c_lat, c_lng) <= r + margin_m for c_lat, c_lng, r in circles)


@dataclass(frozen=True)
class Reconciled:
    add: list[Link]  # new links (an inactive link found again is made active again)
    keep: list[Link]
    drop: list[tuple[str, str, int]]  # (kind, item_id, page_id) of links to mark inactive; views are kept
    rename: list[Link] = field(default_factory=list)  # same page id, new title: the stored row takes the new title


def reconcile(existing: Iterable[Link], fresh: Iterable[Link], searched_langs: Iterable[str], *,
              ineligible: Iterable[tuple[str, str]] = (),
              full_circles: dict[str, list[Circle]] | None = None,
              coords: dict[tuple[str, str], tuple[float, float]] | None = None) -> Reconciled:
    """Compare stored links with this run's. Three rules, in this order:

    1. An item that is no longer eligible (`ineligible`: ended, closed, removed), whatever the search
       found, loses its link: dropped (made inactive, views kept).
    2. An answer that lists the stored article under a new title (same page id) renames the link, cut off
       or not. The row and its views stay.
    3. A stored link the answers do not list is dropped only where the search was complete. It is kept
       when its language was not searched to the end (`searched_langs`), when its item lies near a
       circle that was still full at the split limit (`full_circles[lang]`, with the item's place from
       `coords`; near = within the link distance limit of the circle), or when the item has no place in
       `coords` (outside the area searched): the search never looked there."""
    langs = set(searched_langs)
    gone = set(ineligible)
    full = full_circles or {}
    where = coords
    fresh_by = {(lk.kind, lk.item_id, lk.lang, lk.page_id): lk for lk in fresh}
    add, keep, drop, rename = [], [], [], []
    seen = set()
    for old in existing:
        k = (old.kind, old.item_id, old.lang, old.page_id)
        new = fresh_by.get(k)
        if (old.kind, old.item_id) in gone:
            drop.append((old.kind, old.item_id, old.page_id))
            seen.add(k)  # a fresh link for a gone item cannot exist (eligible() leaves it out); never re-add
        elif new is not None and new.title == old.title:
            keep.append(old)
            seen.add(k)
        elif new is not None:
            rename.append(new)
            seen.add(k)
        elif old.lang in langs and not _near_full_circle(old, full.get(old.lang, ()), where):
            drop.append((old.kind, old.item_id, old.page_id))
        else:
            keep.append(old)
            seen.add(k)
    for k, lk in fresh_by.items():
        if k not in seen:
            add.append(lk)
    return Reconciled(add=add, keep=keep, drop=drop, rename=rename)


def _near_full_circle(old: Link, circles: Iterable[Circle],
                      where: dict[tuple[str, str], tuple[float, float]] | None) -> bool:
    """True when this link's article might have been cut off of the answers: no place for the item
    (outside the area searched; only judged when the caller gives `coords`), or the item is within
    reach of a circle that was still full."""
    if where is None:
        return False
    pos = where.get((old.kind, old.item_id))
    if pos is None:
        return True
    margin = EVENT_LINK_MAX_M if old.kind == "event" else LINK_MAX_M
    return inside_circles(pos[0], pos[1], margin, circles)


def tiles(points: Iterable[tuple[float, float]], bbox) -> list[tuple[float, float]]:
    """Centres of the geosearch circles needed to cover every point (lat, lng) in the box, on a fixed
    grid so reruns ask the same questions. Only circles with at least one point are returned."""
    lat0 = (bbox.min_lat + bbox.max_lat) / 2
    dlat = TILE_STEP_M / 111_320
    dlng = TILE_STEP_M / (111_320 * max(math.cos(math.radians(lat0)), 0.05))
    cells = set()
    for lat, lng in points:
        if not bbox.contains(lng, lat):
            continue
        cells.add((math.floor((lat - bbox.min_lat) / dlat), math.floor((lng - bbox.min_lng) / dlng)))
    return sorted(
        (round(bbox.min_lat + (r + 0.5) * dlat, 6), round(bbox.min_lng + (c + 0.5) * dlng, 6)) for r, c in cells
    )


def parse_geosearch(lang: str, data: dict | None) -> list[Article]:
    """Articles from one geosearch answer (formatversion=2). Anything malformed is left out."""
    out: list[Article] = []
    for g in ((data or {}).get("query") or {}).get("geosearch") or []:
        try:
            if int(g.get("ns", 0)) != 0:
                continue
            out.append(Article(lang, str(g["title"]), float(g["lat"]), float(g["lon"]), int(g["pageid"]),
                               (g.get("type") or None)))
        except (KeyError, TypeError, ValueError):
            continue
    return out
