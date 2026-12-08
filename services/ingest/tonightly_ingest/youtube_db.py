"""Database side of the YouTube trend counts job (youtube.py). psycopg only.

The source row is created paused on first use and never unpaused here (vendor-import's
ensure_source pattern). The call ledger is written on its own autocommit connection, before each
call, so a crash still counts the call against the day's budget.
"""

from __future__ import annotations

from datetime import date, datetime

import psycopg
from psycopg import errors

from .areas import BBox
from .match import normalise
from .youtube import (
    API_BASE,
    CITY_WORDS,
    EVENT_DAYS,
    GOING_OUT,
    SOURCE_KEY,
    SOURCE_NAME,
    CountRow,
    Item,
    SourceState,
    SourceStopped,
)

# licence_class 'public_page': the closest of the six classes for a public, terms-bound source read
# without a contract ('partner' needs an agreement, 'open' an open licence, 'vendor' a paid feed).
ENSURE_SOURCE = """
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values (%s, 'feed', %s, %s, 'public_page', 3, 0.5, 'daily trend counts (YOUTUBE.md)', true)
on conflict (key) do nothing
"""

CANDIDATES = """
with ev as (
  select 'event'::text as kind, e.id, e.title as name, e.category,
         extensions.st_y(coalesce(e.venue_location, p.location)::extensions.geometry) as lat,
         extensions.st_x(coalesce(e.venue_location, p.location)::extensions.geometry) as lng,
         e.listing_status, e.status, e.starts_at, null::timestamptz as last_read,
         (e.listing_status = 'removed') as removed,
         (private.admin_takedown_hold('events', e.id) is not null) as held,
         (exists (select 1 from ranking.youtube_optouts o where o.kind = 'event' and o.id = e.id)
          or exists (select 1 from ranking.buzz_optouts o where o.kind = 'event' and o.id = e.id)) as opted_out,
         e.performers
    from public.events e left join public.places p on p.id = e.place_id
   where e.listing_status = 'live' and e.status not in ('cancelled', 'postponed')
     and e.starts_at >= %(now)s and e.starts_at < %(now)s + make_interval(days => %(event_days)s)
     and coalesce(e.venue_location, p.location)
         OPERATOR(extensions.&&) extensions.st_makeenvelope(%(x0)s, %(y0)s, %(x1)s, %(y1)s, 4326)::extensions.geography
), pl as (
  select 'place'::text as kind, p.id, p.name, p.category,
         extensions.st_y(p.location::extensions.geometry) as lat,
         extensions.st_x(p.location::extensions.geometry) as lng,
         p.listing_status, p.status, null::timestamptz as starts_at,
         (select max(c.fetched_at) from ranking.youtube_counts c
           where c.kind = 'place' and c.item_id = p.id) as last_read,
         (p.listing_status = 'removed') as removed,
         (private.admin_takedown_hold('places', p.id) is not null) as held,
         (exists (select 1 from ranking.youtube_optouts o where o.kind = 'place' and o.id = p.id)
          or exists (select 1 from ranking.buzz_optouts o where o.kind = 'place' and o.id = p.id)
          or exists (select 1 from public.source_optouts o
                      where o.scope = 'venue' and o.pattern = p.id::text)) as opted_out,
         '{}'::text[] as performers
    from public.places p
   where p.listing_status = 'live' and p.status <> 'closed_permanently' and p.category = any(%(cats)s)
     and p.location OPERATOR(extensions.&&)
         extensions.st_makeenvelope(%(x0)s, %(y0)s, %(x1)s, %(y1)s, 4326)::extensions.geography
)
(select * from ev where not removed and not held and not opted_out order by starts_at, id limit %(cap)s)
union all
(select * from pl where not removed and not held and not opted_out
  order by last_read nulls first, id limit %(cap)s)
"""

SAVE = """
insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query, api_method,
                                    fetched_at, expires_at)
select %(kind)s, %(item_id)s::uuid, %(day)s, %(source_id)s::uuid, %(video_count)s, %(view_total)s, %(query)s,
       %(api_method)s, %(fetched_at)s, %(expires_at)s
 where not exists (select 1 from ranking.youtube_optouts o where o.kind = %(kind)s and o.id = %(item_id)s::uuid)
on conflict (kind, item_id, day, source_id) do update set
  video_count = excluded.video_count, view_total = excluded.view_total, query = excluded.query,
  api_method = excluded.api_method, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at
"""


