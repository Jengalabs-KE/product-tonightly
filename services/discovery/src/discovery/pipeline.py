"""One run: sources in, clean scored records out.

collect (adapters, opt-outs) -> normalise -> match venues -> de-duplicate
(with what is already stored) -> score -> decide -> save (unless dry run).
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field, replace
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from .adapters import REGISTRY, AdapterContext
from .config import CityConfig, SourceConfig
from .dedupe import Cluster, KnownVenue, VenueRegistry, dedupe
from .fetch import Blocked, Fetcher, FetchError, PoliteFetcher, ReadRecently, gone_code
from .freshness import next_check_at
from .models import Decision, Event, EventStatus, Item, stable_id, to_jsonable
from .normalise import normalise
from .optout import OptOutList, norm_name
from .scoring import ScoringContext, Verdict, decide
from .sites import is_luma_url
from .store import Store


@dataclass
class ReportRow:
    id: str
    kind: str
    title: str
    when: str
    venue: str
    category: str
    decision: str
    confidence: float
    reasons: list[str]
    sources: list[str]
    parts: dict[str, float]
    penalties: dict[str, float]
    status: str
    spot_check: bool = False
    stored: str = ""


@dataclass
class RunReport:
    city: str
    sources: list[str]
    now: datetime
    dry_run: bool
    rows: list[ReportRow] = field(default_factory=list)
    merges: list[dict[str, Any]] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    dropped: list[tuple[str, str]] = field(default_factory=list)
    new_venues: list[str] = field(default_factory=list)
    raw_count: int = 0
    per_source: dict[str, dict[str, Any]] = field(default_factory=dict)  # found, dropped, errors, skipped
    # venue pages skipped because their site or path is not cleared (clearance.py): (source, url, why)
    not_cleared: list[tuple[str, str, str]] = field(default_factory=list)

    def counts(self) -> dict[str, int]:
        out = {"publish": 0, "queue": 0, "reject": 0}
        for r in self.rows:
            out[r.decision] += 1
        return out

    def to_json(self) -> str:
        return json.dumps(
            {
                "city": self.city,
                "sources": self.sources,
                "now": self.now.isoformat(),
                "dry_run": self.dry_run,
                "raw_items": self.raw_count,
                "counts": self.counts(),
                "items": [to_jsonable(r) for r in self.rows],
                "merges": self.merges,
                "errors": self.errors,
                "dropped_opt_out": [{"what": w, "why": y} for w, y in self.dropped],
                "new_venues_to_check": self.new_venues,
                "not_cleared": [{"source": s, "url": u, "why": w} for s, u, w in self.not_cleared],
            },
            indent=2,
            ensure_ascii=False,
        )


class PageLinkChecker:
    """Ticket or venue link check: the page loads and mentions the item. Uses the polite fetcher."""

    def __init__(self, fetcher: Fetcher, clearances: dict[str, Any] | None = None,
                 kept: Callable[[str, str], bool | None] | None = None):
        self.fetcher = fetcher
        self.kept = kept  # (item id, link) -> what this check said last time, for a page read within the hour
        self.cache: dict[str, bool | None] = {}
        # venue-page sources and their clearance lists: a link on such an item is checked only when cleared
        self.clearances = clearances or {}

    def __call__(self, url: str, item: Item) -> bool | None:
        gates = [self.clearances.get(link.source) for link in getattr(item, "sources", None) or []] if self.clearances else []
        if gates and all(c is not None for c in gates) and any(c.why_not(url) for c in gates):
            return None  # only venue pages vouch for this link and it is not cleared: we may not look
        if url in self.cache:
            return self.cache[url]
        if is_luma_url(url):
            return None  # Luma pages are never read; we only link out
        try:
            resp = self.fetcher.get(url)
        except ReadRecently as e:
            # Not looked up again this hour: what we said about this link stands. Only a good word from before
            # a read that got no answer does not.
            said = self.kept(item.id, url) if self.kept is not None else None
            return said if e.last.answered or said is False else None
        except Blocked:
            result: bool | None = None  # we may not look; that is not proof it is broken
        except FetchError as e:
            result = False if gone_code(e) else None  # only "gone" proves the link broken
        else:
            words = [w for w in norm_name(item.display_name).split() if len(w) > 2]
            page = norm_name(re.sub(r"<[^>]+>", " ", resp.text))
            result = bool(words) and sum(w in page for w in words) / len(words) >= 0.5
        self.cache[url] = result
        return result


def load_state(path: Path | None) -> tuple[list[KnownVenue], dict[str, int]]:
    """Known venues and source check counts a running system already has (fixtures or an export)."""
    if not path or not path.exists():
        return [], {}
    data = json.loads(path.read_text())
    venues = [KnownVenue(v["id"], v["name"], v.get("lat"), v.get("lng"), bool(v.get("verified"))) for v in data.get("known_venues", [])]
    return venues, {k: int(v) for k, v in data.get("source_checks", {}).items()}


def _keep_item_ids(clusters: list[Cluster], store: Store, fresh_ids: set[str]) -> None:
    """An item keeps its id while its records stay together, even when the record that gave it the id is
    missing tonight (its source paused or purged). Otherwise the same event would come back as a new item
    and a second listing. Among stored items the records belong to: the one with a listing, then a live
    one, then the oldest."""
    owner: dict[str, str] = {}
    for iid, m in store.stored_members():
        owner[m.id] = iid
    for row in store.db.execute("select item_id, member_id from discovery_item_sources").fetchall():
        owner.setdefault(row[1], row[0])
    for cl in clusters:
        if not any(m.id in fresh_ids for m in cl.members):
            continue
        ids = {owner[m.id] for m in cl.members if m.id in owner}
        if not ids or cl.item.id in ids:
            continue
        rows = [store.get(i) for i in ids]
        rows = [r for r in rows if r and r["visibility"] != "taken_down"]
        if not rows:
            continue
        best = sorted(rows, key=lambda r: (r.get("listing_id") is None, r["visibility"] != "live", str(r["first_seen"])))[0]
        cl.item.id = best["id"]
        if cl.merge:
            cl.merge.canonical_id = best["id"]


def _when(item: Item) -> str:
    if isinstance(item, Event):
        return item.start.strftime("%a %d %b %H:%M") if item.start else "no date"
    if item.change_type:
        return f"{item.change_type}" + (f" {item.change_date:%d %b}" if item.change_date else "")
    return "place"


def run(
    city: CityConfig,
    source_name: str,
    *,
    store: Store,
    fetcher: Fetcher,
    optout: OptOutList,
    now: datetime,
    data_dir: Path,
    dry_run: bool = True,
    link_check: bool = True,
    known_venues: list[KnownVenue] | None = None,
    stopped: set[str] | None = None,
    human_only: set[str] | None = None,
    only: set[str] | None = None,
    fetcher_for: Callable[[SourceConfig], Fetcher] | None = None,
    before_source: Callable[[SourceConfig], bool] | None = None,
    extractor: Any = None,
) -> RunReport:
    """One run. `stopped`: sources staff paused or opted out (never read). `human_only`: sources the
    source breaker sent to people (plan/03 10.2): everything they find is queued."""
    purged = store.purged_sources()
    stopped = set(stopped or ())
    sources = [s for s in city.select(source_name)
               if s.id not in purged and s.id not in stopped and (only is None or s.id in only)]
    report = RunReport(city=city.id, sources=[s.id for s in sources], now=now, dry_run=dry_run)
    report.errors.extend(f"{sid}: purged by the kill switch; not read" for sid in sorted(purged) if city.source(sid))
    report.errors.extend(f"{sid}: paused or opted out by staff; not read" for sid in sorted(stopped - purged)
                         if city.source(sid) and city.source(sid) in city.select(source_name))
    if not sources:
        report.errors.append(f"no enabled source matches {source_name!r} in {city.id}")
        return report
    if isinstance(fetcher, PoliteFetcher):
        fetcher.held_hosts |= city.held_hosts(data_dir, now.date())  # switched-off ticket sites are never fetched, by any path
    if not dry_run:
        store.ensure_sources(city, now)
    store.load_optouts_into(optout)
    from .pages import PageStates

    pages = None if dry_run else PageStates(store, extractor=extractor)
    from .render import make_policy

    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=data_dir, pages=pages,
                         extractor=extractor, browser=make_policy(city.browser_allow, fetcher))

    # 1. Collect (each source with its own fetcher when the schedule gives it a budget)
    raws = []
    clearances: dict[str, Any] = {}
    for src in sources:
        if before_source is not None and not before_source(src):
            report.per_source[src.id] = {"found": 0, "dropped": 0, "errors": [], "skipped": True}
            continue
        store.load_optouts_into(optout)  # a no given while the sources before it were read counts for this one
        src_ctx = ctx if fetcher_for is None else replace(ctx, fetcher=fetcher_for(src))
        adapter = REGISTRY[src.adapter](src, src_ctx)
        res = adapter.collect()
        raws.extend(res.items)
        report.errors.extend(res.errors)
        report.dropped.extend(res.dropped)
        if res.organiser_opted_out and not dry_run:
            store.take_down_opted_out([stable_id("evt", src.id, x) for x in res.organiser_opted_out], now)
        skipped_pages = list(getattr(adapter, "not_cleared", []))
        report.not_cleared.extend((src.id, u, w) for u, w in skipped_pages)
        if getattr(adapter, "clearance", None) is not None:
            clearances[src.id] = adapter.clearance
        report.errors.extend(getattr(adapter, "notes", []))
        report.per_source[src.id] = {"found": len(res.items), "dropped": len(res.dropped), "errors": list(res.errors),
                                     "skipped": False, "pages": (pages.counts.get(src.id) if pages else None) or {},
                                     "not_cleared": len(skipped_pages)}
    report.raw_count = len(raws)

    # 2. Normalise, skipping anything taken down before, or opted out since its source was read
    store.load_optouts_into(optout)
    taken_down = store.taken_down_ids()
    fresh: list[Item] = []
    for raw in raws:
        why = optout.item_blocked(raw)
        if why:
            report.dropped.append((raw.fields.get("title") or raw.fields.get("name") or raw.url, why))
            continue
        try:
            item = normalise(raw, city)
        except Exception as e:  # noqa: BLE001 (one bad record must not stop the run)
            report.errors.append(f"{raw.source}: could not clean {raw.external_id or raw.url} ({type(e).__name__}: {e})")
            continue
        if item.id in taken_down:
            report.dropped.append((item.display_name, "taken down earlier"))
            continue
        fresh.append(item)

    # 3. Match events and venue changes to known venues
    registry = VenueRegistry((known_venues or []) + store.known_venues())
    for item in fresh:
        if isinstance(item, Event) and (item.venue_name or item.lat is not None):
            v = registry.match(item.venue_name, item.lat, item.lng)
            if v:
                item.venue_place_id = v.id
            elif item.venue_name and not item.online:
                report.new_venues.append(item.venue_name)

    # 4. De-duplicate against what is stored
    fresh_ids = {i.id for i in fresh}
    # A paused or opted-out source's facts are not served (B08): they stay out of tonight's merges too.
    stored = [(iid, m) for iid, m in store.stored_members()
              if m.id not in fresh_ids and not (m.sources and m.sources[0].source in stopped)]
    vis_rank = {"live": 0, "pending": 1, "held": 2, "off": 3}
    existing_ids = {
        # a person's approval wins: approved live items rank ahead of auto-published ones
        r[0]: vis_rank.get(r[1], 4) * 2 - (1 if r[2] else 0)
        for r in store.db.execute("select id, visibility, human_resolved from discovery_items").fetchall()
    }
    keep_apart, same = store.merge_rules()
    result = dedupe(fresh + [m for _, m in stored], now, existing_ids=existing_ids, keep_apart=keep_apart, same=same)
    _keep_item_ids(result.clusters, store, fresh_ids)
    checked = store.checked_statuses()

    # 5. Score, decide, save
    history = store.source_history()
    scoring = ScoringContext(
        city=city,
        now=now,
        venues=registry,
        history=history,
        link_checker=PageLinkChecker(fetcher, clearances, store.kept_link_check) if link_check else None,
        human_only=set(human_only or ()),
    )
    for cl in result.clusters:
        if not any(m.id in fresh_ids for m in cl.members):
            continue  # nothing new about this one in this run
        st = checked.get(cl.item.id)
        if isinstance(cl.item, Event) and st and cl.item.status == EventStatus.SCHEDULED:
            cl.item.status = EventStatus(st)  # the sources have not caught up with the re-check
        verdict = decide(cl, scoring)
        stored_as = ""
        if not dry_run:
            stored_as = store.save(cl, verdict, now, next_check_at(cl.item, now) if verdict.decision != Decision.REJECT else None)
        report.rows.append(_row(cl, verdict, stored_as))
        if cl.merge:
            report.merges.append(
                {"canonical_id": cl.merge.canonical_id, "members": cl.merge.member_ids, "score": cl.merge.score,
                 "reasons": cl.merge.reasons, "field_winners": cl.merge.field_winners}
            )
    if not dry_run:
        store.sweep(now)
    report.new_venues = sorted(set(report.new_venues))
    order = {"publish": 0, "queue": 1, "reject": 2}
    report.rows.sort(key=lambda r: (order[r.decision], -r.confidence, r.title))
    return report


def _row(cl: Cluster, v: Verdict, stored: str) -> ReportRow:
    item = cl.item
    venue = item.venue_name if isinstance(item, Event) else (item.area or item.address or "")
    return ReportRow(
        id=item.id,
        kind=str(item.kind),
        title=item.display_name,
        when=_when(item),
        venue=venue or "",
        category=item.category,
        decision=str(v.decision),
        confidence=v.confidence,
        reasons=v.reasons,
        sources=sorted({s.source for s in item.sources}),
        parts=v.parts,
        penalties=v.penalties,
        status=str(item.status),
        spot_check=v.spot_check,
        stored=stored,
    )


def seed_history(store: Store, checks: dict[str, int], now: datetime) -> None:
    if checks:
        store.seed_source_checks(checks, now)

