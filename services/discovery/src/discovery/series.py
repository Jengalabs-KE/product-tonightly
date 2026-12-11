"""Series and sessions (pex13): weekly nights become one series, multi-day festivals get one session a day.

Both are worked out from the live listings the writer made (never from the sightings), so a date or
title staff corrected in the console is what counts. Listings someone else made, hidden or removed
ones and ones under a takedown are left alone.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

LOOKBACK = timedelta(days=60)  # past nights still read, so next week's night finds its series
MAX_BREAK_DAYS = 21            # up to two weeks skipped and it is still the same run
SAME_SLOT_MINUTES = 120        # start times further apart than this are different nights
MAX_FESTIVAL_DAYS = 14         # longer than this is a season or an exhibition, not a festival
OVERNIGHT_ENDS = time(6, 0)    # an end before this belongs to the evening before

_MONTHS = (r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|"
           r"oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)")
_DAY = r"\d{1,2}(?:st|nd|rd|th)?"
# What changes from one week's title to the next: the date and the edition number.
_PER_NIGHT = re.compile(
    rf"\b{_DAY}\s+{_MONTHS}\b|\b{_MONTHS}\s+{_DAY}\b|\b\d{{1,2}}[/.]\d{{1,2}}(?:[/.]\d{{2,4}})?\b|\b20\d\d\b|"
    r"(?:#|\b(?:vol|no|ep|week|edition)\b\.?)\s*\d+|\b\d+(?:st|nd|rd|th)(?:\s+edition)?\b",
    re.IGNORECASE)
_FESTIVAL = re.compile(r"(?:festival|\bfest|oktoberfest|fiesta)\b", re.IGNORECASE)
_BYDAY = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")


def series_title(title: str) -> str:
    """The title without what belongs to one night."""
    out = _PER_NIGHT.sub(" ", title)
    out = re.sub(r"\(\s*\)|\[\s*\]", " ", out)
    out = " ".join(out.split())
    return out.strip(" -–—|:,@")


def title_key(title: str) -> str:
    plain = unicodedata.normalize("NFKD", series_title(title)).encode("ascii", "ignore").decode().lower()
    return " ".join(re.findall(r"[a-z0-9]+", plain))


def festival_sessions(title: str, subcategories: list[str], start: datetime,
                      end: datetime | None) -> list[tuple[datetime, datetime | None]]:
    """One (start, end) per day of a multi-day festival, in the listing's local time; else nothing."""
    if end is None or not (_FESTIVAL.search(title) or any(_FESTIVAL.search(s) for s in subcategories)):
        return []
    opens, closes = start.time(), end.time()
    last = end.date()
    date_only = opens == time(0) and closes == time(0)
    if not date_only and closes < OVERNIGHT_ENDS:
        last -= timedelta(days=1)  # the last night runs past midnight
    days = (last - start.date()).days + 1
    if not 2 <= days <= MAX_FESTIVAL_DAYS:
        return []
    out: list[tuple[datetime, datetime | None]] = []
    for n in range(days):
        day = start.date() + timedelta(days=n)
        ends = None
        if not date_only:
            if closes > opens:
                ends = datetime.combine(day, closes, start.tzinfo)
            elif closes < OVERNIGHT_ENDS:
                ends = datetime.combine(day + timedelta(days=1), closes, start.tzinfo)
        out.append((datetime.combine(day, opens, start.tzinfo), ends))
    return out


@dataclass
class Night:
    event_id: str
    title: str
    start: datetime  # local
    end: datetime | None
    subcategories: list[str]
    place_id: str | None
    venue_text: str | None
    organiser: str | None
    series_id: str | None
    status: str
    item_ids: list[str] = field(default_factory=list)
    linked_before: bool = False  # the writer linked it once: if the link is gone, a person removed it


def weekly_runs(nights: list[Night]) -> list[list[Night]]:
    """Nights of one title and venue, split into runs: same weekday, about the same time, no long break."""
    slots: dict[int, list[Night]] = {}
    for n in nights:
        slots.setdefault(n.start.weekday(), []).append(n)
    runs: list[list[Night]] = []
    for same_day in slots.values():
        by_clock = sorted(same_day, key=lambda n: (n.start.hour * 60 + n.start.minute, n.start, n.event_id))
        clusters: list[list[Night]] = []
        previous = None
        for n in by_clock:
            minutes = n.start.hour * 60 + n.start.minute
            if previous is None or minutes - previous > SAME_SLOT_MINUTES:
                clusters.append([])
            clusters[-1].append(n)
            previous = minutes
        for cluster in clusters:
            last: date | None = None
            for n in sorted(cluster, key=lambda n: (n.start, n.event_id)):
                if last is None or (n.start.date() - last).days > MAX_BREAK_DAYS:
                    runs.append([])
                runs[-1].append(n)
                last = n.start.date()
    return runs


def is_weekly(nights: list[Night]) -> bool:
    """At least two nights exactly a week apart."""
    days = {n.start.date() for n in nights}
    return any(d + timedelta(days=7) in days for d in days)


@dataclass
class SeriesChanges:
    series_created: int = 0
    nights_linked: int = 0
    sessions_written: int = 0


def sync_series(db: Any, city_id: str, now: datetime, held: Callable[[str], bool],
                history: Callable[[str, str, dict[str, Any]], None]) -> SeriesChanges:
    out = SeriesChanges()
    nights = _read_nights(db, city_id, now)
    _link_weekly(db, city_id, nights, held, history, out)
    _write_sessions(db, nights, held, out)
    return out


