"""How many events we can show for the next 14 days, by area and by source (plan/19 item 2.6, P2 check).

Counts only, never titles or names. The window is today plus the next 13 days in the city's time zone
(Africa/Nairobi): from now until midnight at the start of day 15. An event counts when it is live, starts
inside the window, and is not cancelled, postponed or removed. Every city area is listed, with 0 when it
has none; events with no area are counted under "no area". An event from two sources counts once in
each source's row, so the source rows may add up to more than the total.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Iterable
from zoneinfo import ZoneInfo

from .models import Event, EventStatus

NO_AREA = "no area"
NOT_SHOWN = {EventStatus.CANCELLED, EventStatus.POSTPONED, EventStatus.REMOVED}


@dataclass
class Coverage:
    start: datetime
    end: datetime  # exclusive
    total: int = 0
    by_area: dict[str, int] = field(default_factory=dict)
    by_source: dict[str, int] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {"from": self.start.isoformat(), "until": self.end.isoformat(), "total": self.total,
                "by_area": self.by_area, "by_source": self.by_source}


def window(now: datetime, tz: ZoneInfo, days: int = 14) -> tuple[datetime, datetime]:
    """(now, end): end is local midnight at the start of the day after the last counted day."""
    local = now.astimezone(tz)
    last = local.date() + timedelta(days=days)
    return local, datetime(last.year, last.month, last.day, tzinfo=tz)


def count_events(events: Iterable[Event], now: datetime, tz: ZoneInfo, areas: Iterable[str],
                 days: int = 14) -> Coverage:
    """Pure count over events already known to be live. No database, no network."""
    start, end = window(now, tz, days)
    cov = Coverage(start=start, end=end, by_area={a: 0 for a in areas})
    cov.by_area[NO_AREA] = 0
    for ev in events:
        if ev.start is None or ev.status in NOT_SHOWN:
            continue
        s = ev.start if ev.start.tzinfo else ev.start.replace(tzinfo=tz)
        if not (start <= s < end):
            continue
        cov.total += 1
        area = (ev.area or "").strip() or NO_AREA
        cov.by_area[area] = cov.by_area.get(area, 0) + 1
        for src in sorted({link.source for link in ev.sources}) or ["(unknown)"]:
            cov.by_source[src] = cov.by_source.get(src, 0) + 1
    cov.by_source = dict(sorted(cov.by_source.items(), key=lambda kv: (-kv[1], kv[0])))
    return cov


NO_SOURCE_ROW = "(no source row)"


def _as_dt(value: Any, tz: ZoneInfo) -> datetime | None:
    if value is None:
        return None
    dt = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=tz)


def count_rows(rows: Iterable[dict[str, Any]], now: datetime, tz: ZoneInfo, areas: Iterable[str],
               days: int = 14) -> Coverage:
    """Pure count over rows read from public.events (what people see), no database needed to test it.

    A row is {"starts_at", "status", "listing_status", "area", "sources": [source keys]}. It counts when its
    listing_status is 'live' (a listing an admin removed or hid does not), it starts inside the window and
    its status is not cancelled or postponed. An event with no source row is still counted, under
    NO_SOURCE_ROW. An event from two sources counts once in each source's row."""
    start, end = window(now, tz, days)
    cov = Coverage(start=start, end=end, by_area={a: 0 for a in areas})
    cov.by_area[NO_AREA] = 0
    for r in rows:
        if r.get("listing_status", "live") != "live" or str(r.get("status") or "scheduled") in {s.value for s in NOT_SHOWN}:
            continue
        s = _as_dt(r.get("starts_at"), tz)
        if s is None or not (start <= s < end):
            continue
        cov.total += 1
        area = str(r.get("area") or "").strip() or NO_AREA
        cov.by_area[area] = cov.by_area.get(area, 0) + 1
        for src in sorted({x for x in (r.get("sources") or []) if x}) or [NO_SOURCE_ROW]:
            cov.by_source[src] = cov.by_source.get(src, 0) + 1
    cov.by_source = dict(sorted(cov.by_source.items(), key=lambda kv: (-kv[1], kv[0])))
    return cov


PUBLIC_EVENTS_SQL = """
select e.id, e.starts_at, e.status, e.listing_status, a.name as area,
       coalesce((select array_agg(distinct s.key) from public.event_sources es
                   join public.sources s on s.id = es.source_id where es.event_id = e.id), '{}') as sources
  from public.events e
  join public.cities c on c.id = e.city_id and c.slug = ?
  left join public.places p on p.id = e.place_id
  left join public.areas a on a.id = p.area_id
 where e.listing_status = 'live' and e.starts_at >= ? and e.starts_at < ?
"""


def public_event_rows(db, city_slug: str, now: datetime, tz: ZoneInfo, days: int = 14) -> list[dict[str, Any]]:
    """The live events people see (public.events, not the discovery store), for the window. Postgres only."""
    start, end = window(now, tz, days)
    cur = db.execute(PUBLIC_EVENTS_SQL, (city_slug, start, end))
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) if not isinstance(r, dict) else r for r in cur.fetchall()]


def live_events(store) -> list[Event]:
    """The live events in the store (discovery_items with visibility 'live'): a thin read, no writes."""
    from .models import item_from_json

    out = []
    for row in store.live_items():
        if row.get("kind") != "event":
            continue
        payload = row["payload"]
        item = item_from_json(json.loads(payload) if isinstance(payload, str) else payload)
        if isinstance(item, Event):
            out.append(item)
    return out


def render(cov: Coverage, city_name: str) -> str:
    lines = [f"{city_name}: {cov.total} live events from {cov.start:%a %d %b %H:%M} to "
             f"{cov.end - timedelta(minutes=1):%a %d %b} (Nairobi time)", "", "By area:"]
    width = max((len(a) for a in cov.by_area), default=8)
    for area, n in cov.by_area.items():
        lines.append(f"  {area:<{width}}  {n}")
    lines += ["", "By source (an event from two sources counts in each):"]
    if not cov.by_source:
        lines.append("  none")
    for src, n in cov.by_source.items():
        lines.append(f"  {src:<{width}}  {n}")
    return "\n".join(lines)
