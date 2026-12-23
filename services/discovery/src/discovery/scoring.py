"""Confidence score and the publish / human check / reject rules (docs/product/16).

    confidence = 0.30 x source_reliability
               + 0.20 x field_completeness
               + 0.20 x cross_source_agreement
               + 0.15 x ticket_or_venue_link_check
               + 0.15 x venue_known_and_verified
               - penalties

0.90 and above: publish (5% spot-checked). 0.60 to 0.90: human check.
Below 0.60: held for 7 days, then dropped unless a second source raises it.
Some things always go to a person whatever the score (ALWAYS_HUMAN below).
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Callable

from .config import CityConfig
from .dedupe import PLACE_STOPWORDS, Cluster, VenueRegistry, distance_m, similarity
from .models import (
    ALWAYS_HUMAN_CHANGES,
    BASE_RELIABILITY,
    ChangeType,
    Decision,
    Event,
    EventStatus,
    Item,
    ItemKind,
    Place,
    SourceLink,
)

WEIGHTS = {
    "source_reliability": 0.30,
    "field_completeness": 0.20,
    "cross_source_agreement": 0.20,
    "link_check": 0.15,
    "venue_known": 0.15,
}
PENALTIES = {
    "date_ambiguous": 0.2,
    "far_future": 0.1,
    "price_looks_wrong": 0.1,
    "model_disagreed": 0.2,
    "stale_source": 0.1,
}

# Link check result for a URL: True (loads and mentions the item), False (fails), None (not checked).
LinkChecker = Callable[[str, Item], bool | None]


@dataclass
class SourceHistory:
    """What people have decided about a source so far (trains reliability)."""

    checks: int = 0
    corrections: int = 0

    def adjusted(self, base: float) -> float:
        if self.checks <= 0:
            return base
        rate = min(0.5, self.corrections / self.checks)
        return round(base * (1 - rate), 3)


@dataclass
class ScoringContext:
    city: CityConfig
    now: datetime
    venues: VenueRegistry = field(default_factory=VenueRegistry)
    history: dict[str, SourceHistory] = field(default_factory=dict)
    link_checker: LinkChecker | None = None
    human_only: set[str] = field(default_factory=set)  # sources the breaker sent to people


@dataclass
class Verdict:
    decision: Decision
    confidence: float
    parts: dict[str, float]
    penalties: dict[str, float]
    reasons: list[str]  # why a person must look, or why it was rejected
    spot_check: bool = False
    hold_until: datetime | None = None


# ---------------------------------------------------------------- parts


def source_reliability(item: Item, ctx: ScoringContext) -> float:
    best = 0.0
    for link in item.sources:
        base = BASE_RELIABILITY[link.source_type]
        best = max(best, ctx.history.get(link.source, SourceHistory()).adjusted(base))
    return best


def field_completeness(item: Item) -> float:
    if isinstance(item, Event):
        have = [
            bool(item.title),
            item.start is not None,
            item.start is not None and "time_unknown" not in item.flags,
            bool(item.venue_name or item.lat is not None) and "location_hidden" not in item.flags,
            bool(item.category) and "category_guessed" not in item.flags,
        ]
    else:
        have = [
            bool(item.name),
            bool(item.category) and "category_guessed" not in item.flags,
            item.lat is not None and item.lng is not None,
            bool(item.address),
            bool(item.phone or item.website or item.instagram or item.hours),
        ]
    return sum(have) / len(have)


def _independent(sources: list[SourceLink]) -> int:
    return len({s.source for s in sources})


def cross_source_agreement(cluster: Cluster) -> float:
    members = cluster.members
    if _independent(cluster.item.sources) < 2:
        return 0.5
    if isinstance(cluster.item, Event):
        starts = [m.start for m in members if isinstance(m, Event) and m.start]
        if starts and (max(starts) - min(starts)) > timedelta(hours=1):
            return 0.0
        days = {s.date() for s in starts}
        if len(days) > 1:
            return 0.0
        venues = [(m.venue_name, m.lat, m.lng) for m in members if isinstance(m, Event)]
        for i in range(len(venues)):
            for j in range(i + 1, len(venues)):
                (na, la, ga), (nb, lb, gb) = venues[i], venues[j]
                d = distance_m(la, ga, lb, gb)
                if d is not None and d > 300:
                    return 0.0
                if d is None and na and nb and similarity(na, nb, PLACE_STOPWORDS) < 0.6:
                    return 0.0
        return 1.0
    pts = [(m.lat, m.lng, m.name) for m in members if isinstance(m, Place)]
    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            d = distance_m(pts[i][0], pts[i][1], pts[j][0], pts[j][1])
            if d is not None and d > 150:
                return 0.0
            if similarity(pts[i][2], pts[j][2], PLACE_STOPWORDS) < 0.6:
                return 0.0
    return 1.0


def link_check(item: Item, ctx: ScoringContext) -> float:
    if isinstance(item, Event):
        url = item.ticket_url
        if not url:
            return 0.0
    else:
        url = item.website
        if not url:
            return 1.0 if item.google_place_id else 0.0  # the place exists on Google Maps
    if ctx.link_checker is None:
        return 0.5
    result = ctx.link_checker(url, item)
    if result is None:
        return 0.5
    return 1.0 if result else 0.0


def venue_known(item: Item, ctx: ScoringContext) -> float:
    if isinstance(item, Event):
        v = ctx.venues.match(item.venue_name, item.lat, item.lng) if (item.venue_name or item.lat is not None) else None
    else:
        v = ctx.venues.match(item.name, item.lat, item.lng)
    if v is None:
        return 0.0
    return 1.0 if v.verified else 0.5


def penalties(item: Item, ctx: ScoringContext) -> dict[str, float]:
    out: dict[str, float] = {}
    if "date_ambiguous" in item.flags:
        out["date_ambiguous"] = PENALTIES["date_ambiguous"]
    if "model_disagreed" in item.flags:
        out["model_disagreed"] = PENALTIES["model_disagreed"]
    newest = max((s.fetched_at for s in item.sources), default=None)
    if isinstance(item, Event):
        if item.start and item.start - ctx.now > timedelta(days=183):
            out["far_future"] = PENALTIES["far_future"]
        if _price_looks_wrong(item):
            out["price_looks_wrong"] = PENALTIES["price_looks_wrong"]
        if newest and ctx.now - newest > timedelta(hours=48):
            out["stale_source"] = PENALTIES["stale_source"]
    elif newest and ctx.now - newest > timedelta(days=90):
        out["stale_source"] = PENALTIES["stale_source"]
    return out


def _price_looks_wrong(ev: Event) -> bool:
    lo, hi = ev.price_min, ev.price_max
    if lo is None and hi is None:
        return False
    if (lo is not None and lo < 0) or (lo is not None and hi is not None and lo > hi):
        return True
    top = hi if hi is not None else lo
    limit = 2_000 if ev.currency == "USD" else 300_000
    return top is not None and top > limit


def score(cluster: Cluster, ctx: ScoringContext) -> tuple[float, dict[str, float], dict[str, float]]:
    item = cluster.item
    parts = {
        "source_reliability": source_reliability(item, ctx),
        "field_completeness": field_completeness(item),
        "cross_source_agreement": cross_source_agreement(cluster),
        "link_check": link_check(item, ctx),
        "venue_known": venue_known(item, ctx),
    }
    pens = penalties(item, ctx)
    total = sum(WEIGHTS[k] * v for k, v in parts.items()) - sum(pens.values())
    return round(max(0.0, min(1.0, total)), 3), {k: round(v, 3) for k, v in parts.items()}, pens


# ---------------------------------------------------------------- rules


def hard_rejects(item: Item, ctx: ScoringContext) -> list[str]:
    out = []
    if not item.display_name:
        out.append("no title")
    if "outside_city" in item.flags:
        out.append(f"outside {ctx.city.name}")
    if isinstance(item, Event):
        if item.start is None:
            # A social lead (a post that looks like a thing to go to) has no date by design: a person reads it.
            if "social_lead" not in item.flags:
                out.append("no date")
        else:
            ends = item.end or item.start + timedelta(hours=3)
            if ends < ctx.now:
                out.append("already over")
        if item.online:
            out.append("online only (Plansy lists places to go)")
        if item.status == EventStatus.CANCELLED:
            out.append("already cancelled at the source")
    return out


def always_human(cluster: Cluster, ctx: ScoringContext) -> list[str]:
    item = cluster.item
    rules = ctx.city.rules
    out: list[str] = []
    for link in item.sources:
        src = ctx.city.source(link.source)
        checks = ctx.history.get(link.source, SourceHistory()).checks
        if not (src and src.onboarded) and checks < rules.new_source_checks:
            out.append(f"new source {link.source} ({checks} of {rules.new_source_checks} checks)")
        if link.source in ctx.human_only:
            out.append(f"source breaker: a person checks everything from {link.source}")
    flags = item.flags
    if "social_lead" in flags:
        out.append("social lead: a person reads the post")
    if "personal_mpesa" in flags:
        # T51: "personal m-pesa" is the words the writer maps to payment_to_personal_number.
        out.append("asks for payment to a personal M-Pesa number or till"
                   + (" (no official ticket page: shown with no payment route)" if "no_payment_route" in flags else ""))
    if "looks_private" in flags:
        out.append("looks like a private party")
    if "aimed_at_children" in flags:
        out.append("aimed at children")
    if "reader_output_cleaned" in flags:
        out.append("poster reader returned unexpected fields")
    if "model_read" in flags:
        # Until the extraction suite has passed on a real model (plan/03 section 6), a person checks.
        out.append("read by a model, not by rules")
    if "location_unconfirmed" in flags:
        out.append("the location is not confirmed to be in the city")
    if "recurrence_unsupported" in flags:
        out.append("repeat rule not understood; only the first date was read")
    if "claims_partnership" in flags:
        out.append("claims a government or big-brand partnership")
    for other, s in cluster.possible_duplicates:
        why = cluster.duplicate_why.get(other)
        out.append(f"possible duplicate of {other} (score {s:.2f})" + (f": {why}" if why else ""))
    if isinstance(item, Event):
        known = ctx.venues.match(item.venue_name, item.lat, item.lng) if item.venue_name or item.lat is not None else None
        if item.is_free and known is None:
            out.append("free event at a new venue")
        if item.category == "business":
            if (item.price_max or 0) > rules.paid_business_threshold:
                out.append(f"business event with paid registration above {ctx.city.currency} {rules.paid_business_threshold:,.0f}")
            if not item.organiser:
                out.append("business event with no named organiser")
        if item.status in (EventStatus.MOVED, EventStatus.POSTPONED):
            out.append(f"source says {item.status}")
    else:
        if item.change_type in ALWAYS_HUMAN_CHANGES:
            out.append(f"venue change: {item.change_type}")
            if item.change_type == ChangeType.PERMANENT_CLOSURE and _independent(item.sources) < 2:
                out.append("closure needs two independent signals")
        if item.kind == ItemKind.VENUE_CHANGE and item.change_type == ChangeType.OPENING:
            out.append("venue change: opening")
        if "closure_reported" in flags:
            out.append("a source reports this place closed (a person confirms; closures hurt venues)")
        if item.kind == ItemKind.PLACE and "bulk_base_load" not in item.flags:
            if ctx.venues.match(item.name, item.lat, item.lng) is None:
                out.append("new venue")
    return list(dict.fromkeys(out))


def spot_checked(item_id: str, share: float) -> bool:
    h = int(hashlib.sha1(item_id.encode()).hexdigest()[:8], 16)
    return (h % 10_000) < share * 10_000


def decide(cluster: Cluster, ctx: ScoringContext) -> Verdict:
    conf, parts, pens = score(cluster, ctx)
    rules = ctx.city.rules
    rejects = hard_rejects(cluster.item, ctx)
    if rejects:
        return Verdict(Decision.REJECT, conf, parts, pens, rejects)
    human = always_human(cluster, ctx)
    if human:
        return Verdict(Decision.QUEUE, conf, parts, pens, human)
    if conf >= rules.publish_at:
        return Verdict(Decision.PUBLISH, conf, parts, pens, [], spot_check=spot_checked(cluster.item.id, rules.spot_check_share))
    if conf >= rules.queue_at:
        return Verdict(Decision.QUEUE, conf, parts, pens, [f"confidence {conf:.2f} is below {rules.publish_at:.2f}"])
    return Verdict(
        Decision.REJECT,
        conf,
        parts,
        pens,
        [f"confidence {conf:.2f} is below {rules.queue_at:.2f}: held {rules.hold_days} days for a second source"],
        hold_until=ctx.now + timedelta(days=rules.hold_days),
    )