def _local(value: str | None, zone: ZoneInfo) -> datetime | None:
    return datetime.fromisoformat(value).astimezone(zone) if value else None


def _read_nights(db: Any, city_id: str, now: datetime) -> dict[str, Night]:
    rows = db.execute(
        """select e.id, e.title, e.subcategories, e.starts_at, e.ends_at, e.time_zone, e.place_id, e.venue_text,
                  e.organiser_name, e.series_id, e.status, i.id as item_id,
                  exists (select 1 from discovery_history h where h.item_id = i.id and h.action = 'series') as linked_before
             from events e join discovery_items i
               on i.listing_table = 'events' and i.listing_id = e.id and i.listing_role = 'created'
            where e.city_id = ? and e.listing_status = 'live' and e.status <> 'expected' and e.starts_at >= ?
            order by e.starts_at, e.id""",
        (city_id, (now - LOOKBACK).isoformat())).fetchall()
    nights: dict[str, Night] = {}
    for r in rows:
        eid = str(r["id"])
        night = nights.get(eid)
        if night is None:
            zone = ZoneInfo(r["time_zone"])
            night = nights[eid] = Night(
                event_id=eid, title=r["title"], start=_local(r["starts_at"], zone), end=_local(r["ends_at"], zone),
                subcategories=list(r["subcategories"] or []),
                place_id=str(r["place_id"]) if r["place_id"] else None, venue_text=r["venue_text"],
                organiser=r["organiser_name"], series_id=str(r["series_id"]) if r["series_id"] else None,
                status=r["status"])
        night.item_ids.append(r["item_id"])
        night.linked_before = night.linked_before or bool(r["linked_before"])
    return nights


def _link_weekly(db: Any, city_id: str, nights: dict[str, Night], held: Callable[[str], bool],
                 history: Callable[[str, str, dict[str, Any]], None], out: SeriesChanges) -> None:
    groups: dict[tuple[str, str], list[Night]] = {}
    for n in nights.values():
        venue = n.place_id or title_key(n.venue_text or "")
        key = title_key(n.title)
        if key and venue:
            groups.setdefault((key, venue), []).append(n)
    for (key, _venue), group in groups.items():
        for run in weekly_runs(group):
            todo = [n for n in run if n.series_id is None and not n.linked_before]
            if not todo:
                continue
            todo = [n for n in todo if not held(n.event_id)]
            if not todo:
                continue
            first = run[0]
            rule = f"FREQ=WEEKLY;BYDAY={_BYDAY[first.start.weekday()]}"
            sid = _known_series(db, city_id, rule, key, first, run, group)
            if sid is None:
                if not is_weekly(todo):
                    continue
                organisers = {n.organiser for n in todo}
                sid = str(db.execute(
                    """insert into event_series (city_id, title, organiser_name, usual_place_id, recurrence_rule,
                                               made_by_discovery)
                       values (?, ?, ?, ?, ?, true) returning id""",
                    (city_id, series_title(first.title) or first.title,
                     organisers.pop() if len(organisers) == 1 else None, first.place_id, rule)).fetchone()[0])
                out.series_created += 1
            for n in todo:
                db.execute("update events set series_id = ? where id = ? and series_id is null", (sid, n.event_id))
                n.series_id = sid
                for item_id in n.item_ids:
                    history(item_id, "series", {"series_id": sid, "listing_id": n.event_id})
                out.nights_linked += 1


def _known_series(db: Any, city_id: str, rule: str, key: str, first: Night, run: list[Night],
                  group: list[Night]) -> str | None:
    """The series this run belongs to: one its nights (or this slot's other nights) have, or a stored one."""
    for nights in (run, [n for n in group if n.start.weekday() == first.start.weekday()]):
        found = Counter(n.series_id for n in nights if n.series_id)
        if found:
            return min(found, key=lambda s: (-found[s], s))
    if first.place_id is None:
        return None  # a stored series says nothing about a venue known only by name
    for r in db.execute(
            """select id, title from event_series where city_id = ? and usual_place_id = ? and recurrence_rule = ?
                order by created_at, id""", (city_id, first.place_id, rule)).fetchall():
        if title_key(r["title"]) == key:
            return str(r["id"])
    return None


def _write_sessions(db: Any, nights: dict[str, Night], held: Callable[[str], bool], out: SeriesChanges) -> None:
    if not nights:
        return
    marks = ", ".join("?" * len(nights))
    have: dict[str, list[tuple[datetime, datetime | None, bool]]] = {}
    for r in db.execute(
            f"select event_id, starts_at, ends_at, made_by_discovery from event_sessions where event_id in ({marks})",
            tuple(nights)).fetchall():
        have.setdefault(str(r["event_id"]), []).append(
            (datetime.fromisoformat(r["starts_at"]),
             datetime.fromisoformat(r["ends_at"]) if r["ends_at"] else None, bool(r["made_by_discovery"])))
    for eid, n in nights.items():
        old = have.get(eid, [])
        if not all(ours for _, _, ours in old):
            continue  # a session a person entered: the programme is theirs, not ours to replace
        want = festival_sessions(n.title, n.subcategories, n.start, n.end)
        if len(old) == len(want) and {(s, e) for s, e, _ in old} == set(want):
            continue
        if held(eid):
            continue
        db.execute("delete from event_sessions where event_id = ? and made_by_discovery", (eid,))
        for starts, ends in want:
            db.execute("""insert into event_sessions (event_id, starts_at, ends_at, made_by_discovery)
                          values (?, ?, ?, true)""",
                       (eid, starts.isoformat(), ends.isoformat() if ends else None))
        out.sessions_written += len(want)