class YoutubeDb:
    def __init__(self, conn: psycopg.Connection, url: str | None = None) -> None:
        self.conn = conn
        self.url = url
        self._ledger: psycopg.Connection | None = None

    # source ---------------------------------------------------------------------------------
    def ensure_source(self) -> SourceState:
        with self.conn.cursor() as cur:
            cur.execute(ENSURE_SOURCE, (SOURCE_KEY, SOURCE_NAME, f"{API_BASE}#{SOURCE_KEY}"))
            cur.execute("select id::text, paused, opted_out, type from public.sources where key = %s", (SOURCE_KEY,))
            row = cur.fetchone()
        if row is None:
            raise SystemExit(f"No source {SOURCE_KEY!r} and it could not be created.")
        if row[3] != "feed":
            raise SystemExit(f"Source {SOURCE_KEY!r} has type {row[3]}, not feed; refusing.")
        return SourceState(id=row[0], paused=bool(row[1]), opted_out=bool(row[2]))

    def delete_expired(self, now: datetime) -> int:
        with self.conn.cursor() as cur:
            cur.execute("delete from ranking.youtube_counts where expires_at <= %s", (now,))
            n = cur.rowcount
            cur.execute("delete from ranking.youtube_calls where called_at < %s - interval '7 days'", (now,))
        return n

    # reading ---------------------------------------------------------------------------------
    def place_words(self, area: str) -> list[str]:
        with self.conn.cursor() as cur:
            cur.execute(
                "select a.name from public.areas a join public.cities c on c.id = a.city_id where c.slug = %s",
                (area,))
            names = [r[0] for r in cur.fetchall()]
        return sorted({normalise(n) for n in names if normalise(n)} | set(CITY_WORDS.get(area, {area})))

    def candidates(self, bbox: BBox, now: datetime, cap: int) -> list[Item]:
        with self.conn.cursor() as cur:
            cur.execute(CANDIDATES, {
                "now": now, "event_days": EVENT_DAYS, "cats": sorted(GOING_OUT), "cap": max(cap, 1),
                "x0": bbox.min_lng, "y0": bbox.min_lat, "x1": bbox.max_lng, "y1": bbox.max_lat,
            })
            rows = cur.fetchall()
        return [Item(kind=r[0], id=str(r[1]), name=r[2], category=r[3], lat=r[4], lng=r[5], listing_status=r[6],
                     status=r[7], starts_at=r[8], last_read=r[9], removed=r[10], held=r[11], opted_out=r[12],
                     performers=tuple(r[13] or ())) for r in rows]

    # budget ledger ---------------------------------------------------------------------------
    def calls_today(self, day: date) -> tuple[int, int]:
        with self.conn.cursor() as cur:
            cur.execute(
                """select coalesce(sum(units) filter (where method = 'search.list'), 0),
                          coalesce(sum(units) filter (where method = 'videos.list'), 0)
                     from ranking.youtube_calls where quota_day = %s""", (day,))
            s, u = cur.fetchone()
        return int(s), int(u)

    def record_call(self, day: date, method: str, units: int) -> None:
        if self.url and self._ledger is None:
            self._ledger = psycopg.connect(self.url, autocommit=True, connect_timeout=5)
        conn = self._ledger or self.conn
        with conn.cursor() as cur:
            cur.execute("insert into ranking.youtube_calls (quota_day, method, units) values (%s, %s, %s)",
                        (day, method, units))

    # writing ---------------------------------------------------------------------------------
    def save(self, rows: list[CountRow]) -> int:
        n = 0
        try:
            with self.conn.cursor() as cur:
                for r in rows:
                    cur.execute(SAVE, {
                        "kind": r.kind, "item_id": r.item_id, "day": r.day, "source_id": r.source_id,
                        "video_count": r.video_count, "view_total": r.view_total, "query": r.query,
                        "api_method": r.api_method, "fetched_at": r.fetched_at, "expires_at": r.expires_at,
                    })
                    n += cur.rowcount
        except errors.ObjectNotInPrerequisiteState as exc:
            self.conn.rollback()
            raise SourceStopped(f"Source {SOURCE_KEY} was paused or opted out during the run.") from exc
        return n

    def takedown(self, kind: str, item_id: str, request_id: str | None) -> int:
        with self.conn.cursor() as cur:
            if request_id is not None:
                cur.execute("select 1 from public.takedown_requests where id = %s", (request_id,))
                if cur.fetchone() is None:
                    raise SystemExit(f"No takedown request {request_id}; nothing changed.")
            cur.execute("delete from ranking.youtube_counts where kind = %s and item_id = %s", (kind, item_id))
            n = cur.rowcount
            cur.execute(
                """insert into ranking.youtube_optouts (kind, id, request_id) values (%s, %s, %s)
                   on conflict (kind, id) do update
                   set request_id = coalesce(excluded.request_id, ranking.youtube_optouts.request_id)""",
                (kind, item_id, request_id))
        return n

    def status(self, day: date) -> dict:
        out: dict = {}
        with self.conn.cursor() as cur:
            cur.execute("select paused, opted_out from public.sources where key = %s", (SOURCE_KEY,))
            row = cur.fetchone()
            if row:
                out["source"] = "opted out" if row[1] else "paused" if row[0] else "on"
            cur.execute("select count(*), min(expires_at) from ranking.youtube_counts")
            out["rows"], out["next_expiry"] = cur.fetchone()
            cur.execute("select count(*) from ranking.youtube_optouts")
            out["optouts"] = cur.fetchone()[0]
        out["search"], out["units"] = self.calls_today(day)
        return out

    def commit(self) -> None:
        self.conn.commit()


def connect(url: str) -> YoutubeDb:
    if not url:
        raise SystemExit("No database: set DATABASE_URL.")
    return YoutubeDb(psycopg.connect(url, connect_timeout=5), url)
