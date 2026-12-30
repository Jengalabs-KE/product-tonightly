"""Budgets: what one source may spend in a night, and what discovery may spend in a day.

plan/03 section 7:
- per source per night, a crawl and extraction budget: when it runs out the source's run stops
  and is flagged (an alert the console can show);
- per company per day per service, a cap in app_config (`budget.company_day_usd` for the stage in
  `budget.stage`): at 70% an alert to the founder and ops; at 100% the breaker trips and model
  extraction pauses, except for events in the next 48 hours.

plan/10 section 12 (B26b-lite) adds a per-source monthly cap (`monthly_cap_usd`), counted from the
cost on that source's `discovery_runs` rows this calendar month. Zero spend (Nilay, 2 Dec 2026):
every money cap defaults to zero, and while the city's `[spend] zero_spend` switch is on (the
default) the company cap is zero whatever app_config says. Fetching and rules cost nothing and still
run; only paid work (model readings) is stopped. A source that has spent anything once its cap is
reached stops for the rest of the run.

Spend is written to `budget_days` (service `discovery_extraction`) in the same transaction as the
run's `discovery_runs` row, so a crash cannot hide spend from the breaker.

The reader on our own server (pex16, decision PX-D3 b) costs no money, so none of the money caps
hold it. It has its own caps, in pages and seconds (`LocalReaderBudget`): a page cap per night, a
time limit per page, the night window, and a share of each tick. A model on our server slows the
server that also runs other work, so the caps are about load, not cost.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from datetime import date, datetime, time as dtime, timedelta
from typing import Callable

from .fetch import Fetcher, FetchError, ReadRecently, Response

SERVICE = "discovery_extraction"


class BudgetSpent(FetchError):
    """This source's budget for tonight is used up. Not an error in the source."""


@dataclass
class SourceBudget:
    max_fetches: int = 300
    max_seconds: float = 45 * 60
    max_cost_micro_usd: int = 0  # model calls a night per source; zero spend until Nilay sets one
    month_cap_micro_usd: int = 0  # this source's money cap for the calendar month; zero by default
    month_spent_micro_usd: int = 0  # already spent this month before this run (discovery_runs)
    started: float = field(default_factory=time.monotonic)
    fetches: int = 0
    cost_micro_usd: int = 0
    spent_reason: str | None = None

    @classmethod
    def from_options(cls, defaults: dict, options: dict) -> "SourceBudget":
        b = {**defaults, **(options.get("budget") or {})}
        return cls(
            max_fetches=int(b.get("max_fetches", 300)),
            max_seconds=float(b.get("max_minutes", 45)) * 60,
            max_cost_micro_usd=usd_to_micro(b.get("max_cost_usd", 0)),
            month_cap_micro_usd=usd_to_micro(b.get("monthly_cap_usd", 0)),
        )

    def check(self) -> None:
        if self.spent_reason:
            raise BudgetSpent(self.spent_reason)
        if self.fetches >= self.max_fetches:
            self.spent_reason = f"fetch budget of {self.max_fetches} pages used"
        elif time.monotonic() - self.started > self.max_seconds:
            self.spent_reason = f"time budget of {self.max_seconds / 60:.0f} minutes used"
        elif self.cost_micro_usd > 0 and self.cost_micro_usd >= self.max_cost_micro_usd:
            self.spent_reason = f"model budget of ${self.max_cost_micro_usd / 1e6:.2f} used"
        elif self.month_total > 0 and self.month_total >= self.month_cap_micro_usd:
            self.spent_reason = f"monthly cap of ${self.month_cap_micro_usd / 1e6:.2f} reached"
        if self.spent_reason:
            raise BudgetSpent(self.spent_reason)

    @property
    def month_total(self) -> int:
        return self.month_spent_micro_usd + self.cost_micro_usd

    def room_micro_usd(self) -> int:
        """What this source may still spend tonight: the smaller of tonight's and the month's room."""
        return max(0, min(self.max_cost_micro_usd - self.cost_micro_usd, self.month_cap_micro_usd - self.month_total))

    def charge(self, micro_usd: int) -> None:
        self.cost_micro_usd += max(0, int(micro_usd))


