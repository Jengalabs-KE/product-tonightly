"""What the importer needs from the database, as an interface.

`pgstore.PgStore` is the real one (Postgres, one transaction per run). The unit tests use an
in-memory one with the same rules, so the import logic is tested without a database; the database
tests (marked `db`) run the same steps against Postgres on the server.
"""

from __future__ import annotations

import os
import re
import unicodedata
import uuid
from collections.abc import Iterator
from contextlib import AbstractContextManager
from dataclasses import dataclass, field
from typing import Any, Protocol

from .model import OwnEvent, OwnPlace
from .shared import clean, match


class Stopped(Exception):
    """The source was switched off while the run held it (55000 from the database). Nothing kept."""


@dataclass(frozen=True)
class SourceInfo:
    id: str
    key: str
    type: str
    licence_class: str
    paused: bool
    opted_out: bool
    market_switches: dict
    platform: str | None
    kinds: tuple[str, ...]
    onboarded: bool
    reliability: float
    purged: bool
    credit_label: str | None = None


@dataclass(frozen=True)
class Blocks:
    platform: bool = False
    external_ids: frozenset[str] = frozenset()
    place_ids: frozenset[str] = frozenset()
    event_ids: frozenset[str] = frozenset()
    #: Places or events whose trend counts alone were taken down (their facts are not blocked).
    trend_ids: frozenset[str] = frozenset()


@dataclass
class PlaceInfo:
    id: str
    listing: str
    status: str
    name: str
    website: str | None = None
    instagram: str | None = None
    external_ids: list[str] = field(default_factory=list)
    takedown_hold: bool = False
    city: str | None = None
    country: str | None = None


class Tx(Protocol):
    """One transaction under the source's lock."""

    def city_of(self, lat: float, lng: float) -> tuple[str, str] | None: ...
    def optouts(self) -> list[tuple[str, str]]: ...
    def blocks(self, platform: str) -> Blocks: ...
    def candidates(self, src: SourceInfo, places: list[OwnPlace]) -> dict[str, list[match.Candidate]]: ...
    def places_info(self, ids: list[str]) -> dict[str, PlaceInfo]: ...
    def known(self, src: SourceInfo, kind: str, external_ids: list[str]) -> dict[str, str]: ...
    def exists(self, kind: str, ids: list[str]) -> set[str]: ...
    def item_market(self, kind: str, item_id: str) -> tuple[str | None, str | None]: ...
    def write_values(
        self, src: SourceInfo, place_id: str, p: OwnPlace, confidence: float, hold_status: bool
    ) -> int: ...
    def link(self, src: SourceInfo, place_id: str, p: OwnPlace, release: str) -> None: ...
    def new_place(self, src: SourceInfo, p: OwnPlace) -> str: ...
    def queue(
        self, src: SourceInfo, p: OwnPlace, signal: str, reason: str, decision: match.Decision | None
    ) -> bool: ...
    def old_ratings(self, src: SourceInfo, place_ids: list[str]) -> dict[str, tuple[float | None, int | None]]: ...
    def write_rating(self, src: SourceInfo, place_id: str, p: OwnPlace) -> None: ...
    def hold_rating(
        self, src: SourceInfo, place_id: str, old: tuple, p: OwnPlace, reasons: list[str], run_id: str | None
    ) -> None: ...
    def jump_config(self) -> dict: ...
    def review_text_on(self, src: SourceInfo, place_id: str, market: str) -> bool: ...
    def replace_excerpts(self, src: SourceInfo, place_id: str, excerpts: list, market: str) -> int: ...
    def forget(self, src: SourceInfo, place_ids: list[str]) -> int: ...
    def write_event(self, src: SourceInfo, e: OwnEvent, venue_place_id: str | None, publish: bool) -> str: ...
    def write_trends(self, src: SourceInfo, rows: list[dict]) -> dict[str, int]: ...


