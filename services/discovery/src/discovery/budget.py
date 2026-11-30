"""Budgets: what one source may spend in a night, and what discovery may spend in a day.

plan/03 section 7:
- per source per night, a crawl and extraction budget: when it runs out the source's run stops
  and is flagged (an alert the console can show);
- per company per day per service, a cap in app_config (`budget.company_day_usd` for the stage in
  `budget.stage`): at 70% an alert to the founder and ops; at 100% the breaker trips and model
  extraction pauses, except for events in the next 48 hours.

Spend is written to `budget_days` (service `discovery_extraction`) in the same transaction as the
run's `discovery_runs` row, so a crash cannot hide spend from the breaker.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from datetime import date, datetime

from .fetch import Fetcher, FetchError, Response

SERVICE = "discovery_extraction"


class BudgetSpent(FetchError):
    """This source's budget for tonight is used up. Not an error in the source."""


@dataclass
class SourceBudget:
    max_fetches: int = 300
    max_seconds: float = 45 * 60
    max_cost_micro_usd: int = 500_000  # $0.50 of model calls a night per source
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
            max_cost_micro_usd=int(round(float(b.get("max_cost_usd", 0.5)) * 1_000_000)),
        )

    def check(self) -> None:
        if self.spent_reason:
            raise BudgetSpent(self.spent_reason)
        if self.fetches >= self.max_fetches:
            self.spent_reason = f"fetch budget of {self.max_fetches} pages used"
        elif time.monotonic() - self.started > self.max_seconds:
            self.spent_reason = f"time budget of {self.max_seconds / 60:.0f} minutes used"
        elif self.cost_micro_usd >= self.max_cost_micro_usd:
            self.spent_reason = f"model budget of ${self.max_cost_micro_usd / 1e6:.2f} used"
        if self.spent_reason:
            raise BudgetSpent(self.spent_reason)

    def charge(self, micro_usd: int) -> None:
        self.cost_micro_usd += max(0, int(micro_usd))


class BudgetedFetcher:
    """Wraps the polite fetcher: counts pages and stops the source when its budget is spent."""

    def __init__(self, inner: Fetcher, budget: SourceBudget):
        self.inner = inner
        self.budget = budget

    def get(self, url: str, headers: dict[str, str] | None = None) -> Response:
        self.budget.check()
        self.budget.fetches += 1
        return self.inner.get(url, headers=headers) if headers else self.inner.get(url)

    def __getattr__(self, name):  # robots cache, pushback state and so on
        return getattr(self.inner, name)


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
        return self.spend_micro_usd / self.cap_micro_usd if self.cap_micro_usd else 1.0

    @property
    def state(self) -> str:
        if self.share >= self.trip_at:
            return "tripped"
        if self.share >= self.warn_at:
            return "warn_70"
        return "ok"

    def allows(self, urgent: bool) -> bool:
        """Model extraction may run: always under the cap; past it only for events in the next 48 hours."""
        return self.state != "tripped" or urgent


def load_company_budget(db, day: date) -> CompanyBudget:
    """Read the cap for today's stage (build $5, beta $15, launch $40 by default) and today's spend."""
    def cfg(key: str, default):
        row = db.execute("select value from app_config where scope = 'global' and key = ?", (key,)).fetchone()
        if not row:
            return default
        v = row[0]
        return json.loads(v) if isinstance(v, str) else v

    caps = cfg("budget.company_day_usd", {"build": 5, "beta": 15, "launch": 40})
    stage = cfg("budget.stage", "build")
    breaker = cfg("budget.breaker", {"warn": 0.70, "trip": 1.00})
    cap = int(round(float(caps.get(stage, 5)) * 1_000_000))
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
