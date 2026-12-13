"""Database side of the TikTok trend-counts job: the source row, targets, writes, takedown, status.

The job creates its own source row on first use, paused, and never unpauses it (as
vendor-import's ensure_source). A paused or opted-out source refuses writes in the database too
(error 55000, b08_17), and the job treats that as "stop", never as bad data.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from .tiktok_trends_match import Target, TrendRow, hashtag_key

SOURCE_KEY = "tiktok_creative_center"
SOURCE_NAME = "TikTok Creative Center (public trend pages)"
SOURCE_URL = "https://ads.tiktok.com/business/creativecenter/#tiktok_creative_center"
CITY_SLUG = "nairobi"
MARKET = "KE"


@dataclass(frozen=True)
class SourceState:
    id: str
    key: str
    paused: bool
    opted_out: bool
    market_on: bool = True

    def refusal(self) -> str | None:
        if self.opted_out:
            return f"source {self.key} is opted out"
        if self.paused:
            return f"source {self.key} is paused (kill switch; only Nilay turns it on)"
        if not self.market_on:
            return f"source {self.key} is switched off for {MARKET} (market_switches)"
        return None


def connect(url: str) -> Any:
    import psycopg

    if not url:
        raise SystemExit("No database: set DATABASE_URL.")
    return psycopg.connect(url, connect_timeout=5)


def ensure_source(conn: Any) -> SourceState:
    """The source row; created on first use, paused. Never unpauses it."""
    with conn.cursor() as cur:
        cur.execute(
            """insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability,
                                           schedule, paused)
               values (%s, 'site', %s, %s, 'public_page', 4, 0.4, 'hourly trend counts (off until Nilay turns it on)',
                       true)
               on conflict do nothing""",
            (SOURCE_KEY, SOURCE_NAME, SOURCE_URL),
        )
    conn.commit()
    return get_source(conn)


def get_source(conn: Any) -> SourceState:
    with conn.cursor() as cur:
        cur.execute(
            """select id::text, key, paused, opted_out, coalesce((market_switches ->> %s)::boolean, true),
                      type, licence_class
                 from public.sources where key = %s""",
            (MARKET, SOURCE_KEY),
        )
        row = cur.fetchone()
    if not row:
        raise SystemExit(f"No source {SOURCE_KEY!r}, and it could not be created (another row holds its URL?).")
    if row[5] != "site" or row[6] != "public_page":
        raise SystemExit(f"Source {SOURCE_KEY!r} is type {row[5]}, licence {row[6]}; refusing.")
    return SourceState(id=row[0], key=row[1], paused=row[2], opted_out=row[3], market_on=row[4])


# A place's venue opt-out is the full test (id, outside id, name, domain, url, handle; source_optouts
# and discovery_optouts) in ranking.tiktok_venue_opted_out. An event keeps its own id check only.
_BLOCKED_SQL = """(
     exists (select 1 from ranking.tiktok_trend_optouts o where o.kind = '{kind}' and o.value = x.id::text)
  or exists (select 1 from ranking.buzz_optouts b where b.kind = '{kind}' and b.id = x.id)
  or exists (select 1 from public.source_optouts s where s.scope = 'venue' and s.pattern = x.id::text)
  or {venue_test}
  or x.listing_status = 'removed'
  or private.admin_takedown_hold('{table}', x.id) is not null)"""


def load_targets(conn: Any) -> list[Target]:
    """Every Nairobi place, and every Nairobi event not yet over, with live and blocked flags.
    Removed and held ones are loaded too, so a hashtag that could name them is never pinned elsewhere."""
    out: list[Target] = []
    with conn.cursor() as cur:
        cur.execute(
            "select x.id::text, x.name, x.listing_status = 'live', " + _BLOCKED_SQL.format(kind="place", table="places",
                                                          venue_test="ranking.tiktok_venue_opted_out(x.id)")
            + " from public.places x join public.cities c on c.id = x.city_id where c.slug = %s",
            (CITY_SLUG,),
        )
        out += [Target("place", r[0], r[1], live=r[2], blocked=r[3]) for r in cur.fetchall()]
        cur.execute(
            "select x.id::text, x.title, x.listing_status = 'live', "
            + _BLOCKED_SQL.format(kind="event", table="events", venue_test="false")
            + ", x.starts_at, x.ends_at, x.performers, x.organiser_name"
            " from public.events x join public.cities c on c.id = x.city_id"
            " where c.slug = %s and coalesce(x.ends_at, x.starts_at) >= now() - interval '1 day'",
            (CITY_SLUG,),
        )
        for r in cur.fetchall():
            people = tuple(p for p in (list(r[6] or []) + [r[7]]) if p)
            out.append(Target("event", r[0], r[1], live=r[2], blocked=r[3], starts_at=r[4], ends_at=r[5],
                              people=people))
    return out


def blocked_hashtags(conn: Any) -> set[str]:
    with conn.cursor() as cur:
        cur.execute("select value from ranking.tiktok_trend_optouts where kind = 'hashtag'")
        return {r[0] for r in cur.fetchall()}


UPSERT = """insert into ranking.tiktok_trend_counts
              (kind, item_id, hashtag, country, day, posts, rank, page_url, source_id, fetched_at)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            on conflict (kind, item_id, hashtag, day) do update set
              posts = excluded.posts, rank = excluded.rank, page_url = excluded.page_url,
              source_id = excluded.source_id, fetched_at = excluded.fetched_at
            where excluded.fetched_at >= ranking.tiktok_trend_counts.fetched_at"""


def row_params(r: TrendRow) -> tuple:
    return (r.kind, r.item_id, r.hashtag, r.country, r.day, r.posts, r.rank, r.page_url, r.source_id, r.fetched_at)


def write_rows(conn: Any, rows: list[TrendRow]) -> int:
    """Upsert in one transaction. A paused source raises psycopg errors.ObjectNotInPrerequisiteState."""
    if not rows:
        return 0
    with conn.cursor() as cur:
        cur.executemany(UPSERT, [row_params(r) for r in rows])
    conn.commit()
    return len(rows)


def takedown(conn: Any, kind: str, value: str, request: str | None) -> dict:
    if kind == "hashtag":
        value = hashtag_key(value)
        if not value:
            raise SystemExit("empty hashtag")
    with conn.cursor() as cur:
        cur.execute("select ranking.tiktok_trend_takedown(%s, %s, %s)", (kind, value, request))
        res = cur.fetchone()[0]
    conn.commit()
    return res


def status(conn: Any) -> dict:
    src = get_source(conn)
    with conn.cursor() as cur:
        cur.execute("select count(*), max(fetched_at) from ranking.tiktok_trend_counts where source_id = %s",
                    (src.id,))
        n, newest = cur.fetchone()
        cur.execute("select count(*) from ranking.tiktok_trend_optouts")
        optouts = cur.fetchone()[0]
    return {"source": src, "rows": n, "newest": newest, "optouts": optouts}


def fmt_time(t: datetime | None) -> str:
    return t.isoformat() if t else "never"
