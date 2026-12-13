"""The job: gate, kill switch, takedowns, slow reading, shape, load. In that order, always.

1. Clearance record (clearance.py). Not allowed: stop. No request, no browser, no database.
2. A reader. This build has no live one (reader.py): stop, whatever the record says.
3. Kill switch: the `google_maps_web` row in public.sources. Paused or opted out: skipped, not an
   error. No request, no write.
4. Per place, at most `page_cap` a night, one page at a time, `min_gap_s` apart (never under 10 s):
   skip a taken-down place before reading it; read; stop the whole run on a pushback (401, 403, 429,
   CAPTCHA, consent or login wall); shape; check the takedown list again (new-ID case); skip a place
   that is not already ours; scan for personal data; write (or, in a dry run, say what it would write).
"""

from __future__ import annotations

import time
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path

from . import clearance
from .load import StoppedByDatabase, Store, load_rows, scan_rows
from .reader import PlaceReader, ReaderStopped
from .record import PLACE_ID, Refused, place_url, shape
from .takedown import Block, blocked, blocked_id

MIN_GAP_FLOOR_S = 10.0
PAGE_CAP_CEILING = 50


@dataclass(frozen=True)
class Settings:
    min_gap_s: float = 15.0  # seconds between two pages
    page_cap: int = 40  # pages a night
    backoff_s: float = 600.0  # after a timeout or unreadable page, the next page waits this long

    def safe(self) -> Settings:
        return Settings(max(self.min_gap_s, MIN_GAP_FLOOR_S), max(0, min(self.page_cap, PAGE_CAP_CEILING)),
                        max(self.backoff_s, MIN_GAP_FLOOR_S))


@dataclass
class Result:
    state: str  # stopped | skipped | done | stopped_by_site
    lines: list[str] = field(default_factory=list)
    counts: Counter = field(default_factory=Counter)


NOTHING_DONE = "No request was made, no browser was started, nothing was written."


def run(
    targets: Iterable[str],
    *,
    reader: PlaceReader | None,
    store_factory: Callable[[], Store] | None,
    clearance_path: Path | str | None = None,
    today: date | None = None,
    dry_run: bool = False,
    settings: Settings = Settings(),  # noqa: B008 (frozen)
    sleep: Callable[[float], None] | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Result:
    # 1. The gate, before anything else.
    verdict = clearance.check(clearance_path, today)
    if not verdict.allowed:
        res = Result("stopped", [f"STOP: Google Maps pages are {verdict.summary()}."])
        res.lines += [f"  - {r}" for r in verdict.reasons]
        res.lines.append(NOTHING_DONE)
        return res

    # 2. A reader.
    if reader is None:
        return Result("stopped", [
            "STOP: this build has no live Google Maps reader (none was written: the terms check said no).",
            NOTHING_DONE,
        ])

    s = settings.safe()
    res = Result("done", [f"Clearance: {verdict.summary()}. Reader: {reader.name}. "
                          f"Pages: at most {s.page_cap}, one every {s.min_gap_s:g} s."])

    # 3. The kill switch.
    store: Store | None = None
    blocks: list[Block] = []
    if store_factory is None:
        if not dry_run:
            return Result("stopped", ["STOP: no database to write to.", NOTHING_DONE])
        res.lines.append("Dry run without a database: kill switch and takedown list not read; "
                         "no place is matched, so rows are shown for an example place.")
    else:
        store = store_factory()
        src = store.source()
        if src is None:
            store.close()
            return Result("stopped", ["STOP: no google_maps_web row in public.sources "
                                      "(apply migration 20261212700000).", NOTHING_DONE])
        if src.paused or src.opted_out:
            store.close()
            why = "opted out" if src.opted_out else "paused (kill switch)"
            return Result("skipped", [f"SKIPPED: source google_maps_web is {why}. "
                                      "Switching it on is Nilay's decision.", NOTHING_DONE])
        blocks = store.blocks()
    src_id = src.id if store is not None else "<google_maps_web source>"

    # 4. The places.
    try:
        _places(targets, reader, store, src_id, blocks, s, dry_run, sleep or time.sleep, now, res)
    finally:
        if store is not None:
            store.close()
    c = res.counts
    res.lines.append("Done: " + (", ".join(f"{k} {v}" for k, v in sorted(c.items())) or "nothing to do") + ".")
    return res


def _places(targets, reader, store, src_id: str, blocks, s: Settings, dry_run, sleep, now, res: Result) -> None:
    c = res.counts
    seen: set[str] = set()
    requests = 0  # every attempt counts toward the night's cap, read or not
    wait = s.min_gap_s
    for gid in targets:
        gid = gid.strip()
        if not gid or gid in seen:
            continue
        seen.add(gid)
        if not PLACE_ID.match(gid):
            c["bad_id"] += 1
            res.lines.append(f"skip {gid[:40]!r}: not a Google place ID")
            continue
        if requests >= s.page_cap:
            c["left_for_next_night"] += 1
            continue
        place_id = store.find_place(gid) if store else None
        if blocked_id(gid, place_id, blocks):
            c["taken_down"] += 1
            res.lines.append(f"skip {gid}: taken down, never read again")
            continue

        if requests:
            sleep(wait)
        requests += 1
        wait = s.min_gap_s
        try:
            raw = reader.read(gid, place_url(gid))
        except ReaderStopped as e:
            res.state = "stopped_by_site"
            res.lines.append(f"STOP: the site pushed back on {gid} ({e}). The run ends here; nothing more is read.")
            return
        except (LookupError, ValueError, TimeoutError) as e:
            c["unreadable"] += 1
            wait = s.backoff_s
            res.lines.append(f"skip {gid}: page could not be read ({e})")
            continue
        c["pages_read"] += 1

        try:
            rec = shape(raw, now())
        except Refused as e:
            c["refused"] += 1
            res.lines.append(f"skip {gid}: {e}")
            continue
        if rec.google_place_id != gid:
            place_id = store.find_place(rec.google_place_id) if store else place_id
        if blocked(rec.google_place_id, place_id, rec.name, rec.lat, rec.lng, blocks):
            c["taken_down"] += 1
            res.lines.append(f"skip {gid}: matches a taken-down place, not revived")
            continue
        if store is not None and place_id is None:
            c["not_ours"] += 1
            res.lines.append(f"skip {gid}: not one of our places; this job never creates a place")
            continue

        rows = load_rows(rec, place_id or "<our place>", src_id)
        findings = scan_rows(rows)
        if findings:
            c["refused"] += 1
            res.lines.append(f"skip {gid}: personal data found in {', '.join(sorted({f['field'] for f in findings}))}")
            continue
        if rec.dropped:
            c["fields_dropped_for_privacy"] += len(rec.dropped)

        tables = Counter(r.table for r in rows)
        what = ", ".join(f"{n} {t}" for t, n in sorted(tables.items()))
        if dry_run:
            c["would_write"] += 1
            res.lines.append(f"would write {gid} -> {place_id or '<our place>'}: {what} "
                             "(facts stay in place_sources only; no shown value is changed)")
            continue
        try:
            store.write(place_id, rows)
        except StoppedByDatabase as e:
            if "taken down" in str(e):
                c["taken_down"] += 1
                res.lines.append(f"skip {gid}: the database refused it (taken down)")
                continue
            res.state = "skipped"
            res.lines.append(f"STOP: the database refused the write ({e}). Nothing more is read.")
            return
        c["written"] += 1
        res.lines.append(f"wrote {gid} -> {place_id}: {what}")
