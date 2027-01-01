"""The nightly schedule: one `discovery tick` every 15 minutes from cron decides what is due.

  Inside the night window (00:00-06:00 server time by default):
      every source whose cadence says it is due tonight is read once, in the order of the city
      config, each with its own budget (pages, minutes, model spend). A source that cannot finish
      before the window closes is not started. After the last source: the lifecycle sweep.
  Every tick, day and night:
      the console's decisions come back, re-checks that are due run (soonest events first, with a
      page cap per tick: docs/product/16 "hourly in the 6 hours before start"), the live writer
      reconciles listings and the queue, monitoring raises or resolves alerts, and a heartbeat is
      written so a stopped schedule is noticed.
  The first tick after the window closes:
      the night report (found, auto-published, queued, held, errors, cost, per source) is written to
      `discovery_nights` and to var/reports/<city>-<night>.json and .md.

Cadences (per source, `cadence` in the city config): nightly (default), weekly, monthly. Sources
the form or the vendor feed (B31, B27) own are not crawled here.

A file lock (var/tick-<city>.lock) stops two ticks overlapping; a tick that finds it taken exits.
"""

from __future__ import annotations

import copy
import fcntl
import json
import time as _time
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any, Callable, Iterator
from zoneinfo import ZoneInfo

from .budget import (
    BudgetedFetcher,
    CompanyBudget,
    SourceBudget,
    load_company_budget,
    local_reader_budget,
    month_spend,
    night_count_start,
    record_spend,
)
from .config import CONFIG_DIR, CityConfig, SourceConfig, load_city
from .fetch import Fetcher, PoliteFetcher
from .clearance import venue_gate
from .freshness import run_rechecks
from .monitor import (
    Alert,
    AlertBook,
    Notifier,
    SourceHealth,
    breaker_states,
    check_source_agreement,
    local_reader_alert,
    optout_violations,
    queue_overdue,
    render_source_health,
    source_empty_alert,
    source_health,
    source_run_alerts,
    source_run_history,
)
from .optout import OptOutList
from .pipeline import RunReport, run
from .store import Store, _iso
from .writer import LiveWriter, SyncReport

CADENCE_DAYS = {"nightly": 1, "daily": 1, "weekly": 7, "monthly": 30}
NOT_CRAWLED = {"submissions", "vendor", "whatsapp_posters"}  # B31 writes submissions to the queue itself; B27 owns vendor files
NOT_CRAWLED |= {"reddit_counts"}  # pdrdt: its own hourly job (deploy/reddit-counts.sh), not the nightly event loop
NOT_CRAWLED |= {"search_trends"}  # pdgtr: hourly trend counts run as their own job (discovery search-trends)
NOT_CRAWLED |= {"ig_hashtag"}  # counts only: its own daily command, `discovery ig-hashtags`


@dataclass
class ScheduleConfig:
    window_start: time = time(0, 0)
    window_end: time = time(6, 0)
    tz: ZoneInfo | None = None             # server time; None = the machine's local zone
    finish_margin_minutes: int = 10        # do not start a source this close to the window's end
    recheck_pages_per_tick: int = 150
    tick_gap_minutes: int = 60
    budget: dict[str, Any] = field(default_factory=lambda: {"max_fetches": 300, "max_minutes": 45, "max_cost_usd": 0,
                                                             "monthly_cap_usd": 0})

    @classmethod
    def from_city(cls, city: CityConfig) -> "ScheduleConfig":
        s = city.schedule or {}
        win = s.get("window", ["00:00", "06:00"])
        tz = s.get("server_timezone")
        return cls(
            window_start=time.fromisoformat(win[0]),
            window_end=time.fromisoformat(win[1]),
            tz=ZoneInfo(tz) if tz else None,
            finish_margin_minutes=int(s.get("finish_margin_minutes", 10)),
            recheck_pages_per_tick=int(s.get("recheck_pages_per_tick", 150)),
            tick_gap_minutes=int(s.get("tick_gap_minutes", 60)),
            budget={**cls().budget, **(s.get("budget") or {})},
        )

    def local(self, now: datetime) -> datetime:
        return now.astimezone(self.tz) if self.tz else now.astimezone()

    def night_of(self, now: datetime) -> date | None:
        """The night a moment belongs to, when it is inside the window."""
        t = self.local(now)
        if self.window_start <= self.window_end:
            return t.date() if self.window_start <= t.time() < self.window_end else None
        # A window across midnight (for example 22:00-04:00) belongs to the night it started on.
        if t.time() >= self.window_start:
            return t.date()
        if t.time() < self.window_end:
            return t.date() - timedelta(days=1)
        return None

    def window_bounds(self, night: date, now: datetime) -> tuple[datetime, datetime]:
        tz = self.local(now).tzinfo
        start = datetime.combine(night, self.window_start, tzinfo=tz)
        end_day = night if self.window_start <= self.window_end else night + timedelta(days=1)
        return start, datetime.combine(end_day, self.window_end, tzinfo=tz)

    def last_night(self, now: datetime) -> date:
        """The most recent night whose window has closed."""
        t = self.local(now)
        n = t.date()
        _, end = self.window_bounds(n, now)
        return n if end <= t else n - timedelta(days=1)


@contextmanager
def tick_lock(path: Path) -> Iterator[bool]:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


