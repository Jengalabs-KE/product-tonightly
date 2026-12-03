#!/usr/bin/env python3
"""Coverage scorecard: compare a hand-made list of one weekend with what the hub holds.

Standard library only (Python 3.11+). Reads the two CSV files it is given and prints; it opens no
database and no network connection. File formats and measures: ops/coverage/README.md.

    python3 ops/tools/coverage.py LIST.csv HUB.csv

Exit 0: a scorecard was printed. Exit 1: a file or a row is broken, so no scorecard was printed.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import difflib
import re
import statistics
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path

LIST_COLUMNS = ["id", "title", "venue", "date", "start_time", "announced_at", "status", "source_url", "notes"]
HUB_COLUMNS = ["hub_id", "title", "venue", "date", "start_time", "live_at", "true_id", "check"]

NAIROBI = dt.timezone(dt.timedelta(hours=3))  # a time written without an offset is Nairobi time
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
CLOCK = re.compile(r"(\d{1,2}):(\d{2})(?::00)?")
STAMP = re.compile(r"\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?")
SKIP_WORDS = {"the", "a", "an", "at", "in", "of", "and", "with", "nairobi"}
NO_MATCH = "none"

SAME_VENUE_SCORE = 0.6
OTHER_VENUE_SCORE = 0.8
MAX_DAYS_APART = 2  # a weekend; a wider gap is next week's edition, not a wrong date


@dataclass(frozen=True)
class Event:
    """One row of either file. `key` is `id` in the list and `hub_id` in the hub file."""

    key: str
    title: str
    venue: str
    date: dt.date
    start: dt.time | None
    stamp: dt.datetime | None  # announced_at (list) or live_at (hub)
    cancelled: bool = False
    true_id: str = ""
    check: str = ""


@dataclass
class Match:
    hub: Event
    true: Event
    duplicate: bool = False


# ---------------------------------------------------------------------------------------------
# reading
# ---------------------------------------------------------------------------------------------

def _date(v: str) -> dt.date:
    if not DATE.fullmatch(v):
        raise ValueError(f"date {v!r} must be YYYY-MM-DD")
    try:
        return dt.date.fromisoformat(v)
    except ValueError:
        raise ValueError(f"date {v!r} is not a real day") from None


def _clock(v: str) -> dt.time | None:
    if not v:
        return None
    m = CLOCK.fullmatch(v)
    if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
        raise ValueError(f"start_time {v!r} must be HH:MM (24-hour)")
    return dt.time(int(m.group(1)), int(m.group(2)))


def _stamp(column: str, v: str) -> dt.datetime | None:
    if not v:
        return None
    problem = f"{column} {v!r} must be YYYY-MM-DD HH:MM (Nairobi time, or with an offset)"
    if not STAMP.fullmatch(v):
        raise ValueError(problem)
    try:
        t = dt.datetime.fromisoformat(v)
    except ValueError:
        raise ValueError(problem) from None
    return t if t.tzinfo else t.replace(tzinfo=NAIROBI)


def _event(r: dict[str, str], hub: bool) -> Event:
    key_column = "hub_id" if hub else "id"
    for c in (key_column, "title", "date"):
        if not r[c]:
            raise ValueError(f"{c} is empty")
    if not words(r["title"]):
        raise ValueError(f"title {r['title']!r} has no words")
    stamp_column = "live_at" if hub else "announced_at"
    status = "" if hub else r["status"].lower()
    if status not in {"", "on", "cancelled"}:
        raise ValueError(f"status {r['status']!r} must be on, cancelled or empty")
    check = r["check"].lower() if hub else ""
    if check not in {"", "ok", "wrong"}:
        raise ValueError(f"check {r['check']!r} must be ok, wrong or empty")
    if not hub and r["id"].lower() == NO_MATCH:
        raise ValueError(f"id {r['id']!r} is reserved")
    true_id = r["true_id"] if hub else ""
    return Event(key=r[key_column], title=r["title"], venue=r["venue"], date=_date(r["date"]),
                 start=_clock(r["start_time"]), stamp=_stamp(stamp_column, r[stamp_column]),
                 cancelled=status == "cancelled",
                 true_id=NO_MATCH if true_id.lower() == NO_MATCH else true_id, check=check)


def read_events(path: Path, hub: bool) -> tuple[list[tuple[int, Event]], list[str]]:
    """The good rows with their line numbers, and one message per problem."""
    columns = HUB_COLUMNS if hub else LIST_COLUMNS
    events: list[tuple[int, Event]] = []
    errors: list[str] = []
    seen: dict[str, int] = {}
    line = 1
    try:
        with path.open(newline="", encoding="utf-8-sig") as f:
            reader = csv.reader(f, strict=True)
            header = [h.strip() for h in next(reader, [])]
            if header != columns:
                return [], [f"{path.name}:1: the first line must be exactly {','.join(columns)}"]
            line = reader.line_num + 1
            for cells in reader:
                at, line = line, reader.line_num + 1
                values = [c.strip() for c in cells]
                if not any(values):
                    continue
                if len(values) != len(columns):
                    errors.append(f"{path.name}:{at}: {len(values)} values, expected {len(columns)}")
                    continue
                if any("\n" in v or "\r" in v for v in values):
                    errors.append(f"{path.name}:{at}: a value runs over several lines (check the quote marks)")
                    continue
                try:
                    event = _event(dict(zip(columns, values)), hub)
                except ValueError as e:
                    errors.append(f"{path.name}:{at}: {e}")
                    continue
                if event.key in seen:
                    errors.append(f"{path.name}:{at}: id {event.key!r} is already used on line {seen[event.key]}")
                    continue
                seen[event.key] = at
                events.append((at, event))
    except OSError as e:
        errors.append(f"{path.name}: cannot be read ({e.strerror})")
    except UnicodeDecodeError:
        errors.append(f"{path.name}: is not UTF-8 text (save it as CSV UTF-8)")
    except csv.Error as e:
        errors.append(f"{path.name}:{line}: broken CSV ({e}); nothing from this line on was read")
    return events, errors


def load(list_path: Path, hub_path: Path) -> tuple[list[Event], list[Event], list[str]]:
    true_rows, errors = read_events(list_path, hub=False)
    hub_rows, hub_errors = read_events(hub_path, hub=True)
    errors += hub_errors
    if not errors:
        ids = {e.key for _, e in true_rows}
        errors += [f"{hub_path.name}:{at}: true_id {e.true_id!r} is not an id in {list_path.name}"
                   for at, e in hub_rows if e.true_id and e.true_id != NO_MATCH and e.true_id not in ids]
    return [e for _, e in true_rows], [e for _, e in hub_rows], errors


# ---------------------------------------------------------------------------------------------
# matching
# ---------------------------------------------------------------------------------------------

def words_in_order(text: str) -> list[str]:
    """Lower-case words without accents, punctuation or filler words, in the order written."""
    plain = unicodedata.normalize("NFKD", text.casefold())
    plain = "".join(c for c in plain if not unicodedata.combining(c)).replace("'", "").replace("’", "")
    every = re.findall(r"[^\W_]+", plain)
    return [w for w in every if w not in SKIP_WORDS] or every


def words(text: str) -> set[str]:
    return set(words_in_order(text))


def _near(a: str, b: str) -> bool:
    if a == b:
        return True
    if min(len(a), len(b)) < 5 or not (a.isalpha() and b.isalpha()):
        return False
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.85


def title_score(a: str, b: str) -> float:
    """Shared words over all words (0 to 1); a one-letter slip in a long word still counts."""
    left, right = words(a), words(b)
    free = sorted(right - left)
    shared = len(left & right)
    for w in sorted(left - right):
        found = next((x for x in free if _near(w, x)), None)
        if found:
            free.remove(found)
            shared += 1
    total = len(left) + len(right) - shared
    return shared / total if total else 0.0


def same_venue(a: str, b: str) -> bool | None:
    """None when either side is empty. 'Hall One' and 'Hall One Westlands' are the same, and so are
    'Alchemist' and 'Alchemist Bar' (a one-word name must be the first word of the longer one)."""
    first, second = words_in_order(a), words_in_order(b)
    if not first or not second:
        return None
    short, long = sorted((first, second), key=lambda w: len(set(w)))
    small, big = set(short), set(long)
    if small == big:
        return True
    return small <= big and (len(small) >= 2 or long[0] in small)


def looks_same(hub: Event, true: Event) -> bool:
    days = abs((hub.date - true.date).days)
    score = title_score(hub.title, true.title)
    venue = same_venue(hub.venue, true.venue)
    if venue:
        return days <= MAX_DAYS_APART and score >= SAME_VENUE_SCORE
    if days or score < OTHER_VENUE_SCORE:
        return False
    return venue is None or (hub.start is not None and hub.start == true.start)


def differences(hub: Event, true: Event) -> list[str]:
    """What the hub shows that the hand-made list says is not so. `check` ok on the hub row says the
    two venue names are one place; it clears nothing else."""
    out = []
    if true.cancelled:
        out.append("cancelled but still shown")
    if hub.date != true.date:
        out.append(f"date {hub.date.isoformat()}, list has {true.date.isoformat()}")
    if hub.start and true.start and hub.start != true.start:
        out.append(f"start {hub.start:%H:%M}, list has {true.start:%H:%M}")
    if hub.check != "ok" and same_venue(hub.venue, true.venue) is False:
        out.append(f"venue {hub.venue!r}, list has {true.venue!r}")
    return out


def match(true_events: list[Event], hub_events: list[Event]) -> tuple[list[Match], list[Event]]:
    """(matches, unmatched hub items). Each listed event has one first match; more are duplicates."""
    by_id = {t.key: t for t in true_events}
    matches: list[Match] = []
    taken: set[str] = set()
    done: set[str] = set()

    def add(h: Event, t: Event) -> None:
        matches.append(Match(h, t, duplicate=t.key in taken))
        taken.add(t.key)
        done.add(h.key)

    # 1. What a person set in true_id, the most accurate copy first.
    forced = [h for h in hub_events if h.true_id and h.true_id != NO_MATCH]
    for h in sorted(forced, key=lambda h: (len(differences(h, by_id[h.true_id])), h.key)):
        add(h, by_id[h.true_id])
    # 2. By title, venue and day: same day, then same venue, then closest title, then same start.
    free = [h for h in hub_events if not h.true_id]
    pairs = [(h, t) for h in free for t in true_events if looks_same(h, t)]
    pairs.sort(key=lambda p: (p[0].date != p[1].date, same_venue(p[0].venue, p[1].venue) is not True,
                              -title_score(p[0].title, p[1].title), p[0].start != p[1].start,
                              p[0].key, p[1].key))
    same_day = [(h, t) for h, t in pairs if h.date == t.date]
    for h, t in same_day:
        if h.key not in done and t.key not in taken:
            add(h, t)
    # 3. A second copy of an already matched event on the same day is a duplicate.
    for h, t in same_day:
        if h.key not in done:
            add(h, t)
    # 4. Last, a wrong day. After step 3, so a second Friday copy never stands in for Saturday.
    for h, t in pairs:
        if h.key not in done and t.key not in taken:
            add(h, t)
    return matches, [h for h in hub_events if h.key not in done]


# ---------------------------------------------------------------------------------------------
# measures
# ---------------------------------------------------------------------------------------------

@dataclass
class Scorecard:
    listed: int                     # events in the list
    cancelled: int                  # of those, cancelled (not part of share covered)
    covered: list[str]              # ids of events that went ahead and are in the hub
    missed: list[Event]
    hours: dict[str, float]         # id -> hours from announcement to live
    no_announced: list[str]         # covered ids with no announced_at
    no_live: list[str]              # covered ids with no live_at
    live_first: list[str]           # covered ids whose live_at is before announced_at
    matches: list[Match]
    hub_items: int
    judged: int
    wrong: dict[str, list[str]]     # hub_id -> why
    unjudged: list[Event]
    overruled: list[str]            # hub ids marked ok that the list says are wrong

    @property
    def went_ahead(self) -> int:
        return self.listed - self.cancelled

    @property
    def share_covered(self) -> float | None:
        return 100 * len(self.covered) / self.went_ahead if self.went_ahead else None

    @property
    def median_hours(self) -> float | None:
        return statistics.median(self.hours.values()) if self.hours else None

    @property
    def wrong_per_100(self) -> float | None:
        return 100 * len(self.wrong) / self.judged if self.judged else None


def score(true_events: list[Event], hub_events: list[Event]) -> Scorecard:
    matches, unmatched = match(true_events, hub_events)
    live: dict[str, list[dt.datetime]] = {}
    for m in matches:
        live.setdefault(m.true.key, [])
        if m.hub.stamp:
            live[m.true.key].append(m.hub.stamp)

    covered = [t for t in true_events if t.key in live and not t.cancelled]
    hours: dict[str, float] = {}
    no_announced, no_live, live_first = [], [], []
    for t in covered:
        if t.stamp is None:
            no_announced.append(t.key)
        if not live[t.key]:
            no_live.append(t.key)
        if t.stamp is None or not live[t.key]:
            continue
        gap = (min(live[t.key]) - t.stamp).total_seconds() / 3600
        if gap < 0:
            live_first.append(t.key)
        else:
            hours[t.key] = gap

    wrong: dict[str, list[str]] = {}
    overruled = []
    for m in matches:
        why = differences(m.hub, m.true)
        if m.duplicate:
            why.append(f"second copy of {m.true.key}")
        if why and m.hub.check == "ok":
            overruled.append(m.hub.key)
        if m.hub.check == "wrong":
            why.append("marked wrong by the checker")
        if why:
            wrong[m.hub.key] = why
    unjudged = []
    for h in unmatched:
        if h.check == "wrong":
            wrong[h.key] = ["marked wrong by the checker"]
        elif not h.check:
            unjudged.append(h)

    return Scorecard(
        listed=len(true_events), cancelled=sum(t.cancelled for t in true_events),
        covered=[t.key for t in covered],
        missed=[t for t in true_events if t.key not in live and not t.cancelled],
        hours=hours, no_announced=no_announced, no_live=no_live, live_first=live_first,
        matches=matches, hub_items=len(hub_events), judged=len(hub_events) - len(unjudged),
        wrong=wrong, unjudged=unjudged, overruled=overruled)


# ---------------------------------------------------------------------------------------------
# printing
# ---------------------------------------------------------------------------------------------

def report(s: Scorecard, true_events: list[Event], hub_events: list[Event]) -> str:
    days = sorted(t.date for t in true_events)
    span = f"{days[0].isoformat()} to {days[-1].isoformat()}" if days else "no dates"
    lines = [f"Coverage scorecard ({span})",
             f"List: {s.listed} event(s), {s.cancelled} cancelled. Hub: {s.hub_items} item(s).", ""]

    if s.share_covered is None:
        lines.append("Share covered:          not measurable (the list has no event that went ahead)")
    else:
        lines.append(f"Share covered:          {s.share_covered:.1f}% ({len(s.covered)} of {s.went_ahead})")

    if s.median_hours is None:
        lines.append("Hours to live (median): not measurable (no covered event has both times in order)")
    else:
        mean = statistics.fmean(s.hours.values())
        lines.append(f"Hours to live (median): {s.median_hours:.1f} (mean {mean:.1f}, slowest "
                     f"{max(s.hours.values()):.1f}; measured on {len(s.hours)} of {len(s.covered)} covered)")

    if s.wrong_per_100 is None:
        lines.append("Wrong items per 100:    not measurable (no hub item could be judged)")
    else:
        lines.append(f"Wrong items per 100:    {s.wrong_per_100:.1f} ({len(s.wrong)} wrong of {s.judged} judged)")

    if s.unjudged:
        lines.append(f"PROVISIONAL: {len(s.unjudged)} hub item(s) not judged yet. Check each one and set check "
                     "to ok or wrong.")

    def section(title: str, rows: list[str]) -> None:
        if rows:
            lines.extend(["", title] + [f"  {r}" for r in rows])

    title_of = {h.key: h.title for h in hub_events}
    section("Missed (in the list, not in the hub):", [f"{t.key}  {t.title}" for t in s.missed])
    section("Wrong hub items:", [f"{k}  {title_of[k]}: {'; '.join(why)}" for k, why in sorted(s.wrong.items())])
    section("Not judged (in the hub, not in the list):", [f"{h.key}  {h.title}" for h in s.unjudged])
    section("Matched (read these; set true_id to correct one):",
            [f"{m.hub.key} = {m.true.key}  {m.hub.title}  /  {m.true.title}"
             for m in sorted(s.matches, key=lambda m: m.hub.key)])
    notes = []
    if s.no_announced:
        notes.append(f"No announced_at, left out of hours: {', '.join(s.no_announced)}")
    if s.no_live:
        notes.append(f"No live_at, left out of hours: {', '.join(s.no_live)}")
    if s.live_first:
        notes.append(f"Live before announced_at, left out of hours (check the times): {', '.join(s.live_first)}")
    if s.overruled:
        notes.append(f"Marked ok but still counted wrong (the list decides): {', '.join(sorted(s.overruled))}")
    section("Notes:", notes)
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("true_list", type=Path, metavar="LIST.csv", help="the hand-made list of the weekend")
    ap.add_argument("hub", type=Path, metavar="HUB.csv", help="what the hub shows for the same weekend")
    a = ap.parse_args(argv)
    true_events, hub_events, errors = load(a.true_list, a.hub)
    if errors:
        for e in errors:
            print(e)
        print(f"No scorecard: fix {len(errors)} problem(s) first, so that no row is left out unseen.")
        return 1
    print(report(score(true_events, hub_events), true_events, hub_events))
    return 0


if __name__ == "__main__":
    sys.exit(main())
