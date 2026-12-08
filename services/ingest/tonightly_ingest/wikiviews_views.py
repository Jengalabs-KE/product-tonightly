"""Daily view counts: which days to ask for, and the rows to store. Pure functions, no network.

- People only: the URL asks for agent=user, and any item that says another agent is dropped.
- Daily, per article and language. A link's first run reaches back BACKFILL_DAYS for a baseline;
  later runs ask only for the days after `checked_through`.
- The API leaves out days with no views, and answers 404 when the whole window has none. Either way
  the days are checked: `checked_through` moves on, and a day with no row means zero views.
- Rows are keyed by (link, day): storing the same day again replaces the count, never adds a row.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from .wikiviews_client import ACCESS, AGENT, pageviews_url

BACKFILL_DAYS = 30
LAG_DAYS = 1  # yesterday (UTC) is the newest whole day the API serves


@dataclass(frozen=True)
class Window:
    start: date
    end: date

    @property
    def start_s(self) -> str:
        return self.start.strftime("%Y%m%d")

    @property
    def end_s(self) -> str:
        return self.end.strftime("%Y%m%d")


def last_full_day(now: datetime | None = None) -> date:
    now = now or datetime.now(UTC)
    return (now.astimezone(UTC) - timedelta(days=LAG_DAYS)).date()


def window(checked_through: date | None, today_last: date) -> Window | None:
    """The days to ask for, or None when this link is up to date."""
    earliest = today_last - timedelta(days=BACKFILL_DAYS - 1)
    start = earliest if checked_through is None else max(checked_through + timedelta(days=1), earliest)
    if start > today_last:
        return None
    return Window(start, today_last)


@dataclass(frozen=True)
class ViewRow:
    link_id: str
    day: date
    views: int
    api_url: str
    source_id: str
    fetched_at: datetime


def request_url(lang: str, title: str, w: Window) -> str:
    return pageviews_url(lang, title, w.start_s, w.end_s)


def shape(
    data: dict | None, *, link_id: str, lang: str, title: str, w: Window, api_url: str, source_id: str,
    fetched_at: datetime,
) -> tuple[list[ViewRow], int]:
    """(rows, items dropped) from one pageviews answer. None (a 404) gives no rows."""
    rows: dict[date, ViewRow] = {}
    dropped = 0
    want_project = f"{lang}.wikipedia"
    want_article = title.strip().replace(" ", "_")
    for it in (data or {}).get("items") or []:
        try:
            if it.get("agent") != AGENT or it.get("granularity") != "daily" or it.get("access") != ACCESS:
                dropped += 1
                continue
            if str(it.get("project", "")).removesuffix(".org") != want_project:
                dropped += 1
                continue
            if str(it.get("article", "")).replace(" ", "_") != want_article:
                dropped += 1
                continue
            ts = str(it["timestamp"])
            day = date(int(ts[0:4]), int(ts[4:6]), int(ts[6:8]))
            views = int(it["views"])
        except (KeyError, TypeError, ValueError):
            dropped += 1
            continue
        if not (w.start <= day <= w.end) or views < 0:
            dropped += 1
            continue
        rows[day] = ViewRow(link_id, day, views, api_url, source_id, fetched_at)
    return [rows[d] for d in sorted(rows)], dropped