def run_counts(report: RunReport) -> dict[str, Any]:
    rows = report.rows
    held = sum(1 for r in rows if r.decision == "reject" and any("held" in x for x in r.reasons))
    return {
        "found": report.raw_count,
        "new": sum(1 for r in rows if r.stored == "new"),
        "changed": sum(1 for r in rows if r.stored == "updated"),
        "published": sum(1 for r in rows if r.decision == "publish"),
        "queued": sum(1 for r in rows if r.decision == "queue"),
        "held": held,
        "rejected": sum(1 for r in rows if r.decision == "reject") - held,
        "dropped": len(report.dropped),
        "errors": list(report.errors),
    }


class Scheduler:
    def __init__(self, city: CityConfig, store: Store, fetcher: Fetcher, optout: OptOutList, data_dir: Path,
                 var_dir: Path, notifier: Notifier | None = None, clock: Callable[[], datetime] | None = None,
                 cfg: ScheduleConfig | None = None, link_check: bool = True, provider=None):
        self.city = city
        self.store = store
        self.db = store.db
        self.fetcher = fetcher
        if isinstance(fetcher, PoliteFetcher):
            fetcher.held_hosts |= city.held_hosts(data_dir)  # switched-off ticket sites are never fetched, by any path
        self.optout = optout
        self.data_dir = data_dir
        self.var_dir = var_dir
        self.cfg = cfg or ScheduleConfig.from_city(city)
        self.clock = clock or (lambda: datetime.now().astimezone())
        self.writer = LiveWriter(store, city)
        self.alerts = AlertBook(self.db, notifier or Notifier(var_dir / "log" / f"alerts-{city.id}.log"))
        self.link_check = link_check
        self.provider = provider  # None until there is a model key: texts rules cannot read wait
        self._venues = None
        self.extractor = None

    # -------------------------------------------------------------- one tick

    def tick(self, force_night: date | None = None) -> dict[str, Any]:
        now = self.clock()
        out: dict[str, Any] = {"at": now.isoformat(), "city": self.city.id, "sources": [], "alerts": []}
        raised: list[Alert] = []
        failed: list[str] = []
        ran: list[str] = []

        def step(name: str, fn):
            ran.append(name)
            try:
                result = fn()
                self.db.commit()
                return result
            except Exception as e:  # noqa: BLE001 (one step must not stop the others; it raises its own alert)
                self.db.rollback()
                failed.append(name)
                a = Alert(f"tick_step_failed:{self.city.id}:{name}", "critical", "tick_step_failed",
                          f"The {name} step of the discovery tick failed: {type(e).__name__}: {str(e).splitlines()[0][:200]}")
                try:
                    self.alerts.raise_(a, self.clock())
                    self.db.commit()
                except Exception:  # noqa: BLE001
                    self.db.rollback()
                raised.append(a)
                return None

        # The gap check reads the last heartbeat; the heartbeat itself is written only at the end of a tick
        # (and before each source on a long night), so a tick that crashes every time is noticed.
        raised += self._heartbeat(now)
        started = step("start", lambda: self._start(now))
        if started is None:
            # Without opt-outs, host rests and breakers loaded, nothing may be fetched or published: only the
            # console's decisions come back. The start alert says why; the next tick tries again.
            pulled = step("decisions", lambda: self.writer.pull(self.clock()))
            out["decisions"] = pulled.decisions if pulled else None
            out["alerts"] = [a.key for a in raised]
            self.db.commit()
            return out
        src_breakers, city_breaker, company = started
        out["breakers"] = {"sources": src_breakers, "city": city_breaker}

        # The console's decisions first, so tonight's run cannot close a queue row a person decided.
        pulled = step("decisions", lambda: self.writer.pull(self.clock()))
        out["decisions"] = pulled.decisions if pulled else None
        night = force_night or self.cfg.night_of(now)
        if night is not None:
            step("night", lambda: self._night(night, force_night, out, src_breakers, city_breaker, company, raised))
        out["model"] = step("model", lambda: self._flush_model(raised))
        out["rechecks"] = step("rechecks", lambda: self.recheck(self.clock()))
        sync = step("writer", lambda: self.writer.sync(self.clock(), self.optout))
        out["writer"] = sync.as_dict() if sync else None
        step("checks", lambda: raised.extend(self._checks(self.clock(), sync or SyncReport(), src_breakers, city_breaker,
                                                          company)))
        closing = self.cfg.last_night(self.clock())
        if force_night is None and self._night_open(closing):
            out["night_report"] = step("report", lambda: self.finish_night(closing))
        for name in ran:  # a step that ran cleanly this tick clears its old alert; one that did not run keeps it
            if name not in failed:
                self.alerts.resolve(f"tick_step_failed:{self.city.id}:{name}", set(), self.clock())
        self._beat(self.clock())
        out["alerts"] = [a.key for a in raised]
        if (out.get("night_report") or {}).get("not_finished"):  # finish_night raised it; say so to the caller
            out["alerts"].append(f"night_unfinished:{self.city.id}:{closing.isoformat()}")
        self.db.commit()
        return out

    def _start(self, now: datetime):
        self.writer.ensure_sources(now)
        self.writer.load_optouts(self.optout)
        # Hosts that pushed back on an earlier tick rest; a new pushback is remembered for the next ones.
        # The same page at most once an hour, whoever asks; opt-outs are read again before each request.
        self.store.join(self.fetcher, self.clock)
        self._notice_breaker_resets(now)
        src_breakers, city_breaker = breaker_states(self.db, self.writer.city_uuid, now, self._breaker_since())
        self._persist_breakers(src_breakers)
        company = load_company_budget(self.db, now.date(), zero_spend=self.city.zero_spend)
        self.extractor = self._make_extractor(company)
        self._budgets: dict[str, SourceBudget] = {}
        return src_breakers, city_breaker, company

    def _make_extractor(self, company: CompanyBudget):
        from .extract import Extractor, is_free_own_server

        # Zero spend: no paid provider at all, so no paid model call can happen whatever key is set. The
        # one provider that passes is the reader on our own server: it marks itself zero-cost and
        # own-server, and its endpoint is this machine or a host we list as ours. Every other is dropped.
        provider = self.provider
        if self.city.zero_spend and not is_free_own_server(provider):
            provider = None
        return Extractor(self.store, provider, company, source_room=self.source_room, city=self.city.id)

    def source_room(self, source_id: str) -> int:
        """What a source may still spend now (micro-USD): the smaller of tonight's model budget and the
        month's cap less this month's `discovery_runs` cost. Both default to zero (zero spend)."""
        src = self.city.source(source_id)
        cfg = SourceBudget.from_options(self.cfg.budget, src.options if src else {})
        active = getattr(self, "_budgets", {}).get(source_id)
        tonight = active.cost_micro_usd if active else 0
        month = month_spend(self.db, source_id, self.city.id, self.city_now()) + tonight
        return max(0, min(cfg.max_cost_micro_usd - tonight, cfg.month_cap_micro_usd - month))

    def city_now(self) -> datetime:
        return self.clock().astimezone(self.city.tz)

    def _notice_breaker_resets(self, now: datetime) -> None:
        """Staff switched a tripped source back (human_only false): close its alert, so only spot checks
        after the reset count from now on."""
        for a in self.alerts.open_alerts():
            if a["key"].startswith("source_breaker:"):
                ctl = self.writer.controls.get(a["key"].split(":", 1)[1])
                if ctl is not None and not ctl.human_only:
                    self.alerts.resolve(a["key"], set(), now)

    def _breaker_since(self) -> dict[str, str]:
        rows = self.db.execute(
            """select key, max(resolved_at) from discovery_alerts
                where key like 'source!_breaker:%' escape '!' and resolved_at is not null group by key""").fetchall()
        return {r[0].split(":", 1)[1]: r[1] for r in rows}

    def _night(self, night: date, force_night: date | None, out: dict, src_breakers: dict, city_breaker: dict,
               company: CompanyBudget, raised: list[Alert]) -> None:
        now = self.clock()
        self._night_date = night
        self._open_night(night, now)
        # Runs a crashed tick left open count as failed tries (the lock means no other tick is running).
        cur = self.db.execute(
            """update discovery_runs set finished_at = ?, stopped_reason = 'failed: interrupted'
                where city = ? and trigger = 'nightly' and finished_at is null""", (_iso(now), self.city.id))
        if cur.rowcount:
            a = Alert(f"night_failed:{self.city.id}", "critical", "night_failed",
                      f"{cur.rowcount} source runs were interrupted (the tick stopped); they are tried again.")
            self.alerts.raise_(a, now)
            raised.append(a)
        due = self.due_sources(night, now)
        if due:
            out["sources"] = self.run_sources(due, "nightly", src_breakers, city_breaker, company, raised,
                                              None if force_night is not None else night)
        if not self.due_sources(night, self.clock()):
            out["sweep"] = self.store.sweep(self.clock())
            out["top_recheck"] = self.top_recheck(self.clock(), night)
        # A good run closes a failed night. When nothing is left to try, no run may come to do it (the source
        # was switched off). A source that failed three times tonight was not reached: the alert stands.
        now = self.clock()
        if not self.due_sources(night, now) and not self._gave_up(night, self.cfg.window_bounds(night, now)[0]):
            self.alerts.resolve(f"night_failed:{self.city.id}", set(), now)

    def top_recheck(self, now: datetime, night: date | None = None) -> dict[str, Any] | None:
        """Once the night's sources are done: re-check the most-viewed places (at most 300) when the job is
        due (weekly by default), through the change checks. Its counts go in the night report."""
        from . import toprecheck
        from .pages import PageStates

        cfg = (self.city.schedule or {}).get("top_recheck") or {}
        if cfg.get("enabled", True) is False:
            return None
        if not toprecheck.is_due(self.db, now, int(cfg.get("every_days", 7))):
            return {"due": False}
        limit = min(int(cfg.get("limit", toprecheck.TOP_LIMIT)), toprecheck.TOP_LIMIT)
        ranking, why = toprecheck.most_viewed_places(self.db, now, int(cfg.get("weeks_of_views", 4)), limit)
        places = toprecheck.select_top(self.store, ranking, limit)
        self.writer.load_optouts(self.optout)
        budget = SourceBudget(max_fetches=limit, max_seconds=30 * 60)
        if night is not None:
            _, end = self.cfg.window_bounds(night, now)
            budget.max_seconds = max(60.0, min(budget.max_seconds, (end - now).total_seconds() - 60))
        pages = PageStates(self.store)
        rep = toprecheck.run_top_recheck(self.store, BudgetedFetcher(self.fetcher, budget), pages, self.optout, now,
                                         places, gate=venue_gate(self.city, self.data_dir))
        rep.views_from = why
        result = {**rep.as_dict(), "pages": _sum_counts(pages.counts)}
        if night is not None:
            row = self.db.execute("select report from discovery_nights where city = ? and night = ?",
                                  (self.city.id, night.isoformat())).fetchone()
            if row is not None:
                rep_json = (json.loads(row[0]) if isinstance(row[0], str) else row[0]) or {}
                rep_json["top_recheck"] = result
                self.db.execute("update discovery_nights set report = ? where city = ? and night = ?",
                                (json.dumps(rep_json), self.city.id, night.isoformat()))
        return result

    def _flush_model(self, raised: list[Alert] | None = None) -> dict[str, Any]:
        """Send and collect model batches; each answer's cost goes on its source's latest run row.

        The reader on our own server gets tonight's page allowance first: inside the night window (by the
        clock, whatever night a hand-run tick was asked for) it may send what is left of its nightly page
        cap, counted from the rows; outside the window it sends nothing."""
        now = self.clock()
        if self.extractor.local:
            night = self.cfg.night_of(now)
            window = self.cfg.window_bounds(night, now) if night is not None else None
            # One nightly cap for the tick and the night batch worker (which counts from 22:00): count from the
            # start of the night this window belongs to, so the pages of either one count for both.
            since = night_count_start(window[0]) if window is not None else None
            self.extractor.local_budget = local_reader_budget(self.db, self.extractor.provider, window, self.clock,
                                                              since=since)
        res = self.extractor.flush(now, self.city.tz)
        if self.extractor.local:
            alert = local_reader_alert(self.city.id, self.alerts, res, now)
            if alert and raised is not None:
                raised.append(alert)
        for source_id, cost in self.extractor.cost_by_source.items():
            if cost:
                self.db.execute(
                    """update discovery_runs set cost_micro_usd = cost_micro_usd + ?
                        where id = (select id from discovery_runs where source_key = ? and city = ?
                                     order by started_at desc limit 1)""", (cost, source_id, self.city.id))
        self.extractor.cost_by_source.clear()
        return res

    def _persist_breakers(self, src_breakers: dict) -> None:
        """A tripped source breaker sets sources.human_only (plan/03 10.2); only staff switch it back."""
        for key, v in src_breakers.items():
            ctl = self.writer.controls.get(key)
            if v.get("tripped") and ctl is not None and not ctl.human_only:
                self.db.execute("select private.discovery_trip_breaker(?)", (ctl.uuid,))
                ctl.human_only = True
        self.db.commit()

    def _beat(self, now: datetime) -> None:
        self.db.execute(
            """insert into worker_heartbeats (worker_id, seen_at) values (?, ?)
               on conflict (worker_id) do update set seen_at = excluded.seen_at, updated_at = now()""",
            (f"discovery:{self.city.id}", _iso(now)))

    def gap_check(self) -> bool:
        """For a tick that found the lock taken: raise tick_gap if the running tick is not beating. True when
        the schedule looks stopped (the caller exits non-zero so the crash webhook fires)."""
        now = self.clock()
        alerts = self._heartbeat(now)
        self.db.commit()
        return bool(alerts)

    def _heartbeat(self, now: datetime) -> list[Alert]:
        """Raise tick_gap when the last finished tick is too long ago. Writes nothing: the beat comes at the end."""
        wid = f"discovery:{self.city.id}"
        row = self.db.execute("select seen_at from worker_heartbeats where worker_id = ?", (wid,)).fetchone()
        out: list[Alert] = []
        if row and row[0]:
            gap = now - datetime.fromisoformat(row[0])
            if gap > timedelta(minutes=self.cfg.tick_gap_minutes):
                a = Alert(f"tick_gap:{self.city.id}", "warn", "tick_gap",
                          f"The discovery schedule for {self.city.name} did not run for {gap.total_seconds() / 3600:.1f} hours.",
                          {"last_tick": row[0]})
                self.alerts.raise_(a, now)
                out.append(a)
                return out
        self.alerts.resolve(f"tick_gap:{self.city.id}", set(), now)
        return out

    def _time_left(self, night: date) -> bool:
        now = self.clock()
        _, end = self.cfg.window_bounds(night, now)
        return now + timedelta(minutes=self.cfg.finish_margin_minutes) < end

    # -------------------------------------------------------------- nights

    def _open_night(self, night: date, now: datetime) -> None:
        self.db.execute(
            """insert into discovery_nights (city, night, started_at) values (?, ?, ?)
               on conflict (city, night) do nothing""", (self.city.id, night.isoformat(), _iso(now)))

    def _night_open(self, night: date) -> bool:
        row = self.db.execute("select finished_at from discovery_nights where city = ? and night = ?",
                              (self.city.id, night.isoformat())).fetchone()
        return row is not None and row[0] is None

    def due_sources(self, night: date, now: datetime) -> list[SourceConfig]:
        start, _ = self.cfg.window_bounds(night, now)
        out = []
        stopped = self.writer.stopped() | self.store.purged_sources()
        for s in self.city.sources:
            if not s.enabled or s.adapter in NOT_CRAWLED or s.id in stopped:
                continue
            days = CADENCE_DAYS.get(str(s.options.get("cadence", "nightly")), 1)
            row = self.db.execute(
                """select max(started_at) filter (where stopped_reason is null or stopped_reason not like 'failed:%'),
                          count(*) filter (where stopped_reason like 'failed:%' and started_at >= ?)
                     from discovery_runs where source_key = ? and city = ? and trigger = 'nightly' and finished_at is not null""",
                (_iso(start), s.id, self.city.id)).fetchone()
            last = datetime.fromisoformat(row[0]) if row and row[0] else None
            if row and row[1] and row[1] >= 3:
                continue  # three failed tries tonight: the night_failed alert stands; tomorrow it is due again
            if last is None or last < start - timedelta(days=days - 1):
                out.append(s)
        return out

    # -------------------------------------------------------------- one source

    def _known_venues(self):
        if self._venues is None:
            self._venues = self.writer.known_venues()
        return self._venues

    def run_sources(self, due: list[SourceConfig], trigger: str, src_breakers: dict, city_breaker: dict,
                    company: CompanyBudget, alerts: list[Alert], night: date | None) -> list[dict[str, Any]]:
        """Tonight's due sources in one pipeline run (so a second source can confirm what a first one
        found, as docs/product/16 scores it), each read with its own budget and logged in its own
        discovery_runs row. A source the window has no time left for is not started."""
        now = self.clock()
        budgets: dict[str, SourceBudget] = {}
        run_ids: dict[str, Any] = {}
        started: dict[str, float] = {}

        def before(src: SourceConfig) -> bool:
            if night is not None and not self._time_left(night):
                return False
            self._beat(self.clock())  # a long night is not a stopped schedule
            ctl = self.writer.controls[src.id]
            run_ids[src.id] = self.db.execute(
                """insert into discovery_runs (source_id, source_key, city, trigger, started_at) values (?, ?, ?, ?, ?)
                   returning id""", (ctl.uuid, src.id, self.city.id, trigger, _iso(self.clock()))).fetchone()[0]
            self.db.commit()
            budgets[src.id] = SourceBudget.from_options(self.cfg.budget, src.options)
            # The month's spend so far: a source whose monthly cap is reached stops at its first page.
            budgets[src.id].month_spent_micro_usd = month_spend(self.db, src.id, self.city.id, self.city_now())
            self._budgets = budgets
            if night is not None:  # never run past the window
                _, end = self.cfg.window_bounds(night, self.clock())
                left = (end - self.clock()).total_seconds() - 60
                budgets[src.id].max_seconds = max(60.0, min(budgets[src.id].max_seconds, left))
            started[src.id] = _time.monotonic()
            return True

        city = self.city
        if city_breaker.get("tripped"):
            city = copy.deepcopy(self.city)
            city.rules.publish_at = max(city.rules.publish_at, city_breaker["raised_line"])
        human_only = self.writer.human_only() | {k for k, v in src_breakers.items() if v.get("tripped")}
        failure = None
        report = None
        try:
            report = run(city, "all", store=self.store, fetcher=self.fetcher, optout=self.optout, now=now,
                         data_dir=self.data_dir, dry_run=False, link_check=self.link_check,
                         known_venues=self._known_venues(), stopped=self.writer.stopped(), human_only=human_only,
                         only={s.id for s in due}, fetcher_for=lambda src: BudgetedFetcher(self.fetcher, budgets[src.id]),
                         before_source=before, extractor=self.extractor)
            sync = self.writer.sync(self.clock(), self.optout)
        except Exception as e:  # noqa: BLE001 (a database failure is logged against every source of the run)
            self.db.rollback()
            failure = f"{type(e).__name__}: {str(e).splitlines()[0][:200]}"
            sync = None
            a = Alert(f"night_failed:{self.city.id}", "critical", "night_failed",
                      f"Tonight's discovery run failed and will be tried again on the next tick: {failure}")
            self.alerts.raise_(a, now)
            alerts.append(a)
        else:
            self.alerts.resolve(f"night_failed:{self.city.id}", set(), now)
            self._add_night_totals(getattr(self, "_night_date", None) or night or self.cfg.local(now).date(), report)
        summaries = []
        for src in due:
            if src.id not in run_ids:
                per = report.per_source.get(src.id) if report else None
                why = "too close to the end of the window" if per and per.get("skipped") else "not read (stopped or purged)"
                summaries.append({"source": src.id, "skipped": why})
                continue
            per = (report.per_source.get(src.id) if report else None) or {"found": 0, "dropped": 0, "errors": []}
            rows = [r for r in report.rows if src.id in r.sources] if report else []
            held = sum(1 for r in rows if r.decision == "reject" and any("held" in x for x in r.reasons))
            budget = budgets[src.id]
            summary = {
                "source": src.id, "found": per["found"], "dropped": per["dropped"],
                "errors": per["errors"] + ([f"{src.id}: {failure}"] if failure else []),
                "new": sum(1 for r in rows if r.stored == "new"), "changed": sum(1 for r in rows if r.stored == "updated"),
                "published": sum(1 for r in rows if r.decision == "publish"),
                "queued": sum(1 for r in rows if r.decision == "queue"), "held": held,
                "rejected": sum(1 for r in rows if r.decision == "reject") - held,
                "fetches": budget.fetches, "cost_usd": round(budget.cost_micro_usd / 1e6, 4),
                "stopped_reason": budget.spent_reason, "seconds": round(_time.monotonic() - started[src.id], 1),
                "pages": per.get("pages") or {},
                "model": (self.extractor.counts.get(src.id) if self.extractor else None) or {},
                # venue pages skipped because their site or path is not cleared (clearance.py); not errors
                "not_cleared": [u for sid, u, _ in (report.not_cleared if report else []) if sid == src.id],
            }
            if budget.cost_micro_usd:
                record_spend(self.db, company, budget.cost_micro_usd)
            self.db.execute(
                """update discovery_runs set finished_at = ?, fetched = ?, new_count = ?, changed = ?, errors = ?,
                          cost_micro_usd = ?, fetches = ?, published = ?, queued = ?, held = ?, rejected = ?, dropped = ?,
                          stopped_reason = ?, report = ? where id = ?""",
                (_iso(self.clock()), summary["found"], summary["new"], summary["changed"], len(summary["errors"]),
                 budget.cost_micro_usd, budget.fetches, summary["published"], summary["queued"], summary["held"],
                 summary["rejected"], summary["dropped"],
                 f"failed: {failure}" if failure else budget.spent_reason, json.dumps(summary, default=str),
                 run_ids[src.id]))
            mine = source_run_alerts(src.id, summary)
            empty = None if failure else source_empty_alert(self.db, src.id, summary["found"])
            if empty:
                mine.append(empty)
            for a in mine:
                self.alerts.raise_(a, now)
            for prefix in ("source_blocked:", "source_failed:", "source_budget:", "source_empty:"):
                self.alerts.resolve(prefix + src.id, {a.key for a in mine}, now)
            alerts.extend(mine)
            summaries.append(summary)
        if sync is not None:
            summaries.append({"writer": {k: v for k, v in sync.as_dict().items() if v}})
        self.db.commit()
        return summaries

    def _gave_up(self, night: date, start: datetime) -> list[str]:
        """Sources that failed three times this night: not reached, whatever due_sources says now."""
        rows = self.db.execute(
            """select source_key from discovery_runs where city = ? and trigger = 'nightly' and started_at >= ?
                 and stopped_reason like 'failed:%' group by source_key having count(*) >= 3""",
            (self.city.id, _iso(start))).fetchall()
        return [r[0] for r in rows]

    def _add_night_totals(self, night: date, report: RunReport) -> None:
        """Night totals from the run's distinct items (an event seen on three sources counts once)."""
        rows = report.rows
        held = sum(1 for r in rows if r.decision == "reject" and any("held" in x for x in r.reasons))
        add = {"found": report.raw_count, "items": len(rows),
               "published": sum(1 for r in rows if r.decision == "publish"),
               "queued": sum(1 for r in rows if r.decision == "queue"), "held": held,
               "rejected": sum(1 for r in rows if r.decision == "reject") - held}
        row = self.db.execute("select report from discovery_nights where city = ? and night = ?",
                              (self.city.id, night.isoformat())).fetchone()
        rep = (json.loads(row[0]) if isinstance(row[0], str) else row[0]) if row else {}
        tot = rep.get("totals", {})
        for k, v in add.items():
            tot[k] = int(tot.get(k, 0)) + v
        rep["totals"] = tot
        self.db.execute("update discovery_nights set report = ? where city = ? and night = ?",
                        (json.dumps(rep), self.city.id, night.isoformat()))

    # -------------------------------------------------------------- re-checks

    def recheck(self, now: datetime) -> dict[str, Any]:
        self.writer.load_optouts(self.optout)  # a no given during the night counts from here
        budget = SourceBudget(max_fetches=self.cfg.recheck_pages_per_tick, max_seconds=10 * 60)
        results = run_rechecks(self.store, BudgetedFetcher(self.fetcher, budget), self.optout, now,
                               gate=venue_gate(self.city, self.data_dir))
        out: dict[str, int] = {}
        for r in results:
            key = r.action.split(":")[0]
            out[key] = out.get(key, 0) + 1
        out["pages"] = budget.fetches
        return out

    # -------------------------------------------------------------- monitoring

    def _checks(self, now: datetime, sync: SyncReport, src_breakers: dict, city_breaker: dict,
                company: CompanyBudget) -> list[Alert]:
        out: list[Alert] = []
        cid = self.city.id
        tripped = {k for k, v in src_breakers.items() if v["tripped"]}
        for k in tripped:
            v = src_breakers[k]
            out.append(Alert(f"source_breaker:{k}", "critical", "source_breaker",
                             f"{k}: {v['wrong']} of {v['samples']} spot checks wrong in 7 days ({v['rate']:.1%}). "
                             "Everything from it now goes to a person until staff reset the breaker.", v))
        # The alert stands while the source is human-only; it clears when staff reset the breaker.
        still = tripped | {k for k, c in self.writer.controls.items() if c.human_only}
        self.alerts.resolve("source_breaker:", {f"source_breaker:{k}" for k in still}, now)
        if city_breaker["tripped"]:
            out.append(Alert(f"city_breaker:{cid}", "critical", "city_breaker",
                             f"{self.city.name}: {city_breaker['per_100']} corrections per 100 listings this week. "
                             f"Auto-publish now needs {city_breaker['raised_line']:.2f}.", city_breaker))
        else:
            self.alerts.resolve(f"city_breaker:{cid}", set(), now)
        today_key = f"company_budget:{company.day.isoformat()}"
        self.alerts.resolve("company_budget:", {today_key} if company.state != "ok" else set(), now)
        if company.state in ("warn_70", "tripped"):
            sev = "critical" if company.state == "tripped" else "warn"
            out.append(Alert(today_key, sev, "company_budget",
                             f"Discovery model spend today is {company.share:.0%} of the ${company.cap_micro_usd / 1e6:.2f} cap."
                             + (" Extraction is paused except for events in the next 48 hours." if sev == "critical" else ""),
                             {"spend_usd": company.spend_micro_usd / 1e6}))
        viol = optout_violations(self.db)
        if viol:
            out.append(Alert(f"optout_violation:{cid}", "critical", "optout_violation",
                             f"{len(viol)} live listings match an opt-out. They must come down now.", {"items": viol[:20]}))
        else:
            self.alerts.resolve(f"optout_violation:{cid}", set(), now)
        overdue = queue_overdue(self.db, now)
        if overdue:
            out.append(Alert(f"queue_overdue:{cid}", "warn", "queue_overdue",
                             f"{overdue} discovery items in the queue are past their due time.", {"overdue": overdue}))
        else:
            self.alerts.resolve(f"queue_overdue:{cid}", set(), now)
        if sync.errors:
            out.append(Alert(f"writer_errors:{cid}", "warn", "writer_errors",
                             f"The live writer could not write {len(sync.errors)} items.", {"errors": sync.errors[:10]}))
        else:
            self.alerts.resolve(f"writer_errors:{cid}", set(), now)
        check_source_agreement(self.alerts, self.db, cid, self._config_source_ids(), now)
        for a in out:
            self.alerts.raise_(a, now)
        return out

    def _config_source_ids(self) -> list[str]:
        """The id of every source in every city file: the database rows the writer made are shared by all cities.
        This city's own sources come from the loaded config; the other files are read from the config folder."""
        ids = [s.id for s in self.city.sources]
        for path in sorted((CONFIG_DIR / "cities").glob("*.toml")):
            if path.stem == self.city.id:
                continue
            try:
                ids += [s.id for s in load_city(path.stem).sources]
            except Exception:  # noqa: BLE001 (a broken other file must not stop this city's night)
                continue
        return list(dict.fromkeys(ids))

    # -------------------------------------------------------------- the night report

    def finish_night(self, night: date) -> dict[str, Any]:
        now = self.clock()
        start, end = self.cfg.window_bounds(night, now)
        opened = self.db.execute("select started_at from discovery_nights where city = ? and night = ?",
                                 (self.city.id, night.isoformat())).fetchone()
        if opened and opened[0]:
            # A night run by hand (discovery night) starts outside the window: its runs count from when it opened.
            start, end = min(start, datetime.fromisoformat(opened[0])), max(end, now)
        rows = self.db.execute(
            """select source_key, fetched, new_count, changed, published, queued, held, rejected, dropped, errors,
                      cost_micro_usd, fetches, stopped_reason, started_at, finished_at
                 from discovery_runs where city = ? and trigger = 'nightly' and started_at >= ? and started_at < ?
                order by started_at""", (self.city.id, _iso(start), _iso(end))).fetchall()
        sources = [dict(zip(r.keys(), list(r))) for r in rows]
        keys = ("fetched", "new_count", "changed", "published", "queued", "held", "rejected", "dropped", "errors",
                "cost_micro_usd", "fetches")
        totals = {k: sum(int(s[k] or 0) for s in sources) for k in keys}
        nrow = self.db.execute("select report from discovery_nights where city = ? and night = ?",
                               (self.city.id, night.isoformat())).fetchone()
        prior = ((json.loads(nrow[0]) if isinstance(nrow[0], str) else nrow[0]) or {}) if nrow else {}
        distinct = prior.get("totals", {})
        for ours, theirs in (("fetched", "found"), ("published", "published"), ("queued", "queued"), ("held", "held"),
                             ("rejected", "rejected")):
            if theirs in distinct:
                totals[ours] = int(distinct[theirs])  # each item once, however many sources saw it
        pages = page_totals(self.db, self.city.id, _iso(start), _iso(end))
        ran = {r[0] for r in self.db.execute(
            """select source_key from discovery_runs where city = ? and trigger = 'nightly' and started_at >= ?
                 and finished_at is not null and (stopped_reason is null or stopped_reason not like 'failed:%')""",
            (self.city.id, _iso(start))).fetchall()}
        due_left = [s.id for s in self.due_sources(night, start) if s.id not in ran] + \
            [k for k in self._gave_up(night, start) if k not in ran]
        open_q = self.db.execute(
            """select count(*) from verification_queue v join discovery_queue q on q.candidate_id = v.candidate_id
                where v.state <> 'decided'""").fetchone()[0]
        on = [x.id for x in self.city.sources if x.enabled]
        health = source_health(source_run_history(self.db, self.city.id, on, now), on, now)
        report = {
            "city": self.city.id, "night": night.isoformat(), "generated_at": now.isoformat(), "window": [start.isoformat(), end.isoformat()],
            "found": totals["fetched"], "auto_published": totals["published"], "queued": totals["queued"],
            "held": totals["held"], "rejected": totals["rejected"], "dropped_opt_out": totals["dropped"],
            "errors": totals["errors"], "pages_fetched": totals["fetches"], "cost_usd": totals["cost_micro_usd"] / 1e6,
            "new": totals["new_count"], "changed": totals["changed"], "queue_open": open_q,
            "pages_unchanged": pages["unchanged"], "pages": pages, "top_recheck": prior.get("top_recheck"),
            "sources": sources, "not_finished": due_left, "source_health": [asdict(h) for h in health],
            "alerts_open": self.alerts.open_alerts(),
        }
        if due_left:
            a = Alert(f"night_unfinished:{self.city.id}:{night.isoformat()}", "critical", "night_unfinished",
                      f"The {night.isoformat()} night did not reach {', '.join(due_left)} before {self.cfg.window_end}.",
                      {"sources": due_left})
            self.alerts.raise_(a, now)
        else:  # a full night clears the warnings about earlier ones
            self.alerts.resolve(f"night_unfinished:{self.city.id}:", set(), now)
        self.db.execute("update discovery_nights set finished_at = ?, report = ? where city = ? and night = ?",
                        (_iso(now), json.dumps(report, default=str), self.city.id, night.isoformat()))
        write_report_files(self.var_dir / "reports", report)
        return {k: v for k, v in report.items() if k not in ("sources", "alerts_open", "source_health")}


