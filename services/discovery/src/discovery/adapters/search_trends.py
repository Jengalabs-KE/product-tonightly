"""Registry guard for the hourly search-trend job. It lives here, not in `discovery.search_trends`, so that module
never imports the adapters package (no import cycle)."""

from __future__ import annotations

from .base import BaseAdapter

ADAPTER = "search_trends"


class SearchTrendsAdapter(BaseAdapter):
    """In the adapter registry only so no lookup of a configured adapter fails. The nightly run never selects
    this source (config.select, schedule.NOT_CRAWLED); if anything did call it, it reads nothing and gives no
    events. The counts come from `discovery search-trends` alone."""

    name = ADAPTER

    def fetch(self) -> list:
        return []
