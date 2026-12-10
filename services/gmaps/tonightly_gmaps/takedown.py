"""The takedown rule: a taken-down place is never updated, re-linked or re-created from this source.

A takedown is kept as a `Block` (database table public.gmaps_web_takedowns). A record is blocked if
its Google place ID is listed, if it matches one of our places that is listed, or if it has the same
name within 150 metres of a listed place: Google sometimes gives a place a new ID, and a new ID must
not bring a removed place back. The database refuses this source's rows for a listed place as well
(the trigger in migration 20261212360000), so the rule holds even if this code is bypassed.
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass

NEAR_M = 150.0


@dataclass(frozen=True)
class Block:
    place_id: str | None = None
    google_place_id: str | None = None
    name_key: str | None = None
    lat: float | None = None
    lng: float | None = None


def name_key(name: str | None) -> str:
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", s).split())


def distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def blocked_id(google_place_id: str | None, place_id: str | None, blocks: list[Block]) -> Block | None:
    """Checked before a page is read: a listed Google ID or one of our listed places."""
    for b in blocks:
        if google_place_id and b.google_place_id == google_place_id:
            return b
        if place_id and b.place_id == place_id:
            return b
    return None


def blocked(
    google_place_id: str,
    place_id: str | None,
    name: str | None,
    lat: float | None,
    lng: float | None,
    blocks: list[Block],
) -> Block | None:
    """Checked after a page is read: also catches the same place under a new Google ID."""
    hit = blocked_id(google_place_id, place_id, blocks)
    if hit:
        return hit
    key = name_key(name)
    if not key or lat is None or lng is None:
        return None
    for b in blocks:
        if b.name_key and name_key(b.name_key) == key and b.lat is not None and b.lng is not None:
            if distance_m(lat, lng, b.lat, b.lng) <= NEAR_M:
                return b
    return None