def _sum_counts(counts: dict[str, dict[str, int]]) -> dict[str, int]:
    out: dict[str, int] = {}
    for c in counts.values():
        for k, v in c.items():
            out[k] = out.get(k, 0) + v
    return out


PAGE_UNCHANGED = ("not_modified", "same_text", "lastmod_skip")


def page_totals(db, city: str, start: str, end: str) -> dict[str, Any]:
    """The change checks of a night, from each nightly run's report: pages skipped as unchanged (a 304, the
    same main text, a sitemap date that did not move) and pages that changed, in total and per source."""
    rows = db.execute(
        """select source_key, report from discovery_runs where city = ? and trigger = 'nightly'
             and started_at >= ? and started_at < ? and report is not null""", (city, start, end)).fetchall()
    out: dict[str, Any] = {"unchanged": 0, "changed": 0, "fetched": 0, "by_source": {}}
    for key, rep in rows:
        rep = json.loads(rep) if isinstance(rep, str) else (rep or {})
        pg = rep.get("pages") or {}
        unchanged = sum(int(pg.get(k, 0)) for k in PAGE_UNCHANGED)
        mine = out["by_source"].setdefault(key, {"unchanged": 0, "changed": 0, "fetched": 0})
        for k, v in (("unchanged", unchanged), ("changed", int(pg.get("changed", 0))), ("fetched", int(pg.get("fetched", 0)))):
            mine[k] += v
            out[k] += v
    return out


