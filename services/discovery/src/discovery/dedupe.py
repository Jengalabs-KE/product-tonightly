"""Same event or place seen at several sources becomes one record.

Events (docs/product/16, De-duplication; v2 from pex12, see event_verdict):
  1. a sure key (the same listing at one source, or the same ticket link) whose sources agree, or
  2. same venue, start within 3 hours and title similarity of 0.85 or more.
  Sources that disagree, and partial matches, go to a person. match_live_event checks a new
  sighting against the listings people already see.
Places (docs/product/08, De-duplication):
  candidates within 100 m (300 m for hotels, malls and expo centres) or sharing a
  phone, website, Instagram or Google place ID; score 0.9 or more merges, 0.6 to
  0.9 goes to a person, below 0.6 stays separate. Chains (same name far apart)
  never merge.
Every merge keeps all source links and its members, so it can be undone.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from difflib import SequenceMatcher
from typing import Iterable

from .models import PRECEDENCE, Event, Item, ItemKind, Place, SourceLink
from .optout import norm_name, norm_url

PLACE_STOPWORDS = {
    "restaurant", "bar", "nairobi", "kenya", "the", "and", "cafe", "lounge", "grill", "pub",
    "ltd", "limited", "hotel", "club", "&",
}
TITLE_STOPWORDS = {"the", "a", "an", "at", "and", "&", "with", "in", "of", "nairobi"}
LARGE_VENUE_CATEGORIES = {"hospitality", "business", "getaways"}
EVENT_WINDOW = timedelta(hours=3)


def _tokens(s: str | None, stop: set[str]) -> list[str]:
    return [t for t in norm_name(s).split() if t not in stop]


def similarity(a: str | None, b: str | None, stop: set[str] = TITLE_STOPWORDS) -> float:
    ta, tb = _tokens(a, stop), _tokens(b, stop)
    if not ta or not tb:
        return 0.0
    sa, sb = " ".join(ta), " ".join(tb)
    ratio = SequenceMatcher(None, sa, sb).ratio()
    sorted_ratio = SequenceMatcher(None, " ".join(sorted(ta)), " ".join(sorted(tb))).ratio()
    best = max(ratio, sorted_ratio)
    small, big = (set(ta), set(tb)) if len(ta) <= len(tb) else (set(tb), set(ta))
    if small and small <= big:
        best = max(best, 0.85)
    return best


def distance_m(lat1, lng1, lat2, lng2) -> float | None:
    if None in (lat1, lng1, lat2, lng2):
        return None
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


# ---------------------------------------------------------------- venue registry


@dataclass
class KnownVenue:
    id: str
    name: str
    lat: float | None
    lng: float | None
    verified: bool = False


CELL = 0.01  # degrees, about 1.1 km: a venue more than 1,000 m away never matches


@dataclass
class VenueRegistry:
    """Known venues, indexed by map cell and by name word, so a city of 60,000 places matches fast."""

    venues: list[KnownVenue] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._grid: dict[tuple[int, int], list[KnownVenue]] = {}
        self._words: dict[str, list[KnownVenue]] = {}
        self._nowhere: list[KnownVenue] = []
        for v in self.venues:
            if v.lat is None or v.lng is None:
                self._nowhere.append(v)
            else:
                self._grid.setdefault(_cell(v.lat, v.lng), []).append(v)
            for w in _keys(v.name):
                self._words.setdefault(w, []).append(v)

    def _candidates(self, name: str | None, lat: float | None, lng: float | None) -> list[KnownVenue]:
        if lat is not None and lng is not None:
            cx, cy = _cell(lat, lng)
            near = [v for dx in (-1, 0, 1) for dy in (-1, 0, 1) for v in self._grid.get((cx + dx, cy + dy), [])]
            return near + self._nowhere
        # No map point: only a name match can count (similarity 0.8 or more), so the names share a word.
        seen: dict[int, KnownVenue] = {}
        for w in _keys(name):
            for v in self._words.get(w, []):
                seen[id(v)] = v
        return list(seen.values())

    def match(self, name: str | None, lat: float | None, lng: float | None) -> KnownVenue | None:
        best, best_score = None, 0.0
        for v in self._candidates(name, lat, lng):
            d = distance_m(lat, lng, v.lat, v.lng)
            if d is not None and d > 150:
                continue  # nothing beyond 150 m can match (rules below); skip the costly name comparison
            sim = similarity(name, v.name, PLACE_STOPWORDS) if name else 0.0
            ok = (sim >= 0.8 and (d is None or d <= 150)) or (d is not None and d <= 50 and sim >= 0.6)
            score = sim + (0.2 if d is not None and d <= 150 else 0)
            if ok and score > best_score:
                best, best_score = v, score
        return best


def _cell(lat: float, lng: float) -> tuple[int, int]:
    return (math.floor(lat / CELL), math.floor(lng / CELL))


def _keys(name: str | None) -> set[str]:
    """Index words: each name word (stopwords out) and its first four letters (catches small typos)."""
    out: set[str] = set()
    for t in _tokens(name, PLACE_STOPWORDS):
        out.add(t)
        if len(t) > 4:
            out.add(t[:4])
    return out


# ---------------------------------------------------------------- merge records


@dataclass
class MergeRecord:
    canonical_id: str
    member_ids: list[str]
    kind: ItemKind
    score: float
    reasons: list[str]
    field_winners: dict[str, str]
    sources: list[SourceLink]
    created_at: datetime


@dataclass
class Cluster:
    """One merged item plus the records it came from (kept for undo and for scoring)."""

    item: Item
    members: list[Item]
    merge: MergeRecord | None = None
    possible_duplicates: list[tuple[str, float]] = field(default_factory=list)
    duplicate_why: dict[str, str] = field(default_factory=dict)  # other item id -> what a person must settle


def _rank(link: SourceLink) -> int:
    try:
        return PRECEDENCE.index(link.source_type)
    except ValueError:
        return len(PRECEDENCE)


def _best_rank(item: Item) -> int:
    return min((_rank(s) for s in item.sources), default=len(PRECEDENCE))


EVENT_FIELDS = [
    "title", "start", "end", "venue_name", "venue_place_id", "address", "area", "lat", "lng",
    "price_min", "price_max", "currency", "is_free", "ticket_url", "organiser", "performers",
    "age_limit", "category", "subcategories", "series_id",
]
PLACE_FIELDS = [
    "name", "category", "subcategories", "lat", "lng", "address", "area", "phone", "website",
    "instagram", "hours", "price_level", "google_place_id", "rating", "review_count",
    "rating_distribution", "review_excerpts", "change_type", "change_date",
]
# Signals that must survive a merge whichever record wins.
STICKY_FLAGS = {
    "personal_mpesa", "looks_private", "aimed_at_children", "adult", "model_disagreed",
    "reader_output_cleaned", "claims_partnership", "bulk_base_load", "closure_reported",
    "recurrence_unsupported", "contact_link_removed",
    # Kept through merges so "a person checks" survives: read by a model, unsure date, unconfirmed location.
    "model_read", "date_ambiguous", "location_unconfirmed",
}


def _source_of(m: Item) -> str:
    return m.sources[0].source if m.sources else ""


def _newest_first_within_a_source(ordered: list[Item]) -> list[Item]:
    """Between two records of one source the newer read wins; the order between sources does not change."""
    by_source: dict[str, list[Item]] = {}
    for m in ordered:
        by_source.setdefault(_source_of(m), []).append(m)
    for rows in by_source.values():
        rows.sort(key=lambda m: m.sources[0].fetched_at.timestamp() if m.sources else 0.0, reverse=True)
    queues = {k: iter(v) for k, v in by_source.items()}
    return [next(queues[_source_of(m)]) for m in ordered]


def _outdated_time(m: Item, ordered: list[Item]) -> bool:
    """A newer record of the same source gives another start."""
    start = getattr(m, "start", None)
    newest = next(x for x in ordered if _source_of(x) == _source_of(m))
    return newest is not m and getattr(newest, "start", None) not in (None, start)


def merge_items(members: list[Item], canonical_id: str, now: datetime, score: float, reasons: list[str]) -> Cluster:
    ordered = _newest_first_within_a_source(sorted(members, key=lambda m: (_best_rank(m), m.id)))
    base = ordered[0]
    names = EVENT_FIELDS if isinstance(base, Event) else PLACE_FIELDS
    winners: dict[str, str] = {}
    values = {}
    for name in names:
        for m in ordered:
            v = getattr(m, name, None)
            if name == "end" and _outdated_time(m, ordered):
                continue  # the end of a time the source has since moved
            if v not in (None, "", [], {}):
                values[name] = v
                winners[name] = m.sources[0].source if m.sources else m.id
                break
    seen: set[tuple[str, str]] = set()
    sources: list[SourceLink] = []
    for m in ordered:
        for s in m.sources:
            key = (s.source, s.url if not s.external_id else s.external_id)
            if key not in seen:
                seen.add(key)
                sources.append(s)
    flags = set(base.flags)
    for m in ordered[1:]:
        flags |= m.flags & STICKY_FLAGS
    # A missing-data flag is dropped when another source filled the gap.
    if values.get("start") is not None:
        flags -= {"date_missing"}
    if any(isinstance(m, Event) and m.start and "time_unknown" not in m.flags for m in ordered):
        flags -= {"time_unknown"}
    if values.get("venue_name") or values.get("lat") is not None:
        flags -= {"location_hidden"}
    if values.get("organiser"):
        flags -= {"no_organiser", "organiser_withheld"}
    evidence = {}
    for m in reversed(ordered):
        evidence.update(m.evidence)
    merged = replace(
        base,
        id=canonical_id,
        sources=sources,
        flags=flags,
        evidence=evidence,
        first_seen=min((m.first_seen for m in ordered if m.first_seen), default=None),
        last_checked=max((m.last_checked for m in ordered if m.last_checked), default=None),
        **values,
    )
    if isinstance(merged, Event):
        statuses = {m.status for m in ordered}
        # A cancellation or sell-out from any source is taken seriously.
        for st in ("cancelled", "postponed", "moved", "sold_out"):
            if st in statuses:
                merged.status = next(m.status for m in ordered if m.status == st)
                break
        from .normalise import describe_event

        merged.short_description = describe_event(merged)
    record = MergeRecord(
        canonical_id=canonical_id,
        member_ids=[m.id for m in ordered],
        kind=base.kind,
        score=round(score, 3),
        reasons=sorted(set(reasons)),
        field_winners=winners,
        sources=sources,
        created_at=now,
    )
    return Cluster(item=merged, members=ordered, merge=record)


# ---------------------------------------------------------------- matching rules


# Events, v2 (pex12). Three outcomes for a pair of sightings:
#   same   merge them. A sure key (the same listing at one source, or the same ticket link) whose facts
#          agree and whose starts are within 90 minutes (a ticket link also needs: not two ids at one
#          source, and no two different addresses), or the same venue, a start within 90 minutes
#          and titles alike (0.85 or more).
#   ask    a person decides ("Same event?"). A sure key whose sources disagree on the start (over 90
#          minutes), the venue or the acts, or where one title names a session and the other does not;
#          a ticket link whose records have two ids at one source or two different addresses;
#          or the same venue with starts 90 minutes to 3 hours apart, or titles only partly alike
#          (0.6 to 0.85), a session word on one side only, or different acts.
#   apart  never merged: another date of a series on one link (over 24 hours), two links on one ticket
#          site, two IDs at one source with no shared link, two named sessions (early and late show, part 1 and part 2),
#          also on one shared link.
# A ticket link is a sure key only if it is on a known ticket site's event path (/e/<slug>) or the
# titles are loosely alike (0.6). Link-in-bio, social, chat, organiser and venue links are never a key.
# A group never holds two records that the rules did not call "same" (or a person did not confirm),
# so a merge cannot chain two doubtful records together through a third.
# A wrong merge hides a real event, so anything in doubt goes to a person, not into a merge.
SAME, ASK, APART = "same", "ask", "apart"
SERIES_GAP = timedelta(hours=24)  # a shared link further apart than this is another date of a series
SAME_START = timedelta(minutes=90)  # sources of one event agree on the start within this (doors and show: 60 min)
MERGE_TITLE = 0.85
ASK_TITLE = 0.6
FAR_M = 1000  # two map points further apart than this are two venues, whatever the names say
# Words that name one session of several: two titles that differ by them are two events.
SESSION_WORDS = {
    "early", "late", "matinee", "morning", "afternoon", "evening", "kids", "children", "adults", "adult",
    "teens", "family", "part", "round", "heat", "semi", "final", "finals",
}


@dataclass(frozen=True)
class EventVerdict:
    outcome: str  # SAME, ASK or APART
    score: float
    why: str


def _venue_relation(a: Event, b: Event) -> str:
    """SAME, APART, or "" when there is too little to tell."""
    if a.online or b.online:
        return SAME if a.online and b.online else APART
    if a.venue_place_id and b.venue_place_id:
        return SAME if a.venue_place_id == b.venue_place_id else APART
    d = distance_m(a.lat, a.lng, b.lat, b.lng)
    vsim = similarity(a.venue_name, b.venue_name, PLACE_STOPWORDS) if a.venue_name and b.venue_name else 0.0
    if d is not None:
        if d <= 150:
            return SAME
        if d > FAR_M:
            return APART
        return SAME if vsim >= 0.8 else APART
    return SAME if vsim >= 0.8 else ""


def _acts_differ(a: Event, b: Event) -> bool:
    pa = {norm_name(p) for p in a.performers if norm_name(p)}
    pb = {norm_name(p) for p in b.performers if norm_name(p)}
    return bool(pa and pb and not pa & pb)


def _session_words(title: str | None) -> tuple[set[str], set[str]]:
    toks = set(norm_name(title).split())
    return toks & SESSION_WORDS, {t for t in toks if t.isdigit()}


def _session_conflict(a: str | None, b: str | None) -> str:
    """"both": the titles name different sessions; "one": only one title names a session; "" otherwise."""
    wa, na = _session_words(a)
    wb, nb = _session_words(b)
    if (wa - wb and wb - wa) or (na and nb and na != nb):
        return "both"
    if wa ^ wb:
        return "one"
    return ""


ADDRESS_STOPWORDS = {"the", "nairobi", "kenya", "ke"}
ADDRESS_SHORT = {"rd": "road", "st": "street", "ave": "avenue"}


def _address_words(address: str | None, venues: set[str]) -> set[str]:
    """The words that place an address: no venue name part, city, country or postcode."""
    parts = [p for p in (address or "").split(",") if norm_name(p) not in venues]
    words = _tokens(" ".join(parts), ADDRESS_STOPWORDS)
    return {ADDRESS_SHORT.get(w, w) for w in words if not (w.isdigit() and len(w) == 5)}


def _addresses_differ(a: Event, b: Event) -> bool:
    """Both given, and neither is just a shorter way of writing the other."""
    venues = {norm_name(e.venue_name) for e in (a, b) if e.venue_name}
    ta, tb = _address_words(a.address, venues), _address_words(b.address, venues)
    return not (ta <= tb or tb <= ta)


def _two_ids(a: Event, b: Event) -> str:
    """The source that lists the two under different IDs, or ""."""
    for sa in a.sources:
        for sb in b.sources:
            if sa.source == sb.source and sa.external_id and sb.external_id and sa.external_id != sb.external_id:
                return sa.source
    return ""


def _sure_key(a: Event, b: Event) -> str:
    ids_a = {(s.source, s.external_id) for s in a.sources if s.external_id}
    ids_b = {(s.source, s.external_id) for s in b.sources if s.external_id}
    if ids_a & ids_b:
        return "same listing at " + min(ids_a & ids_b)[0]
    ua, ub = norm_url(a.ticket_url), norm_url(b.ticket_url)
    # A link on a known ticket site's event path is one event's page. Any other link is a sure key
    # only when the titles are loosely alike: a shared link of unknown kind may be a whole organiser's.
    if ua and ua == ub and not _generic_url(ua) and (_event_page(ua) or similarity(a.title, b.title) >= ASK_TITLE):
        return "same ticket link"
    return ""


def _hm(t: datetime) -> str:
    return t.strftime("%a %H:%M")


def event_verdict(a: Event, b: Event) -> EventVerdict | None:
    """What to do with two event sightings; None when nothing links them."""
    gap = abs(a.start - b.start) if a.start and b.start else None
    key = _sure_key(a, b)
    if key:
        if gap is not None and gap > SERIES_GAP:
            return EventVerdict(APART, 0.0, f"another date on the same link ({key})")
        # Two named sessions on one ticket page (early and late show) are two events.
        conflict = _session_conflict(a.title, b.title)
        if conflict == "both":
            return EventVerdict(APART, 0.0, f"the titles name different sessions ({key})")
        doubts = []
        if gap is not None and gap > SAME_START:
            doubts.append(f"the start ({_hm(a.start)} or {_hm(b.start)})")  # type: ignore[union-attr]
        if conflict == "one":
            doubts.append("one title names a session the other does not")
        if _venue_relation(a, b) == APART:
            doubts.append(f"the venue ({a.venue_name or a.venue_place_id or '?'} or {b.venue_name or b.venue_place_id or '?'})")
        if _acts_differ(a, b):
            doubts.append("the acts")
        # A booking link alone is not proof (an organiser may use one for every branch or night).
        if key == "same ticket link":
            two = _two_ids(a, b)
            if two:
                doubts.append(f"the listing ({two} has them under two ids)")
            if _addresses_differ(a, b):
                doubts.append(f"the address ({a.address} or {b.address})")
        if doubts:
            return EventVerdict(ASK, 0.75, f"sources disagree on {', '.join(doubts)}; {key}")
        return EventVerdict(SAME, 1.0, key)
    # Sure signs of two events.
    two = _two_ids(a, b)
    if two:
        return EventVerdict(APART, 0.0, f"{two} lists them as two events")
    ua, ub = norm_url(a.ticket_url), norm_url(b.ticket_url)
    if ua and ub and ua != ub and ua.split("/")[0] == ub.split("/")[0] and not (_generic_url(ua) or _generic_url(ub)):
        return EventVerdict(APART, 0.0, "two ticket links on one ticket site")
    # Same venue, close start, alike titles.
    if gap is None or gap > EVENT_WINDOW or _venue_relation(a, b) != SAME:
        return None
    sim = similarity(a.title, b.title)
    if sim < ASK_TITLE:
        return None
    conflict = _session_conflict(a.title, b.title)
    if conflict == "both":
        return EventVerdict(APART, 0.0, "the titles name different sessions")
    base = f"same venue, start within 3h, title similarity {sim:.2f}"
    doubts = []
    if gap > SAME_START:
        # Early and late shows with plain titles look alike: a gap over 90 minutes is for a person.
        doubts.append(f"the starts are over 90 minutes apart ({_hm(a.start)} or {_hm(b.start)})")  # type: ignore[union-attr]
    if sim < MERGE_TITLE:
        doubts.append("the titles are only partly alike")
    if conflict == "one":
        doubts.append("one title names a session the other does not")
    if _acts_differ(a, b):
        doubts.append("different acts are billed")
    if doubts:
        return EventVerdict(ASK, round(min(0.89, 0.6 + sim / 4), 3), f"{base}; {', '.join(doubts)}")
    return EventVerdict(SAME, min(1.0, 0.5 + sim / 2), base)


def event_match(a: Event, b: Event) -> tuple[float, str] | None:
    """The pair merges automatically: (score, why). Kept for callers of v1."""
    v = event_verdict(a, b)
    return (v.score, v.why) if v and v.outcome == SAME else None


# ---------------------------------------------------------------- matching against live events


@dataclass
class LiveEvent:
    """A listing people can already see (the events table), as the live writer reads it."""

    id: str
    title: str
    start: datetime | None
    place_id: str | None = None
    venue_name: str | None = None
    lat: float | None = None
    lng: float | None = None
    ticket_url: str | None = None
    online: bool = False
    performers: list[str] = field(default_factory=list)


@dataclass
class LiveMatch:
    outcome: str  # SAME: add our sighting to listing_ids[0]; ASK: a person decides between these listings
    listing_ids: list[str]
    score: float
    why: str


def match_live_event(item: Event, live: Iterable[LiveEvent]) -> LiveMatch | None:
    """Which live listing, if any, this discovered event is. None: it is new, publish it.

    One clear match attaches. Two listings that both look like it, or sources that disagree,
    go to a person rather than guessing.
    """
    sames: list[tuple[float, str, str]] = []
    asks: list[tuple[float, str, str]] = []
    for le in live:
        other = Event(
            id=le.id, title=le.title, start=le.start, end=None, timezone=item.timezone, category=item.category,
            venue_name=le.venue_name, venue_place_id=le.place_id, lat=le.lat, lng=le.lng, ticket_url=le.ticket_url,
            online=le.online, performers=list(le.performers),
        )
        v = event_verdict(item, other)
        if v is None or v.outcome == APART:
            continue
        (sames if v.outcome == SAME else asks).append((v.score, le.id, v.why))
    if len(sames) == 1:
        score, lid, why = sames[0]
        return LiveMatch(SAME, [lid], score, why)
    if len(sames) > 1:
        sames.sort(key=lambda t: (-t[0], t[1]))
        return LiveMatch(ASK, [t[1] for t in sames], sames[0][0], f"looks like {len(sames)} live listings")
    if asks:
        asks.sort(key=lambda t: (-t[0], t[1]))
        return LiveMatch(ASK, [t[1] for t in asks], asks[0][0], asks[0][2])
    return None


# Links that name a person, a page or a chat, not one event: link-in-bio pages, social profiles, chat links.
_PROFILE_HOSTS = {
    "linktr.ee", "linkin.bio", "bio.link", "beacons.ai", "lnk.bio", "taplink.cc", "campsite.bio", "carrd.co",
    "instagram.com", "facebook.com", "fb.com", "fb.me", "m.facebook.com", "tiktok.com", "x.com", "twitter.com",
    "wa.me", "api.whatsapp.com", "chat.whatsapp.com", "whatsapp.com", "t.me", "telegram.me", "bit.ly",
}
# First path words of an organiser, venue, profile or group page on a ticket site.
_PROFILE_SEGMENTS = {
    "o", "org", "orgs", "organiser", "organisers", "organizer", "organizers", "venue", "venues", "v", "p",
    "profile", "profiles", "u", "user", "users", "page", "pages", "host", "hosts", "promoter", "promoters",
    "community", "communities", "group", "groups", "channel", "channels", "artist", "artists", "club", "clubs",
}
# First path words of one event's page on a ticket site (needs a slug or an ID after it).
_EVENT_SEGMENTS = {"e", "event", "events", "ticket", "tickets", "t", "show", "shows", "listing", "listings"}


def _generic_url(u: str) -> bool:
    """A link that says nothing about which one event it is: a home page or feed, a link-in-bio or social
    profile, a chat link, or an organiser or venue page."""
    host, _, path = u.partition("/")
    if host in _PROFILE_HOSTS or any(host.endswith("." + h) for h in _PROFILE_HOSTS):
        return True
    if path in ("", "events", "event", "tickets", "whats-on"):
        return True
    first = path.split("/", 1)[0]
    return first in _PROFILE_SEGMENTS or first.startswith("@")


def generic_link(url: str | None) -> bool:
    """A ticket link that does not name one event (see `_generic_url`), or no link."""
    u = norm_url(url)
    return not u or _generic_url(u)


def _event_page(u: str) -> bool:
    """A known ticket-site event path: /e/<slug>, /events/<id>, /tickets/<slug>."""
    parts = u.split("/")[1:]
    return len(parts) >= 2 and parts[0] in _EVENT_SEGMENTS and bool(parts[1])


def place_match(a: Place, b: Place) -> tuple[float, str] | None:
    if a.google_place_id and a.google_place_id == b.google_place_id:
        return 1.0, "same Google place ID"
    d = distance_m(a.lat, a.lng, b.lat, b.lng)
    limit = 300 if {a.category, b.category} & LARGE_VENUE_CATEGORIES else 100
    same_phone = bool(a.phone and a.phone == b.phone)
    same_site = bool(a.website and b.website and norm_url(a.website) == norm_url(b.website))
    same_ig = bool(a.instagram and b.instagram and norm_url(a.instagram) == norm_url(b.instagram))
    if not ((d is not None and d <= limit) or same_phone or same_site or same_ig):
        return None
    name_sim = similarity(a.name, b.name, PLACE_STOPWORDS)
    dist_score = max(0.0, 1 - d / limit) if d is not None else 0.0
    score = 0.55 * name_sim + 0.25 * dist_score + (0.1 if same_phone else 0) + (0.1 if same_site or same_ig else 0)
    score += 0.05 if a.category == b.category else 0
    if d is not None and d > 1000:
        score = min(score, 0.5)  # chains: same name, different branches
    score = min(1.0, score)
    return score, f"name similarity {name_sim:.2f}, {'?' if d is None else int(d)} m apart"


# ---------------------------------------------------------------- clustering


@dataclass
class DedupeResult:
    clusters: list[Cluster]
    merges: list[MergeRecord]
    review_pairs: list[tuple[str, str, float, str]]  # (id a, id b, score, why) for a person


def dedupe(
    items: Iterable[Item],
    now: datetime,
    existing_ids: set[str] | dict[str, int] | None = None,
    auto_merge_at: float = 0.9,
    review_at: float = 0.6,
    keep_apart: set[frozenset[str]] | None = None,
    same: set[frozenset[str]] | None = None,
) -> DedupeResult:
    """Group items that are the same thing. `existing_ids` keep their IDs as the canonical one.

    `keep_apart` and `same` are a person's decisions on pairs of record IDs (an undone
    merge, or "yes, these are the same"); they win over the automatic rules.
    """
    items = list(items)
    # A dict ranks existing IDs (0 = live first) so the canonical ID is a live item where possible.
    rank: dict[str, int] = dict(existing_ids) if isinstance(existing_ids, dict) else {i: 0 for i in existing_ids or ()}
    existing_ids = set(rank)
    keep_apart = keep_apart or set()
    same = same or set()
    parent = list(range(len(items)))
    group: dict[int, set[str]] = {i: {it.id} for i, it in enumerate(items)}
    reasons: dict[int, list[str]] = {}
    scores: dict[int, float] = {}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    by_item = {it.id: it for it in items}
    verdict_cache: dict[frozenset[str], EventVerdict | None] = {}

    def pair_ok(x: str, y: str) -> bool:
        """Two records may share a group unless something says they are different events.

        A person's "same" wins and a person's "keep apart" blocks. An "ask" or "apart" verdict blocks.
        With no verdict, the pair is blocked only by a contradiction: both starts known and more than
        90 minutes apart, or the venues are different. A pair with no verdict only because one side
        lacks a start or a venue may join, so a dateless or venue-less post with the same link does
        not split an event that is already live. A chain through a third record still cannot join
        two events that differ in time or place.
        """
        key = frozenset((x, y))
        if key in same:
            return True
        if key in keep_apart:
            return False
        if key not in verdict_cache:
            verdict_cache[key] = event_verdict(by_item[x], by_item[y])  # type: ignore[arg-type]
        v = verdict_cache[key]
        if v is not None:
            return v.outcome == SAME
        ea, eb = by_item[x], by_item[y]
        if isinstance(ea, Event) and isinstance(eb, Event):
            if ea.start and eb.start and abs(ea.start - eb.start) > SAME_START:
                return False
            if _venue_relation(ea, eb) == APART:
                return False
        return True

    def union(i: int, j: int, why: str, score: float, forced: bool = False) -> bool:
        ri, rj = find(i), find(j)
        if ri == rj:
            reasons.setdefault(ri, []).append(why)
            return True
        if not forced:
            for x in group[ri]:
                for y in group[rj]:
                    if frozenset((x, y)) in keep_apart:
                        return False
                    if isinstance(by_item[x], Event) and isinstance(by_item[y], Event) and not pair_ok(x, y):
                        return False
        parent[rj] = ri
        group[ri] |= group.pop(rj)
        reasons[ri] = reasons.get(ri, []) + reasons.pop(rj, []) + [why]
        scores[ri] = min(scores.get(ri, 1.0), scores.pop(rj, 1.0), score)
        return True

    review: list[tuple[str, str, float, str]] = []
    index = {it.id: i for i, it in enumerate(items)}
    for pair in same:
        a, b = tuple(pair) if len(pair) == 2 else (None, None)
        if a in index and b in index:
            union(index[a], index[b], "a person confirmed these are the same", 1.0, forced=True)
    events = [(i, it) for i, it in enumerate(items) if isinstance(it, Event)]
    places = [(i, it) for i, it in enumerate(items) if isinstance(it, Place) and it.kind == ItemKind.PLACE]
    # Events: bucket by day to keep this cheap; start-less events are compared with everything.
    by_day: dict[str, list[int]] = {}
    for i, ev in events:
        by_day.setdefault(ev.start.date().isoformat() if ev.start else "none", []).append(i)
    pairs: set[tuple[int, int]] = set()
    for i, a in events:
        days = {a.start.date() + timedelta(days=k) for k in (-1, 0, 1)} if a.start else set()
        pool = [j for d in days for j in by_day.get(d.isoformat(), [])] + by_day.get("none", [])
        if a.start is None:
            pool = [j for j, _ in events]
        for j in pool:
            if j != i:
                pairs.add((min(i, j), max(i, j)))
    verdicts = []
    for i, j in sorted(pairs):
        v = event_verdict(items[i], items[j])  # type: ignore[arg-type]
        verdict_cache[frozenset((items[i].id, items[j].id))] = v
        if v:
            verdicts.append((i, j, v))
    # Strongest evidence first, so a sure key is never blocked by a weaker match made before it.
    for i, j, v in sorted((t for t in verdicts if t[2].outcome == SAME), key=lambda t: (-t[2].score, t[0], t[1])):
        if not union(i, j, v.why, v.score) and frozenset((items[i].id, items[j].id)) not in keep_apart:
            review.append((items[i].id, items[j].id, round(v.score, 3),
                           f"{v.why}; not merged: another record in the group disagrees"))
    for i, j, v in verdicts:
        if v.outcome == ASK and frozenset((items[i].id, items[j].id)) not in keep_apart:
            review.append((items[i].id, items[j].id, v.score, v.why))
    # Places: compare only neighbours in a ~330 m grid, plus records sharing an identifier.
    for i, j in _place_candidate_pairs(places):
        a, b = items[i], items[j]
        m = place_match(a, b)  # type: ignore[arg-type]
        if not m:
            continue
        score, why = m
        if frozenset((a.id, b.id)) in keep_apart:
            continue
        if score >= auto_merge_at:
            union(i, j, why, score)
        elif score >= review_at:
            review.append((a.id, b.id, round(score, 3), why))
    groups: dict[int, list[int]] = {}
    for i in range(len(items)):
        groups.setdefault(find(i), []).append(i)
    clusters: list[Cluster] = []
    merges: list[MergeRecord] = []
    for root, idxs in groups.items():
        members = [items[i] for i in idxs]
        if len(members) == 1:
            clusters.append(Cluster(item=members[0], members=members))
            continue
        old = sorted((rank.get(m.id, 9), m.id) for m in members if m.id in existing_ids)
        canonical = old[0][1] if old else sorted(members, key=lambda m: (_best_rank(m), m.id))[0].id
        cl = merge_items(members, canonical, now, scores.get(root, 1.0), reasons.get(root, []))
        clusters.append(cl)
        merges.append(cl.merge)  # type: ignore[arg-type]
    by_id = {c.item.id: c for c in clusters}
    member_to_canonical = {m.id: c.item.id for c in clusters for m in c.members}
    for a, b, score, why in review:
        ca, cb = member_to_canonical.get(a, a), member_to_canonical.get(b, b)
        if ca == cb:
            continue
        by_id[ca].possible_duplicates.append((cb, score))
        by_id[cb].possible_duplicates.append((ca, score))
        by_id[ca].duplicate_why.setdefault(cb, why)
        by_id[cb].duplicate_why.setdefault(ca, why)
    return DedupeResult(clusters=clusters, merges=merges, review_pairs=review)


GRID = 0.003  # degrees, about 330 m at the equator


def _place_candidate_pairs(places: list[tuple[int, Place]]) -> list[tuple[int, int]]:
    cells: dict[tuple[int, int], list[int]] = {}
    keys: dict[str, list[int]] = {}
    for i, p in places:
        if p.lat is not None and p.lng is not None:
            cells.setdefault((int(p.lat // GRID), int(p.lng // GRID)), []).append(i)
        for k in (
            f"gid:{p.google_place_id}" if p.google_place_id else None,
            f"tel:{p.phone}" if p.phone else None,
            f"web:{norm_url(p.website)}" if p.website else None,
            f"ig:{norm_url(p.instagram)}" if p.instagram else None,
        ):
            if k:
                keys.setdefault(k, []).append(i)
    pairs: set[tuple[int, int]] = set()
    for (cx, cy), idxs in cells.items():
        near = [j for dx in (-1, 0, 1) for dy in (-1, 0, 1) for j in cells.get((cx + dx, cy + dy), [])]
        for i in idxs:
            for j in near:
                if i < j:
                    pairs.add((i, j))
    for idxs in keys.values():
        for x in range(len(idxs)):
            for y in range(x + 1, len(idxs)):
                pairs.add((min(idxs[x], idxs[y]), max(idxs[x], idxs[y])))
    return sorted(pairs)
