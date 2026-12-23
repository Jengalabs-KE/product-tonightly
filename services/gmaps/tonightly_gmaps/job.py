"""The job: gate, kill switch, takedowns, slow reading, matching, load. In that order, always.

1. Clearance record (clearance.py). Not allowed: stop. No request, no browser, no database.
2. A reader, and a place to remember the night's count (state.py). Met a wall today: stop.
3. Kill switch: the `google_maps_web` row in public.sources. Paused or opted out: skipped, not an
   error. No request, no write.
4. robots.txt, read now. Unreadable, or refusing place pages or searches: nothing is opened.
5. Per place of ours, most viewed first, one page at a time, `min_gap_s` apart (never under 15 s), at
   most `page_cap` pages a night, searches included. The kill switch, the takedown list and the
   opt-outs are read again before each page and before each write. Paused: the run ends there.
   skip a taken-down or opted-out place before asking anything; search by name and area (or open the
   page matched last time); stop the whole run on a wall (401, 403, 429, CAPTCHA, consent or login);
   take the page only if the loader's rules say it is this place (else: a list for a person, nothing
   stored); shape; scan for personal data; check all three again; write (or, in a dry run,
   say what it would write).
"""

from __future__ import annotations

import time
from collections import Counter
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path

from . import clearance, match, parse
from ._reuse import categories, link_hits
from ._reuse import match as loader
from .load import Source, StoppedByDatabase, Store, load_rows, scan_rows
from .reader import USER_AGENT, PlaceReader, ReaderStopped, ReadFailed, may_open
from .record import Refused, page_url, search_url, shape
from .state import Locked, State
from .takedown import Block, blocked, blocked_id, name_key

MIN_GAP_FLOOR_S = 15.0
PAGE_CAP_CEILING = 50
MAX_FAILS_IN_A_ROW = 3  # the pages have probably changed: stop asking


@dataclass(frozen=True)
class Settings:
    min_gap_s: float = 15.0  # seconds between two pages
    page_cap: int = 40  # pages a night
    backoff_s: float = 600.0  # after a page that could not be read; doubles each time in a row

    def safe(self) -> Settings:
        return Settings(max(self.min_gap_s, MIN_GAP_FLOOR_S), max(0, min(self.page_cap, PAGE_CAP_CEILING)),
                        max(self.backoff_s, MIN_GAP_FLOOR_S))


@dataclass
class Result:
    state: str  # stopped | skipped | done | stopped_by_site
    lines: list[str] = field(default_factory=list)
    counts: Counter = field(default_factory=Counter)


NOTHING_DONE = "No request was made, no browser was started, nothing was written."
COUNTS = ("pages_asked", "pages_read", "matched", "with_hours", "with_rating")