def write_report_files(folder: Path, report: dict[str, Any]) -> tuple[Path, Path]:
    folder.mkdir(parents=True, exist_ok=True)
    base = folder / f"{report['city']}-{report['night']}"
    j = base.with_suffix(".json")
    j.write_text(json.dumps(report, indent=2, default=str) + "\n")
    m = base.with_suffix(".md")
    m.write_text(render_night(report))
    return j, m


def render_night(r: dict[str, Any]) -> str:
    lines = [
        f"# Plansy discovery: {r['city'].title()}, night of {r['night']}",
        "",
        f"Found {r['found']} items. Auto-published {r['auto_published']}, sent {r['queued']} to a person, "
        f"held {r['held']}, rejected {r['rejected']}, dropped {r['dropped_opt_out']} for opt-outs. "
        f"{r['errors']} errors. {r['pages_fetched']} pages read. Model cost ${r['cost_usd']:.2f}.",
        f"Change checks: {r.get('pages_unchanged', 0)} pages unchanged (a 304, the same main text or the same "
        f"sitemap date: nothing new sent to a model), {(r.get('pages') or {}).get('changed', 0)} changed.",
        "",
        "| Source | Found | Published | Queued | Held | Errors | Pages | Stopped |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for s in r.get("sources", []):
        lines.append(f"| {s['source_key']} | {s['fetched']} | {s['published']} | {s['queued']} | {s['held']} | "
                     f"{s['errors']} | {s['fetches']} | {s['stopped_reason'] or ''} |")
    if r.get("source_health") is not None:
        now = datetime.fromisoformat(r["generated_at"]) if r.get("generated_at") else datetime.now().astimezone()
        rows = [h if isinstance(h, SourceHealth) else SourceHealth(**h) for h in r["source_health"]]
        lines += ["", "## Source health", ""] + render_source_health(rows, now)
    if r.get("top_recheck"):
        t = r["top_recheck"]
        lines += ["", f"Top places re-check: {t.get('selected', 0)} most-viewed places, {t.get('unchanged', 0)} unchanged, "
                      f"{t.get('checked', 0)} changed and read, {t.get('queued', 0)} sent to a person, "
                      f"{t.get('error', 0)} errors."]
    if r.get("not_finished"):
        lines += ["", f"Not reached before the window closed: {', '.join(r['not_finished'])}."]
    if r.get("alerts_open"):
        lines += ["", "## Open alerts", ""] + [f"- {a['severity']}: {a['message']}" for a in r["alerts_open"]]
    return "\n".join(lines) + "\n"


def nights_report(db, city: str, nights: int = 7) -> dict[str, Any]:
    """The last `nights` night reports and their totals (the B26 'done' report)."""
    rows = db.execute(
        """select night, report from discovery_nights where city = ? and finished_at is not null
            order by night desc limit ?""", (city, nights)).fetchall()
    reps = [json.loads(r[1]) if isinstance(r[1], str) else r[1] for r in rows]
    keys = ("found", "auto_published", "queued", "held", "rejected", "errors", "cost_usd", "pages_fetched")
    return {"city": city, "nights": [r["night"] for r in reps],
            "totals": {k: round(sum(float(r.get(k, 0)) for r in reps), 4) for k in keys},
            "per_night": [{k: r.get(k) for k in ("night",) + keys} for r in reps]}
