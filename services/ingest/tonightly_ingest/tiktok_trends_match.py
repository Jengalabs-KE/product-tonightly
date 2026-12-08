"""Which trending hashtags clearly name one Nairobi place or event, and the rows they become.

Pure functions, no database and no network. A hashtag is kept only when it clearly names one live
going-out place or upcoming event in Nairobi that is not removed, held or opted out. Everything
else is dropped here, in memory: it is never returned, stored or logged (only counted).

A parsed trend item may carry anything the page had. A record is built from a fixed list of
fields (hashtag, posts, rank, country); creator, sound-artist, handle, video and avatar fields are
never read.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime

from .match import GENERIC, TYPE_WORDS

COUNTRY = "KE"
MIN_KEY_LEN = 6
CITY_SUFFIXES = ("", "nairobi", "nbo", "kenya", "ke")
MAX_POSTS = 2_000_000_000
# Words that say a name is a venue, not a person. A two- or three-word name with none of these
# (and none of match.GENERIC) may be a person's name ("Mama Oliech"), so its hashtag is dropped.
VENUE_WORDS = frozenset(
    "house garden gardens centre center park hall theatre theater arena market rooftop terrace bistro "
    "brewery brewing social tavern inn lodge resort spa gallery museum cinema studio village mall "
    "square plaza court place lab den yard grounds stadium festival fest night nights party live "
    "experience show expo fair carnival concert tour edition".split()
)
# Time and genre words. A name made only of these, venue, type and generic words ("Ladies Night",
# "Live Music", "Brunch") is a hashtag that trends for the whole country, never one place or event.
LOOSE_WORDS = frozenset(
    "ladies ladys men gents girls boys karaoke music musical monday tuesday wednesday thursday friday saturday "
    "sunday weekend weekday brunch lunch dinner breakfast sundowner happy hour hours late early day daytime "
    "afternoon evening morning midnight jazz afrobeats afrobeat amapiano gengetone genge hiphop rnb reggae "
    "dancehall house techno rock blues soul gospel comedy standup open mic sports sport football rugby "
    "buffet bbq barbecue nyama choma tasting wine beer cocktail cocktails dj djs band bands dance dancing "
    "salsa quiz trivia games game poker pool pizza burger burgers sushi food drinks drink eats vibes vibe "
    "kenya african africa".split()
)
_NOT_A_NAME = GENERIC | frozenset(TYPE_WORDS) | VENUE_WORDS | LOOSE_WORDS

# The only fields read from a parsed trend item. Any other key (creator, handle, sound artist,
# video, avatar, ...) is ignored.
ITEM_FIELDS = ("hashtag", "posts", "rank", "country")


@dataclass(frozen=True)
class TrendItem:
    hashtag: str  # as normalised by hashtag_key
    posts: int
    rank: int | None
    country: str


@dataclass(frozen=True)
class Target:
    """A place or event a hashtag may name. `blocked`: removed, under an open takedown, or opted out."""

    kind: str  # 'place' | 'event'
    id: str
    name: str
    live: bool = True
    blocked: bool = False
    starts_at: datetime | None = None  # events
    ends_at: datetime | None = None  # events
    people: tuple[str, ...] = ()  # event performers and organiser: never a hashtag we keep


@dataclass(frozen=True)
class TrendRow:
    kind: str
    item_id: str
    hashtag: str
    country: str
    day: date
    posts: int
    rank: int | None
    page_url: str
    source_id: str
    fetched_at: datetime


@dataclass
class MatchReport:
    seen: int = 0
    kept: int = 0
    dropped: Counter[str] = field(default_factory=Counter)  # reason -> count; never the hashtag

    def summary(self) -> str:
        reasons = ", ".join(f"{k} {v}" for k, v in sorted(self.dropped.items())) or "none"
        return f"seen {self.seen}, kept {self.kept}, dropped by reason: {reasons}"


def hashtag_key(text: str) -> str:
    """Lower-case ASCII letters and digits only: '#Java_House' -> 'javahouse'."""
    t = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", t)


def _words(name: str) -> list[str]:
    t = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    t = t.replace("&", " and ").replace("'", "").replace("’", "")
    return re.sub(r"[^a-z0-9]+", " ", t).split()


def may_be_person(name: str) -> bool:
    """Plain words (one, two, three, or four and more), no digits, no venue or generic word: could be
    someone's name. A name with a venue word ("Java House") or a digit is not treated as a person."""
    words = _words(name)
    if not words:
        return False
    if any(any(c.isdigit() for c in w) for w in words):
        return False
    return not any(w in GENERIC or w in TYPE_WORDS or w in VENUE_WORDS for w in words)