class BudgetedFetcher:
    """Wraps the polite fetcher: counts pages and stops the source when its budget is spent."""

    def __init__(self, inner: Fetcher, budget: SourceBudget):
        self.inner = inner
        self.budget = budget

    def get(self, url: str, headers: dict[str, str] | None = None, hop_check=None) -> Response:
        self.budget.check()
        self.budget.fetches += 1
        kwargs: dict = {}
        if headers:
            kwargs["headers"] = headers
        if hop_check is not None:  # the venue-page clearance list rides through to every redirect hop
            kwargs["hop_check"] = hop_check
        try:
            return self.inner.get(url, **kwargs)
        except ReadRecently:
            self.budget.fetches -= 1  # not asked for: it takes no page from the others
            raise

    def __getattr__(self, name):  # robots cache, pushback state and so on
        return getattr(self.inner, name)


def usd_to_micro(v) -> int:
    return max(0, int(round(float(v or 0) * 1_000_000)))


def month_start(now: datetime) -> datetime:
    """Midnight on the first of `now`'s month, in `now`'s own time zone."""
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def month_spend(db, source_key: str, city: str, now: datetime) -> int:
    """What a source has cost this calendar month: the sum of its `discovery_runs` rows (cost per source
    per night, model answers included once they are collected)."""
    row = db.execute(
        """select coalesce(sum(cost_micro_usd), 0) from discovery_runs
            where source_key = ? and city = ? and started_at >= ?""",
        (source_key, city, month_start(now).isoformat())).fetchone()
    return int(row[0] or 0)


@dataclass
class CompanyBudget:
    """Today's company cap for discovery's model calls, from app_config and budget_days."""

    day: date
    cap_micro_usd: int
    spend_micro_usd: int = 0
    warn_at: float = 0.70
    trip_at: float = 1.00

    @property
    def share(self) -> float:
        if not self.cap_micro_usd:
            return 1.0 if self.spend_micro_usd > 0 else 0.0
        return self.spend_micro_usd / self.cap_micro_usd

    @property
    def zero_spend(self) -> bool:
        """A zero cap: nothing may be paid for at all, urgent or not. No alert while nothing is spent."""
        return self.cap_micro_usd <= 0

    @property
    def state(self) -> str:
        if self.zero_spend:
            return "tripped" if self.spend_micro_usd > 0 else "ok"
        if self.share >= self.trip_at:
            return "tripped"
        if self.share >= self.warn_at:
            return "warn_70"
        return "ok"

    def allows(self, urgent: bool) -> bool:
        """Model extraction may run: always under the cap; past it only for events in the next 48 hours."""
        if self.zero_spend:
            return False
        return self.state != "tripped" or urgent


def load_company_budget(db, day: date, zero_spend: bool = True) -> CompanyBudget:
    """Read the cap for today's stage and today's spend. Zero spend (the default) makes the cap zero
    whatever app_config holds, so no model call is ever paid for; a missing config is also zero."""
    def cfg(key: str, default):
        row = db.execute("select value from app_config where scope = 'global' and key = ?", (key,)).fetchone()
        if not row:
            return default
        v = row[0]
        return json.loads(v) if isinstance(v, str) else v

    caps = cfg("budget.company_day_usd", {"build": 0, "beta": 0, "launch": 0})
    stage = cfg("budget.stage", "build")
    breaker = cfg("budget.breaker", {"warn": 0.70, "trip": 1.00})
    cap = 0 if zero_spend else usd_to_micro(caps.get(stage, 0))
    row = db.execute("select spend_micro_usd from budget_days where day = ? and service = ?", (day.isoformat(), SERVICE)).fetchone()
    return CompanyBudget(day, cap, int(row[0]) if row else 0, float(breaker.get("warn", 0.7)), float(breaker.get("trip", 1.0)))


def record_spend(db, budget: CompanyBudget, micro_usd: int) -> str:
    """Add spend to today's budget_days row (same transaction as the run row). Returns the breaker state."""
    budget.spend_micro_usd += max(0, int(micro_usd))
    db.execute(
        """insert into budget_days (day, service, spend_micro_usd, cap_micro_usd, breaker_state)
           values (?, ?, ?, ?, ?)
           on conflict (day, service) do update set spend_micro_usd = budget_days.spend_micro_usd + excluded.spend_micro_usd,
             cap_micro_usd = excluded.cap_micro_usd, breaker_state = excluded.breaker_state, updated_at = now()""",
        (budget.day.isoformat(), SERVICE, max(0, int(micro_usd)), budget.cap_micro_usd, budget.state),
    )
    return budget.state


def today(now: datetime) -> date:
    return now.date()


