"""One limit for every read of a page: the same page at most once an hour, whoever asks.

We tell event partners that their pages are read nightly, and each event at most hourly. Many jobs read
pages (the nightly run, the re-check, the most-viewed places, the link check, a retry, Tilly's page reader
when a person asks), so the limit is not theirs to keep: the fetcher asks here right before each request,
and a page that was asked for in the last hour is not asked for again.

- A read counts when the page is asked for, not when it answers: a page that fails is not tried again
  within the hour either.
- Two spellings of one address are one page (`optout_link.url_key`: no scheme, `www.`, closing slash,
  tracking or language parameter, upper or lower case). When in doubt they are one page.
- A parameter we do not know (`?x=1`) may name another page (`?page=2`) or nothing at all. For our own jobs it is
  another page: their addresses come from the site. For a link that a person pasted it is not (`pasted_address`):
  only the path and a parameter known to name one thing count. So every read also leaves a second mark, for its
  path (`path_key`), and a pasted link is read only when that one is free (Tilly's reader; nothing here takes a
  pasted link).
- The mark is taken in one step, so of two workers that ask at once only one may read.
- The rows hold a hash of the address and a time: no address, nothing that was on the page.

The rows live in `discovery_host_blocks`, the table of what may not be asked again before a moment. Their
key starts with "page:", so they are never taken for a host. Tilly's reader (services/agents/src/live/
page-reads.ts, and apps/api for its database) writes the same rows with the same key: change one and you
must change the other. Both are tested against tests/fixtures/page_reads.json.

robots.txt is not a page here: it is the site's own rule book and is read at the start of each run.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from .optout_link import _BLANK, _ONE_THING, url_key

READ_GAP = timedelta(hours=1)
PREFIX = "page:"
ASKED = "page read"
ANSWERED = "page read, answered"


def page_key(url: str) -> str:
    """The key of a page's row: the hash of its address in the one shared spelling."""
    return PREFIX + hashlib.sha256((url_key(url) or url.strip()).encode()).hexdigest()


def pasted_address(url: str) -> str:
    """A pasted link by what is known to name a page: its path, and the parameters that name one thing (`?id=7`).
    Any other addition is dropped, `;jsessionid=...` in the path too. A name given twice names nothing for sure."""
    page, _, params = (url_key(url) or url.strip()).partition("?")
    page = "/".join(p for p in (part.partition(";")[0] for part in page.split("/")) if p)
    named = sorted({p for p in _BLANK.sub("", params).split("&") if _ONE_THING.match(p)})
    if len({p.partition("=")[0] for p in named}) < len(named):
        named = []
    return page + (f"?{'&'.join(named)}" if named else "")


def path_key(url: str) -> str:
    """The key of the second mark: "some page at this path was read". Never the key of a page itself."""
    return PREFIX + hashlib.sha256(f"path {pasted_address(url)}".encode()).hexdigest()


def _wall_clock() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class LastRead:
    """The read that is in the way: how long ago it was, when the page may be asked for again, and whether
    it gave a good answer (so what we kept from the page still stands)."""

    age: timedelta
    again_at: datetime
    answered: bool

    @property
    def minutes(self) -> int:
        return max(0, int(self.age.total_seconds() // 60))


class PageReads:
    """The limit. With a store it holds for every process on that database; without one, for its own fetcher."""

    def __init__(self, store: Any = None, clock: Callable[[], datetime] | None = None):
        self.store = store
        self.clock = clock or _wall_clock
        self._local: dict[str, tuple[datetime, bool]] = {}  # key -> (may be read again at, answered)

    def claim(self, url: str) -> LastRead | None:
        """None: the read is yours, and it is counted from now. Otherwise: do not ask, this was the last read."""
        now = self.clock().astimezone(timezone.utc)
        key, until = page_key(url), now + READ_GAP
        if self.store is None:
            held = self._local.get(key)
            if held is None or held[0] <= now:
                self._local[key] = (until, False)
                return None
        else:
            held = self.store.claim_page(key, now, until, ASKED, path_key(url))
            if held is None:
                return None
            held = (held[0], held[1] == ANSWERED)
        return LastRead(age=now - (held[0] - READ_GAP), again_at=held[0], answered=held[1])

    def answered(self, url: str) -> None:
        """The page we claimed gave a good answer."""
        key = page_key(url)
        if self.store is not None:
            self.store.note_page(key, ANSWERED)
        elif key in self._local:
            self._local[key] = (self._local[key][0], True)