def name_keys(name: str) -> set[str]:
    """Hashtags that clearly name this target: the full name, optionally with a city suffix.
    None for a name made only of generic, type, venue, time or genre words ("Rooftop Bar", "Ladies Night")."""
    words = _words(name)
    if not words or all(w in _NOT_A_NAME for w in words):
        return set()
    base = "".join(words)
    if len(base) < MIN_KEY_LEN:
        return set()
    return {base + s for s in CITY_SUFFIXES}


def to_item(raw: Mapping[str, object]) -> TrendItem | None:
    """A record from the fixed field list only. None if a field is missing or out of range."""
    vals = {k: raw.get(k) for k in ITEM_FIELDS}
    tag = hashtag_key(str(vals["hashtag"] or ""))
    country = str(vals["country"] or "").strip().upper()
    try:
        posts = int(vals["posts"])  # type: ignore[arg-type]
        rank = None if vals["rank"] is None else int(vals["rank"])  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    if not tag or len(tag) > 100 or not re.fullmatch(r"[A-Z]{2}", country):
        return None
    if not 0 <= posts <= MAX_POSTS or (rank is not None and not 1 <= rank <= 10_000):
        return None
    return TrendItem(hashtag=tag, posts=posts, rank=rank, country=country)


def _upcoming(t: Target, now: datetime) -> bool:
    if t.kind != "event":
        return True
    end = t.ends_at or t.starts_at
    return end is not None and end >= now


def build_index(targets: Iterable[Target], now: datetime) -> tuple[dict[str, list[Target]], set[str]]:
    """hashtag key -> every target it could name (live or not), and every key that names a person."""
    index: dict[str, list[Target]] = {}
    people: set[str] = set()
    for t in targets:
        for p in t.people:
            k = hashtag_key(p)
            if k:
                people.update(k + s for s in CITY_SUFFIXES)
        for k in name_keys(t.name):
            index.setdefault(k, []).append(t)
    return index, people


def match_items(
    raw_items: Iterable[Mapping[str, object]],
    targets: Iterable[Target],
    now: datetime,
    report: MatchReport | None = None,
    blocked_tags: Iterable[str] = (),
) -> list[tuple[TrendItem, Target]]:
    """Keep only items whose hashtag clearly names exactly one allowed target.
    `blocked_tags`: hashtags taken down; never kept."""
    report = report if report is not None else MatchReport()
    blocked_tags = {hashtag_key(t) for t in blocked_tags}
    index, people = build_index(list(targets), now)
    kept: list[tuple[TrendItem, Target]] = []
    seen: set[tuple[str, str, str]] = set()
    for raw in raw_items:
        report.seen += 1
        item = to_item(raw)
        if item is None:
            report.dropped["bad_item"] += 1
            continue
        if item.country != COUNTRY:
            report.dropped["other_country"] += 1
            continue
        if item.hashtag in blocked_tags:
            report.dropped["taken_down"] += 1
            continue
        if item.hashtag in people:
            report.dropped["person_name"] += 1
            continue
        cands = index.get(item.hashtag, [])
        if not cands:
            report.dropped["no_match"] += 1
            continue
        if len({(c.kind, c.id) for c in cands}) > 1:
            report.dropped["ambiguous"] += 1
            continue
        t = cands[0]
        if may_be_person(t.name):
            report.dropped["person_name"] += 1
            continue
        if t.blocked:
            report.dropped["blocked"] += 1
            continue
        if not t.live or not _upcoming(t, now):
            report.dropped["not_live"] += 1
            continue
        key = (t.kind, t.id, item.hashtag)
        if key in seen:
            report.dropped["duplicate"] += 1
            continue
        seen.add(key)
        report.kept += 1
        kept.append((item, t))
    return kept


def shape_rows(
    matched: Iterable[tuple[TrendItem, Target]],
    *,
    day: date,
    page_url: str,
    source_id: str,
    fetched_at: datetime,
) -> list[TrendRow]:
    """One row per item, hashtag and day; the larger count wins if a page lists a hashtag twice."""
    if not page_url.startswith("https://ads.tiktok.com/"):
        raise ValueError("page_url must be an ads.tiktok.com https URL")
    if fetched_at.tzinfo is None:
        raise ValueError("fetched_at must carry a time zone")
    best: dict[tuple[str, str, str], TrendRow] = {}
    for item, t in matched:
        row = TrendRow(kind=t.kind, item_id=t.id, hashtag=item.hashtag, country=item.country, day=day,
                       posts=item.posts, rank=item.rank, page_url=page_url, source_id=source_id,
                       fetched_at=fetched_at)
        k = (row.kind, row.item_id, row.hashtag)
        if k not in best or row.posts > best[k].posts:
            best[k] = row
    return list(best.values())