# ------------------------------------------------------------------ the reader on our own server: pages, not money

LOCAL_BATCH_PREFIX = "local-"    # the batch_id of every discovery_extractions row sent to the reader on our own server
LOCAL_MAX_PAGES = 500            # no setting may ask for more pages a night than this
LOCAL_MAX_PAGE_SECONDS = 300.0   # or for more time per page than this
LOCAL_TICK_SECONDS = 600.0       # the reader's share of one tick (ticks come every 15 minutes), so re-checks,
#                                  the writer and the alerts that follow it in the tick are not kept waiting


@dataclass
class LocalReaderBudget:
    """What the reader on our own server may still do: pages and seconds, never money.

    `window` is tonight's window (start, end), or None outside it: then nothing is sent. `sent` is how
    many pages went to the reader this night already, read from the rows (`local_pages_sent`), so each
    tick carries on from the last one. A page is started only when it can finish (`page_seconds`) before
    the window closes and inside this tick's share of time."""

    max_pages: int
    page_seconds: float
    window: tuple[datetime, datetime] | None
    clock: Callable[[], datetime]
    sent: int = 0
    tick_seconds: float = LOCAL_TICK_SECONDS
    began: datetime | None = None  # when this tick's first page was looked at

    def refusal(self) -> str | None:
        """Why the next page may not be sent now; None when it may."""
        if self.window is None:
            return "outside the night window: the reader on our own server sends nothing"
        if self.sent >= self.max_pages:
            return f"nightly page cap of {self.max_pages} reached: the rest wait for the next night"
        now = self.clock()
        start, end = self.window
        if now < start or now + timedelta(seconds=self.page_seconds) > end:
            return "the night window is closed, or closes before a page could finish: the rest wait for the next night"
        if self.began is None:
            self.began = now
        if (now - self.began).total_seconds() + self.page_seconds > self.tick_seconds:
            return f"the reader's {self.tick_seconds / 60:.0f} minutes of this tick are used: the rest wait for the next tick"
        return None

    def count(self) -> None:
        self.sent += 1


def local_pages_sent(db, since: datetime) -> int:
    """Pages sent to the reader on our own server since `since` (the night window's start), answered or not.
    Counted from the rows the queue keeps: a row is marked with the `local-` batch id, and saved, before
    its page is sent, so a second tick, or a tick after a crash, does not start from zero."""
    row = db.execute("select count(*) from discovery_extractions where batch_id like ? and updated_at >= ?",
                     (LOCAL_BATCH_PREFIX + "%", since.isoformat())).fetchone()
    return int(row[0] or 0)


def night_count_start(start: datetime, tick_start: dtime | None = None) -> datetime:
    """Where the nightly page count begins for a window that starts at `start` (the night batch worker's
    22:00 window, or the tick's own window). One night, one cap: a window that starts in the evening or by day
    counts from its own start or from 22:00 of that day, whichever is earlier; a window that starts after
    midnight (before 06:00) belongs to the evening before. `tick_start` (the worker only) is the tick window's
    start time: when it starts by day or in the evening of the same night, the tick's pages count too."""
    six = dtime(6, 0)
    if tick_start is not None:
        if tick_start < six:
            return start
        return min(start, datetime.combine(start.date(), tick_start, tzinfo=start.tzinfo))
    evening = datetime.combine(start.date(), dtime(22, 0), tzinfo=start.tzinfo)
    if start.time() < six:
        evening -= timedelta(days=1)
    return min(start, evening)


def local_reader_budget(db, provider, window: tuple[datetime, datetime] | None,
                        clock: Callable[[], datetime], since: datetime | None = None) -> LocalReaderBudget:
    """Tonight's allowance for the reader `provider` (its `page_cap` and `timeout`, under the hard ceilings),
    with the pages this night has already used. Pages are counted from `since` (the window's start when
    not given): the tick passes 22:00 of the evening before its window, so the pages the night batch
    worker sent before midnight count against the same nightly cap."""
    cap = max(0, min(int(getattr(provider, "page_cap", 0) or 0), LOCAL_MAX_PAGES))
    seconds = max(0.0, min(float(getattr(provider, "timeout", 0) or 0), LOCAL_MAX_PAGE_SECONDS))
    sent = local_pages_sent(db, (since or window[0]).astimezone(clock().tzinfo)) if window else 0
    return LocalReaderBudget(max_pages=cap, page_seconds=seconds, window=window, clock=clock, sent=sent)
