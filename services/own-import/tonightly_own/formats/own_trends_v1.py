"""`own-trends-v1`: counts only, one line per item, platform, channel and day (plan/20 section 2.2).

Read: item_kind, item_external_id or item_id, family, channel, day, voices, mentions, self_posts,
paid_posts. Counted on the founder's machine (choice C5): the import route has no way to learn who
posted. A line that carries a value under `handle`, `username`, `author`, `owner`, `profile_url` or
`post_url` refuses the whole file; the run log names the key, never its value.
"""

from __future__ import annotations

import re
from typing import Any

from ..model import CHANNELS, FAMILIES, OwnTrend
from ..shared import clean
from .base import Plugin, RecordError, choice, count, day

_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
# B46's cap: at most 3 posts per person per day count (max_mentions_per_voice_day).
PER_VOICE_DAY = 3


class OwnTrendsV1(Plugin):
    name = "own-trends-v1"
    kind = "trends"
    ALLOWED = (
        "item_kind",
        "item_external_id",
        "item_id",
        "family",
        "channel",
        "day",
        "voices",
        "mentions",
        "self_posts",
        "paid_posts",
    )
    TRIPWIRES = ("handle", "username", "author", "owner", "profile_url", "post_url")

    def parse(self, rec: dict[str, Any]) -> OwnTrend:
        kind = choice(rec, "item_kind", ("place", "event"))
        ext = clean.text(rec.get("item_external_id"), 200)
        item_id = rec.get("item_id")
        if item_id is not None and (not isinstance(item_id, str) or not _UUID.match(item_id.lower())):
            raise RecordError("item_id is not an ID")
        if not ext and not item_id:
            raise RecordError("no item")
        voices = count(rec, "voices", hi=100_000, required=True) or 0
        mentions = count(rec, "mentions", hi=100_000, required=True) or 0
        d = day(rec, "day", required=True)
        if d is None:
            raise RecordError("no day")
        return OwnTrend(
            item_kind=kind,
            family=choice(rec, "family", FAMILIES),
            channel=choice(rec, "channel", CHANNELS),
            day=d,
            voices=voices,
            mentions=min(mentions, PER_VOICE_DAY * max(voices, 1)),
            self_posts=count(rec, "self_posts", hi=100_000) or 0,
            paid_posts=count(rec, "paid_posts", hi=100_000) or 0,
            item_external_id=ext,
            item_id=item_id.lower() if item_id else None,
        )