class DryTx:
    """A dry run's view of a transaction: reads go to the real one, writes are counted and dropped.

    A paused source is allowed a dry run, but B08's triggers refuse every write to a source that is
    switched off, so a dry run must never write at all, not even to be rolled back (plan/20 4.1).
    It decides and counts; the only row it leaves is its run log, written elsewhere.
    """

    def __init__(self, inner: Tx) -> None:
        self._inner = inner

    def __getattr__(self, name: str) -> Any:  # the read methods
        return getattr(self._inner, name)

    def write_values(self, src: SourceInfo, place_id: str, p: OwnPlace, confidence: float, hold_status: bool) -> int:
        cols = p.columns()
        if hold_status:
            cols.pop("status", None)
        return len(cols)

    def link(self, src: SourceInfo, place_id: str, p: OwnPlace, release: str) -> None:
        return None

    def new_place(self, src: SourceInfo, p: OwnPlace) -> str:
        return str(uuid.uuid4())

    def queue(self, src: SourceInfo, p: OwnPlace, signal: str, reason: str, decision: match.Decision | None) -> bool:
        return True

    def write_rating(self, src: SourceInfo, place_id: str, p: OwnPlace) -> None:
        return None

    def hold_rating(
        self, src: SourceInfo, place_id: str, old: tuple, p: OwnPlace, reasons: list[str], run_id: str | None
    ) -> None:
        return None

    def replace_excerpts(self, src: SourceInfo, place_id: str, excerpts: list, market: str) -> int:
        return len(excerpts[:5])

    def forget(self, src: SourceInfo, place_ids: list[str]) -> int:
        return len(place_ids)

    def write_event(self, src: SourceInfo, e: OwnEvent, venue_place_id: str | None, publish: bool) -> str:
        return "published" if publish else "queued"

    def write_trends(self, src: SourceInfo, rows: list[dict]) -> dict[str, int]:
        return {"written": len(rows), "skipped": 0}


class RunLog(Protocol):
    id: str

    def finish(self, state: str, counts: dict, errors: list[str]) -> None: ...


class Store(Protocol):
    def source(self, key: str) -> SourceInfo | None: ...
    def transaction(self, src: SourceInfo, *, dry_run: bool) -> AbstractContextManager[Tx]: ...
    def run_log(self, src: SourceInfo, mode: str, **kw: Any) -> RunLog: ...


# Rules shared by both stores -------------------------------------------------------------------


def market_on(switches: dict, country: str | None, city: str | None = None) -> bool:
    """plan/20 section 5.2: a city key wins over its country; a missing key means off."""
    if not isinstance(switches, dict):
        return False
    if city and f"city:{city}" in switches:
        return switches[f"city:{city}"] is True
    if country and country in switches:
        return switches[country] is True
    return False


def market_on_anywhere(switches: dict, country: str, cities_in_country: Iterator[str] | list[str] = ()) -> bool:
    """Whether a delivery for `country` could write anything at all."""
    if market_on(switches, country):
        return True
    return any(market_on(switches, country, c) for c in cities_in_country)


# Names under which a Google Places (Maps Platform) key may be configured (as B27's db.py).
GOOGLE_KEY_VARS = ("GOOGLE_PLACES_API_KEY", "GOOGLE_MAPS_API_KEY")


def google_key_vars(env: dict | None = None) -> list[str]:
    env = os.environ if env is None else env
    return [v for v in GOOGLE_KEY_VARS if (env.get(v) or "").strip()]


def venue_key(name: str | None) -> str:
    """A venue name as the opt-out list keeps it (as B27's importer.venue_key)."""
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", s.lower()).split())


def opted_out(p: OwnPlace | None, place: PlaceInfo | None, optouts: list[tuple[str, str]]) -> bool:
    """An opt-out names a domain, URL, handle or venue. Checked against the record and our place."""
    texts = [(p.website or "").lower(), (p.page_url or "").lower()] if p else []
    ids = {p.external_id.lower()} if p else set()
    names = {venue_key(p.name)} if p else set()
    if place:
        texts += [(place.website or "").lower(), (place.instagram or "").lower()]
        ids |= {place.id.lower(), *[x.lower() for x in place.external_ids]}
        names.add(venue_key(place.name))
    names.discard("")
    for pattern, scope in optouts:
        if not pattern:
            continue
        pat = pattern.lower()
        if scope in ("domain", "url", "handle") and any(pat in t for t in texts if t):
            return True
        if scope == "venue" and (pat in ids or venue_key(pat) in names):
            return True
    return False


def domain_opted_out(url: str | None, optouts: list[tuple[str, str]]) -> bool:
    d = clean.domain(url)
    if not d:
        return False
    return any(scope in ("domain", "url") and pattern.lower() in (url or "").lower() for pattern, scope in optouts)
