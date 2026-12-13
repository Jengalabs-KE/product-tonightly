"""One import run: a delivered folder into Plansy, in one transaction (plan/20 section 4.1).

  1. Check the delivery (delivery.py) and that it belongs to the source it names.
  2. Check the switches: source not paused (a dry run may run on a paused source), not purged, its
     market on, its platform not blocked, and never a `google_maps` source while a Google Places
     key is configured.
  3-4. Read and validate through the allow-list (delivery.py).
  5. Skip opted-out places and domains, removed or held listings, and blocked items.
  6. Match places with B27's rules: 0.9 and up merges, 0.6 to 0.9 goes to a person, below is new.
  7. Write, inside one transaction under a per-source lock. New places wait for a person until the
     source is onboarded (choice C4); rating jumps are held; excerpts only where review text is on;
     a closure goes to a person; events wait in the discovery store; trends are counts.
  8. Log the run (counts and hashes only) and delete the delivered folder (choice C6).

A dry run does all of the reading and deciding and counts what it would write, but writes nothing
(`DryTx`): a paused source's database refuses writes, and a dry run is allowed on a paused source.
Only its run log row is kept.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from . import delivery as dlv
from .model import OwnPlace, OwnTrend
from .shared import jump_reasons, match
from .store import (
    DryTx,
    SourceInfo,
    Stopped,
    Store,
    Tx,
    google_key_vars,
    market_on,
    opted_out,
)

MODES = {"places": "import", "reviews": "reviews", "events": "events", "trends": "trends"}
MARKET_TZ = {"KE": "Africa/Nairobi"}


@dataclass
class Report:
    mode: str
    folder: str = ""
    state: str = "done"
    counts: Counter = field(default_factory=Counter)
    errors: list[str] = field(default_factory=list)
    run_id: str | None = None
    message: str = ""
    dry_run: bool = False

    def as_dict(self) -> dict:
        return {
            "mode": self.mode,
            "folder": self.folder,
            "state": self.state,
            "dry_run": self.dry_run,
            "run": self.run_id,
            "counts": dict(sorted(self.counts.items())),
            "errors": self.errors[:10],
            "message": self.message,
        }


def check_source(src: SourceInfo | None, man: dlv.Manifest, *, dry_run: bool, env: dict | None = None) -> SourceInfo:
    """Step 1 (the source's part) and step 2. Raises `dlv.Refused`; nothing is written."""
    if src is None:
        raise dlv.Refused("source", "the manifest names a source that does not exist; add it with `source add`")
    if src.type != "own" or src.licence_class != "own_collected":
        raise dlv.Refused("source", "the manifest names a source that is not an own source")
    if src.platform != man.platform:
        raise dlv.Refused("source", "the manifest's platform is not the source's platform")
    if man.kind not in src.kinds:
        raise dlv.Refused("source", "the source may not deliver this kind of file")
    if src.platform == "google_maps" and google_key_vars(env):
        raise dlv.Refused(
            "google_key",
            "refusing: a google_maps own source and a Google Places key are configured together "
            "(Google's platform terms; plan/20 S12). Remove the key or keep this source off.",
        )
    if src.purged:
        raise dlv.Refused("purged", "the source was purged; nothing is imported until the founder reopens it")
    if dry_run:
        return src
    if src.paused or src.opted_out:
        raise dlv.Refused("paused", "the source is switched off (paused); a dry run is allowed, an import is not")
    if not any(v is True for k, v in src.market_switches.items() if k == man.market or k.startswith("city:")):
        raise dlv.Refused("market_off", "the source is not switched on in this market")
    return src


def run(
    store: Store, folder: Path, *, dry_run: bool = False, env: dict | None = None, delete_after: bool = True
) -> Report:
    folder = Path(folder)
    rep = Report(mode="import", folder=folder.name, dry_run=dry_run)
    try:
        d = dlv.read(folder)  # raises Refused before any database work
    except dlv.Refused as e:
        _log_refused(store, folder, e, dry_run)
        raise
    man = d.manifest
    rep.mode = MODES[man.kind]
    rep.counts.update({"records": d.records, **{f"skipped_{k}": v for k, v in d.skipped.items()}})
    rep.errors = list(d.errors)
    src = store.source(man.source_key)
    if src is not None and src.type == "own":
        log = store.run_log(src, rep.mode, fmt=man.format, file_name=folder.name[:80], sha256=d.sha256, dry_run=dry_run)
        rep.run_id = log.id
    else:
        log = None
    try:
        src = check_source(src, man, dry_run=dry_run, env=env)
        with store.transaction(src, dry_run=dry_run) as real:
            tx = DryTx(real) if dry_run else real
            step = {"places": _places, "reviews": _reviews, "events": _events, "trends": _trends}[man.kind]
            rep.counts.update(step(tx, src, d, rep.run_id))
        if dry_run:
            rep.message = "Dry run: nothing was kept but this run's log."
    except dlv.Refused as e:
        rep.state = "failed"
        rep.message = str(e)
        if log:
            log.finish("failed", dict(rep.counts), [*rep.errors[:50], f"refused: {e.code}"])
        raise
    except Stopped as e:
        rep.state = "stopped"
        rep.message = str(e)
    except BaseException as e:
        rep.state = "failed"
        rep.message = type(e).__name__
        if log:
            log.finish("failed", dict(rep.counts), [*rep.errors[:50], f"error: {type(e).__name__}"])
        raise
    if log:
        log.finish(rep.state, dict(rep.counts), rep.errors[:50] + ([rep.message] if rep.state == "stopped" else []))
    if rep.state == "done" and not dry_run and delete_after:
        rep.counts["inbox_folder_deleted"] = int(remove_delivered(folder))
    return rep


def _log_refused(store: Store, folder: Path, e: dlv.Refused, dry_run: bool) -> None:
    """A file refused whole is logged too, under its source when the manifest names a known one."""
    try:
        man = json.loads((folder / dlv.MANIFEST).read_text(encoding="utf-8"))
        key = man.get("source_key") if isinstance(man, dict) else None
        kind = man.get("kind") if isinstance(man, dict) else None
    except (OSError, ValueError, UnicodeDecodeError):
        return
    src = store.source(key) if isinstance(key, str) else None
    if src is None or src.type != "own":
        return
    data = folder / dlv.DATA
    sha = hashlib.sha256(data.read_bytes()).hexdigest() if data.is_file() else None
    log = store.run_log(
        src, MODES.get(kind, "import"), fmt=None, file_name=folder.name[:80], sha256=sha, dry_run=dry_run
    )
    log.finish("failed", {}, [f"refused: {e.code}"])


def remove_delivered(folder: Path) -> bool:
    """Choice C6: the delivered folder goes after a successful run; only its hash stays in the log.
    Only folders inside an `inbox` folder are deleted (never the samples, never anything else)."""
    folder = folder.resolve()
    if folder.parent.name != "inbox" or not (folder / dlv.MANIFEST).is_file():
        return False
    shutil.rmtree(folder)
    return True


# Places -----------------------------------------------------------------------------------------


def _screen_market(tx: Tx, src: SourceInfo, market: str, lat: float, lng: float) -> tuple[str | None, str]:
    """Returns (city slug, '') when the source may write here, else (None, reason)."""
    where = tx.city_of(lat, lng)
    if where is None:
        return None, "outside_market"
    city, country = where
    if country != market:
        return None, "outside_market"
    if not market_on(src.market_switches, country, city):
        return None, "market_off_here"
    return city, ""


def _places(tx: Tx, src: SourceInfo, d: dlv.Delivery, run_id: str | None) -> Counter:
    n: Counter = Counter()
    man = d.manifest
    blocks = tx.blocks(src.platform or "")
    places: list[OwnPlace] = []
    for p in d.batch.places:
        _, why = _screen_market(tx, src, man.market, p.lat, p.lng)
        if why:
            n[f"skipped_{why}"] += 1
        elif p.external_id in blocks.external_ids:
            n["skipped_blocked"] += 1
        else:
            places.append(p)
    n["places_in_file"] = len(d.batch.places)
    cands = tx.candidates(src, places)
    optouts = tx.optouts()
    info = tx.places_info(sorted({c.place_id for v in cands.values() for c in v}))
    decided = [(p, match.decide(p.name, p.category, cands.get(p.external_id, []))) for p in places]
    decided.sort(key=lambda x: (x[1].reason != "vendor_id", -x[1].score))
    claimed: dict[str, str] = {}
    pairs: list[tuple[OwnPlace, str, float]] = []
    forget: set[str] = set()
    release = d.sha256[:12] + ":" + d.folder.name[:80]
    for p, dec in decided:
        place = info.get(dec.place_id) if dec.place_id and dec.action != "new" else None
        if opted_out(p, place, optouts):
            n["skipped_opted_out"] += 1
            if place and dec.action == "same":
                forget.add(place.id)
            continue
        if place and (place.listing == "removed" or place.takedown_hold):
            n["skipped_taken_down"] += 1
            continue
        if place and place.id in blocks.place_ids:
            n["skipped_blocked"] += 1
            continue
        if dec.action == "same":
            if claimed.get(dec.place_id) not in (None, p.external_id):
                if tx.queue(src, p, "match", "two_rows_one_place", dec):
                    n["queued_for_a_person"] += 1
                continue
            claimed[dec.place_id] = p.external_id
            pairs.append((p, dec.place_id, dec.score))
            n["matched_by_id" if dec.reason == "vendor_id" else "matched_auto"] += 1
        elif dec.action == "queue":
            if tx.queue(src, p, "match", dec.reason, dec):
                n["queued_for_a_person"] += 1
            else:
                n["queued_already_waiting"] += 1
        else:
            if p.status == "closed_permanently":
                n["skipped_closed_not_added"] += 1
                continue
            if not src.onboarded:
                # Choice C4: a place only this source knows waits for a person.
                if tx.queue(src, p, "new", "new_source", None):
                    n["new_held_for_a_person"] += 1
                else:
                    n["queued_already_waiting"] += 1
                continue
            pid = tx.new_place(src, p)
            pairs.append((p, pid, 1.0))
            n["new_places"] += 1
    n["opted_out_cleared"] = tx.forget(src, sorted(forget))
    for p, pid, score in pairs:
        ours = info.get(pid)
        closing = p.status != "open" and ours is not None and ours.status == "open"
        n["field_values_written"] += tx.write_values(src, pid, p, round(src.reliability * score, 4), closing)
        tx.link(src, pid, p, release)
        if closing and tx.queue(src, p, "closure", p.status, None):
            n["closure_flags"] += 1
    rated = [(p, pid) for p, pid, _ in pairs if p.rating is not None]
    old = tx.old_ratings(src, [pid for _, pid in rated])
    cfg = tx.jump_config()
    for p, pid in rated:
        if pid in old:
            reasons = jump_reasons(old[pid][0], old[pid][1], p.rating, p.rating_count, cfg)
            if reasons:
                tx.hold_rating(src, pid, old[pid], p, reasons, run_id)
                n["ratings_held"] += 1
                continue
        tx.write_rating(src, pid, p)
        n["ratings_written"] += 1
    return n


# Reviews ----------------------------------------------------------------------------------------


def _reviews(tx: Tx, src: SourceInfo, d: dlv.Delivery, run_id: str | None) -> Counter:
    n: Counter = Counter()
    market = d.manifest.market
    ids = list(d.batch.reviews)
    known = tx.known(src, "place", ids)
    n["places_in_file"] = len(ids)
    n["skipped_unknown_place"] = len([x for x in ids if x not in known])
    blocks = tx.blocks(src.platform or "")
    optouts = tx.optouts()
    info = tx.places_info(sorted(set(known.values())))
    for ext, pid in known.items():
        place = info.get(pid)
        if place is None:
            continue
        if ext in blocks.external_ids or pid in blocks.place_ids:
            n["skipped_blocked"] += 1
        elif opted_out(None, place, optouts):
            n["skipped_opted_out"] += 1
        elif place.listing == "removed" or place.takedown_hold:
            n["skipped_taken_down"] += 1
        elif place.country != market or not market_on(src.market_switches, place.country, place.city):
            n["skipped_market_off_here"] += 1
        elif not tx.review_text_on(src, pid, market):
            # plan/20 section 5.3: while the review-text switch is off, no excerpt is stored.
            n["excerpts_withheld_text_off"] += len(d.batch.reviews[ext])
        else:
            n["excerpts_written"] += tx.replace_excerpts(src, pid, d.batch.reviews[ext][:5], market)
    return n


# Events -----------------------------------------------------------------------------------------


def _events(tx: Tx, src: SourceInfo, d: dlv.Delivery, run_id: str | None) -> Counter:
    n: Counter = Counter()
    blocks = tx.blocks(src.platform or "")
    optouts = tx.optouts()
    venues = tx.known(src, "place", [e.venue_external_id for e in d.batch.events if e.venue_external_id])
    info = tx.places_info(sorted(set(venues.values())))
    for e in d.batch.events:
        if e.external_id in blocks.external_ids:
            n["skipped_blocked"] += 1
            continue
        if any(
            u and pattern.lower() in u.lower()
            for u in (e.page_url, e.ticket_url)
            for pattern, scope in optouts
            if scope in ("domain", "url")
        ):
            n["skipped_opted_out"] += 1
            continue
        pid = venues.get(e.venue_external_id or "")
        if pid:
            place = info.get(pid)
            if place and (place.listing == "removed" or place.takedown_hold or opted_out(None, place, optouts)):
                n["skipped_taken_down"] += 1
                continue
            if (
                place is None
                or place.country != d.manifest.market
                or not market_on(src.market_switches, place.country, place.city)
            ):
                n["skipped_market_off_here"] += 1
                continue
        else:
            if e.venue_lat is None or e.venue_lng is None:
                n["skipped_unknown_venue"] += 1
                continue
            _, why = _screen_market(tx, src, d.manifest.market, e.venue_lat, e.venue_lng)
            if why:
                n[f"skipped_{why}"] += 1
                continue
        n["events_" + tx.write_event(src, e, pid, publish=src.onboarded)] += 1
    return n


# Trend counts -----------------------------------------------------------------------------------


def end_of_day(day, market: str) -> datetime:
    tz = ZoneInfo(MARKET_TZ.get(market, "UTC"))
    return datetime.combine(day, time(0), tzinfo=tz) + timedelta(days=1, seconds=-1)


PER_VOICE_DAY = 3  # max_mentions_per_voice_day


def net_mentions(t: OwnTrend) -> int:
    """plan/20 2.2 and S11: only organic posts count. Self posts and paid posts are taken off."""
    return t.mentions - t.self_posts - t.paid_posts


def buzz_rows(src: SourceInfo, t: OwnTrend, item_id: str, market: str) -> list[dict]:
    """B46's observation row for one trend line: `mentions - self_posts - paid_posts` mentions and
    `min(voices, that)` voices, or no row when nothing organic is left. Counts only: `voice_key` is
    '*' and there is no link, so no person can be traced (plan/20 S11). Self and paid posts are
    never stored as mentions, not even in a row of their own."""
    net = net_mentions(t)
    if net <= 0 or t.channel == "own_post":
        return []
    # B46's cap, applied after self and paid posts are off: at most 3 posts per person per day.
    net = min(net, PER_VOICE_DAY * max(t.voices, 1))
    return [
        {
            "kind": t.item_kind,
            "item_id": item_id,
            "source_id": src.id,
            "family": t.family,
            "voice_key": "*",
            "url": None,
            "day": t.day.isoformat(),
            "observed_at": end_of_day(t.day, market).isoformat(),
            "channel": t.channel,
            "voices": min(t.voices, net),
            "mentions": net,
            "is_self": False,
            "is_paid": False,
        }
    ]


def _trends(tx: Tx, src: SourceInfo, d: dlv.Delivery, run_id: str | None) -> Counter:
    n: Counter = Counter()
    market = d.manifest.market
    blocks = tx.blocks(src.platform or "")
    optouts = tx.optouts()
    ext = {"place": [], "event": []}
    direct = {"place": [], "event": []}
    for t in d.batch.trends:
        (direct if t.item_id else ext)[t.item_kind].append(t.item_id or t.item_external_id)
    known = {k: tx.known(src, k, v) for k, v in ext.items() if v}
    exists = {k: tx.exists(k, v) for k, v in direct.items() if v}
    info = tx.places_info(sorted({*known.get("place", {}).values(), *exists.get("place", set())}))
    rows: list[dict] = []
    for t in d.batch.trends:
        item = (
            t.item_id
            if t.item_id in exists.get(t.item_kind, set())
            else known.get(t.item_kind, {}).get(t.item_external_id or "")
        )
        if not item:
            # A trend file never creates a place or an event.
            n["skipped_unknown_item"] += 1
            continue
        if (
            (t.item_external_id and t.item_external_id in blocks.external_ids)
            or item in (blocks.place_ids if t.item_kind == "place" else blocks.event_ids)
            or item in blocks.trend_ids
        ):
            n["skipped_blocked"] += 1
            continue
        if t.item_kind == "place":
            place = info.get(item)
            if place is None or place.listing == "removed" or place.takedown_hold or opted_out(None, place, optouts):
                n["skipped_taken_down"] += 1
                continue
        city, country = tx.item_market(t.item_kind, item)
        if country != market or not market_on(src.market_switches, country, city):
            n["skipped_market_off_here"] += 1
            continue
        made = buzz_rows(src, t, item, market)
        if not made:
            n["skipped_no_organic_mentions"] += 1
            continue
        n["self_posts_not_counted"] += t.self_posts
        n["paid_posts_not_counted"] += t.paid_posts
        rows.extend(made)
    res = tx.write_trends(src, rows)
    n["trend_rows_written"] += res.get("written", 0)
    n["trend_rows_skipped_by_database"] += res.get("skipped", 0)
    return n