def run(
    targets: list[match.Target] | None,
    *,
    reader: PlaceReader | None,
    store_factory: Callable[[], Store] | None,
    state_factory: Callable[[], State],
    clearance_path: Path | str | None = None,
    today: date | None = None,
    dry_run: bool = False,
    settings: Settings = Settings(),  # noqa: B008 (frozen)
    sleep: Callable[[float], None] | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Result:
    """`targets=None` takes our going-out places from the database, most viewed first."""
    # 1. The gate, before anything else.
    verdict = clearance.check(clearance_path, today)
    if not verdict.allowed:
        res = Result("stopped", [f"STOP: Google Maps pages are {verdict.summary()}."])
        res.lines += [f"  - {r}" for r in verdict.reasons]
        res.lines.append(NOTHING_DONE)
        return res

    # 2. A reader.
    if reader is None:
        return Result("stopped", ["STOP: no reader.", NOTHING_DONE])

    s = settings.safe()
    res = Result("done", [f"Clearance: {verdict.summary()}. Reader: {reader.name}. "
                          f"Pages: at most {s.page_cap} a night, {s.min_gap_s:g} s or more apart."])

    # 3. The kill switch.
    store: Store | None = None
    state: State | None = None
    try:
        blocks: list[Block] = []
        optouts: list[tuple[str, str]] = []
        if store_factory is None:
            if not dry_run or targets is None:
                return Result("stopped", ["STOP: no database. Without one only a dry run of a targets file runs.",
                                          NOTHING_DONE])
            res.lines.append("Dry run without a database: kill switch, takedown list and opt-outs are not read.")
        else:
            store = store_factory()
            src = store.source()
            if src is None:
                return Result("stopped", ["STOP: no google_maps_web row in public.sources "
                                          "(apply migration 20261212700000).", NOTHING_DONE])
            why = _off(src)
            if why:
                return Result("skipped", [f"SKIPPED: source google_maps_web is {why}. "
                                          "Switching it on is Nilay's decision.", NOTHING_DONE])
            blocks, optouts = store.blocks(), store.optouts()
            if targets is None:
                targets = store.targets()
            targets = store.with_handles(targets)
        src_id = src.id if store is not None else "<google_maps_web source>"

        try:
            state = state_factory()
        except Locked:
            return Result("skipped", ["SKIPPED: another run is reading. One page at a time.", NOTHING_DONE])
        if state.walled_today:
            return Result("stopped", ["STOP: a wall was met earlier today. Nothing more is asked until tomorrow.",
                                      NOTHING_DONE])
        if state.pages_today >= s.page_cap:
            return Result("done", [f"Done: tonight's {s.page_cap} pages are already used. Nothing was asked."])

        walk = _Walk(reader, store, state, targets or [], src_id, blocks, optouts, s, dry_run,
                     sleep or time.sleep, now, res)
        walk.run()
    finally:
        if state is not None:
            state.close()
        if store is not None:
            store.close()
        reader.close()

    c = res.counts
    background = getattr(reader, "background_disallowed", 0)
    if background:
        res.lines.append(f"The pages' own scripts made {background} requests to paths robots.txt refuses a crawler.")
    res.lines.append("Counts: " + ", ".join(f"{k.replace('_', ' ')} {c[k]}" for k in COUNTS) + ".")
    res.lines.append("Done: " + (", ".join(f"{k} {v}" for k, v in sorted(c.items()) if k not in COUNTS)
                                 or "nothing else") + ".")
    return res


def _off(src: Source | None) -> str | None:
    """Why the source may not be read now, or None when it may."""
    if src is None:
        return "gone from public.sources"
    if src.opted_out:
        return "opted out"
    return "paused (kill switch)" if src.paused else None


class _NoRoom(Exception):
    """Tonight's pages are used up."""


class _SwitchedOff(Exception):
    """The source was paused, opted out or removed while we ran."""


class _TakenDown(Exception):
    """This place, or the page found for it, is taken down or opted out."""


class _Walk:
    def __init__(self, reader, store, state, targets, src_id, blocks, optouts, s: Settings, dry_run,
                 sleep, now, res: Result) -> None:
        self.reader, self.store, self.state, self.src_id = reader, store, state, src_id
        self.targets, self.blocks, self.optouts = targets, blocks, optouts
        self.s, self.dry_run, self.sleep, self.now, self.res = s, dry_run, sleep, now, res
        self.robots = None
        self.fails = 0

    def say(self, line: str) -> None:
        self.res.lines.append(line)

    def run(self) -> None:
        if not self._robots():
            return
        queue = sorted(self.targets, key=self._turn)
        for i, target in enumerate(queue):
            if not self.state.due(target.place_id):
                self.res.counts["not_due_yet"] += 1
                continue
            if self.state.pages_today >= self.s.page_cap:
                self.res.counts["left_for_next_night"] += sum(self.state.due(t.place_id) for t in queue[i:])
                return
            try:
                self._place(target)
            except _NoRoom:
                self.res.counts["left_for_next_night"] += 1
            except _TakenDown:
                self._taken_down(target)
            except ReaderStopped as e:
                self.state.met_a_wall()
                self.res.state = "stopped_by_site"
                self.say(f"STOP: the site pushed back at {target.name!r} ({e}). The run ends here; "
                         "nothing more is asked today.")
                return
            except ReadFailed as e:
                self.res.counts["unreadable"] += 1
                self.fails += 1
                self._remember(target, "unreadable")
                self.say(f"skip {target.name!r}: page could not be read ({e})")
                if self.fails >= MAX_FAILS_IN_A_ROW:
                    self.say(f"STOP: {self.fails} pages in a row could not be read. A person should look.")
                    return
            except _SwitchedOff as e:
                self.res.state = "skipped"
                self.say(f"STOP: source google_maps_web is {e}, changed during this run. Nothing more is asked "
                         "or written.")
                return
            except StoppedByDatabase as e:
                self.res.state = "skipped"
                self.say(f"STOP: the database refused the write ({e}). Nothing more is read.")
                return

    def _turn(self, t: match.Target) -> tuple[int, int, int]:
        """Places people look at are refreshed first; then places never tried, most viewed first;
        then the rest, oldest first. Ties keep the order given."""
        tried = self.state.last_tried(t.place_id)
        if tried is None:
            return (1, -t.views, 0)
        on, outcome = tried
        return (0 if outcome == "matched" and t.views else 2, -t.views, on.toordinal())

    def _robots(self) -> bool:
        try:
            self.robots = self.reader.robots()
        except ReaderStopped as e:
            self.state.met_a_wall()
            self.res.state = "stopped_by_site"
            self.say(f"STOP: the site pushed back ({e}). No page was asked for.")
            return False
        except ReadFailed as e:
            self.res.state = "stopped"
            self.say(f"STOP: {e}. Without robots.txt no page is opened.")
            return False
        samples = ("https://www.google.com/maps/search/a", "https://www.google.com/maps/place/a")
        if not all(self.robots.can_fetch(USER_AGENT, u) for u in samples):
            self.res.state = "stopped"
            self.say("STOP: robots.txt no longer allows /maps/search/ and /maps/place/. No page is opened.")
            return False
        return True

    def _check_now(self, target: match.Target, page: dict | None = None) -> None:
        """Before every page and every write: the kill switch, the takedown list and the opt-outs as
        they are now, not as they were when the run began (plan/03 11.5)."""
        if self.store is not None:
            why = _off(self.store.source())
            if why:
                raise _SwitchedOff(why)
            self.blocks, self.optouts = self.store.blocks(), self.store.optouts()
        self._check(target, page)

    def _fetch(self, url: str, target: match.Target, found: dict | None = None) -> tuple[str, parse.Node]:
        if self.state.pages_today >= self.s.page_cap:
            raise _NoRoom
        if not may_open(url) or not self.robots.can_fetch(USER_AGENT, url):
            raise ReadFailed("robots.txt does not allow this address")
        # Before every page, the first one too: two runs close together still keep the gap.
        self.sleep(self.s.backoff_s * 2 ** (self.fails - 1) if self.fails else self.s.min_gap_s)
        self._check_now(target, found)  # after the wait, so nothing can change in between
        self.state.asked_one_page()
        self.res.counts["pages_asked"] += 1
        page = self.reader.read(url)
        root = parse.tree(page.html)
        wall = parse.wall_in_url(page.url) or parse.wall_in_page(root)
        if wall:
            raise ReaderStopped(wall)
        self.res.counts["pages_read"] += 1
        return page.url, root

    def _remember(self, target: match.Target, outcome: str) -> None:
        if not self.dry_run:  # a dry run must not make the next real run skip a place
            self.state.tried(target.place_id, outcome)

    def _unsure(self, target: match.Target, reason: str, **seen) -> None:
        self.res.counts["unsure"] += 1
        self.state.for_a_person(target.place_id, target.name, reason, **seen)
        self._remember(target, "unsure")
        self.say(f"unsure {target.name!r}: {reason}. On the list for a person; nothing stored.")

    def _not_found(self, target: match.Target, why: str) -> None:
        self.res.counts["not_found"] += 1
        self._remember(target, "not_found")
        self.say(f"not found {target.name!r}: {why}")

    def _taken_down(self, target: match.Target) -> None:
        self.res.counts["taken_down"] += 1
        self.say(f"skip {target.name!r}: taken down or opted out. Nothing stored")

    def _check(self, target: match.Target, page: dict | None = None) -> None:
        """Raises _TakenDown when a takedown or an opt-out names our place or, once we know it, the
        page found for it (`page`: name, place_id, url, lat, lng, website)."""
        page = page or {}
        listed = any(blocked_id(i, target.place_id, self.blocks) for i in _ids(target, page))
        listed = listed or blocked("", None, target.name, target.lat, target.lng, self.blocks)
        listed = listed or blocked("", None, page.get("name"), page.get("lat"), page.get("lng"), self.blocks)
        if not listed and not opted_out(target, self.optouts, page):
            return
        if page:
            # Only the page may be named, not our place: without this it would be read again every night.
            self._remember(target, "refused")
        raise _TakenDown

    def _page_for(self, target: match.Target) -> tuple[str, parse.Node] | None:
        """The place page to judge: the one matched last time, or one found by searching."""
        tried = self.state.last_tried(target.place_id)
        stored = page_url(target.url)
        if stored and not (tried and tried[1] != "matched"):
            return self._fetch(stored, target)
        url, root = self._fetch(search_url(target.name, target.area, target.city, target.lat, target.lng), target)
        if page_url(url):
            return url, root  # one clear result: the search went straight to its page
        results = parse.search_results(root)
        if not results:
            if parse.says_no_result(root):
                self.fails = 0
                return self._not_found(target, "the search found nothing")
            raise ReadFailed("no results and no place on the search page")
        choice = match.choose(target, results)
        if choice.action == "none":
            self.fails = 0
            return self._not_found(target, choice.reason)
        self._check(target, asdict(choice.found))  # before its page is asked for
        if choice.action == "unsure":
            self.fails = 0
            return self._unsure(target, choice.reason, seen_name=choice.found.name, url=choice.found.url,
                                score=choice.score)
        url, root = self._fetch(choice.found.url, target, asdict(choice.found))
        if not page_url(url):
            raise ReadFailed("the result did not open a place page")
        return url, root

    def _neighbours(self, target: match.Target) -> list[match.Target]:
        if self.store is not None:
            return self.store.nearby(target)
        return [t for t in self.targets if target.distance(t.lat, t.lng) <= loader.NEAR_LARGE_M]

    def _place(self, target: match.Target) -> None:
        # Takedowns and opt-outs first: nothing is asked about such a place.
        self._check(target)

        got = self._page_for(target)
        if got is None:
            return
        url, root = got
        facts = parse.place(root, url)
        if facts is None:
            raise ReadFailed("the page holds no place name")
        self.fails = 0
        self._check(target, facts)  # before anything of the page is kept, the unsure list too
        seen = {"seen_name": facts["name"], "url": facts["url"]}
        if facts["lat"] is None or facts["place_id"] is None:
            return self._unsure(target, "the page gives no pin or no ID", **seen)
        category = categories.classify(facts["category"])[0] if facts["category"] else "other"
        decision = match.decide(facts, category, target, self._neighbours(target))
        if decision.action == "new":
            return self._not_found(target, "the page is a different place")
        if decision.action != "same":
            return self._unsure(target, decision.reason, score=decision.score, **seen)

        gid = facts["place_id"]
        other = self.store.find_place(gid) if self.store else None
        if other is not None and other != target.place_id:
            return self._unsure(target, "this Google page is already linked to another of our places", **seen)
        try:
            rec = shape(facts, self.now())
        except Refused as e:
            self.res.counts["refused"] += 1
            self._remember(target, "refused")
            self.say(f"skip {target.name!r}: {e}")
            return
        rows = load_rows(rec, target.place_id, self.src_id)
        findings = scan_rows(rows)
        if findings:
            self.res.counts["refused"] += 1
            self._remember(target, "refused")
            self.say(f"skip {target.name!r}: personal data found in {', '.join(sorted({f['field'] for f in findings}))}")
            return
        self.res.counts["fields_dropped_for_privacy"] += len(rec.dropped)

        self._check_now(target, facts)  # the last thing before the write
        tables = Counter(r.table for r in rows)
        what = ", ".join(f"{n} {t}" for t, n in sorted(tables.items()))
        got_values = (f"hours for {len(rec.hours or {})} days, rating {rec.rating}, count {rec.rating_count}, "
                      f"price band {rec.price_band}, status {rec.status or 'not said'}")
        if self.dry_run:
            self.res.counts["would_write"] += 1
            line = f"would write {target.name!r}: {got_values}. {what}; no shown value is changed"
        else:
            try:
                self.store.write(target.place_id, rows)
            except StoppedByDatabase as e:
                if "taken down" not in str(e):
                    raise
                return self._taken_down(target)
            self.res.counts["written"] += 1
            line = f"wrote {target.name!r}: {got_values}. {what}"
        self.res.counts["matched"] += 1
        self.res.counts["with_hours"] += bool(rec.hours)
        self.res.counts["with_rating"] += rec.rating is not None
        self._remember(target, "matched")
        self.say(line)


def _ids(target: match.Target, page: dict) -> list[str]:
    """Every outside ID of our place and of the page found for it."""
    ids = [*target.external_ids, *parse.link_ids(target.url), page.get("place_id") or page.get("google_place_id"),
           *parse.link_ids(page.get("url"))]
    return [i for i in ids if i] or [""]


def opted_out(target: match.Target, optouts: list[tuple[str, str]], page: dict | None = None) -> bool:
    """The vendor importer's test (`_opted_out` there): an opt-out names a venue (by name, our ID or an
    outside ID), or a domain, address or handle in its website or Instagram. Both our place and the page
    found for it are looked at. Links are compared by the one shared rule (discovery/optout_link.py).
    A handle may be written with or without its "@"."""
    page = page or {}
    texts = (target.website, target.instagram, page.get("website"))
    ids = {i.lower() for i in (target.place_id, *_ids(target, page)) if i}
    names = {name_key(target.name), name_key(page.get("name"))} - {""}
    for pattern, scope in optouts:
        pattern = pattern.strip().lower()
        if scope == "venue":
            if pattern in ids or name_key(pattern) in names:
                return True
            continue
        if scope == "handle":
            pattern = pattern.lstrip("@")
        if any(link_hits(scope, pattern, t) for t in texts):
            return True
    return False
