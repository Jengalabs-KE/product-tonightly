"""pdrdt: the Reddit mention-count source in an event run. It reads nothing.

Reddit counts run as their own hourly job (`discovery reddit-counts`, reddit_counts.py), never in the nightly
event loop: config.select() and the schedule leave them out. This entry exists so every configured adapter is
registered (a missing one would stop a whole night run); if it is ever reached it makes no call and creates no item.
"""

from __future__ import annotations

from ..models import RawItem
from .base import BaseAdapter


class RedditCountsGuard(BaseAdapter):
    name = "reddit_counts"

    def fetch(self) -> list[RawItem]:
        raise RuntimeError("Reddit counts are not read in an event run; use `discovery reddit-counts`")
