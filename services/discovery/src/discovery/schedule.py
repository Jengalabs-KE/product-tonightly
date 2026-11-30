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
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any, Callable, Iterator
from zoneinfo import ZoneInfo

from .budget import BudgetedFetcher, CompanyBudget, SourceBudget, load_company_budget, record_spend
from .config import CityConfig, SourceConfig
from .fetch import Fetcher
from .freshness import run_rechecks
from .monitor import (
    Alert,
    AlertBook,
    Notifier,
    breaker_states,
    optout_violations,
    queue_overdue,
    source_empty_alert,
    source_run_alerts,
)
from .optout import OptOutList
from .pipeline import RunReport, run
from .store import Store, _iso
from .writer import LiveWriter, SyncReport

CADENCE_DAYS = {"nightly": 1, "daily": 1, "weekly": 7, "monthly": 30}
NOT_CRAWLED = {"submissions", "vendor", "whatsapp_posters"}  # B31 writes submissions to the queue itself; B27 owns vendor files


@dataclass
class ScheduleConfig:
    window_start: time = time(0, 0)
    window_end: time = time(6, 0)
    tz: ZoneInfo | None = None             # server time; None = the machine's local zone
    finish_margin_minutes: int = 10        # do not start a source this close to the window's end
    recheck_pages_per_tick: int = 150
    tick_gap_minutes: int = 60
    budget: dict[str, Any] = field(default_factory=lambda: {"max_fetches": 300, "max_minutes": 45, "max_cost_usd": 0.5})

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
        self.writer.ensure_sources(now)
        self.writer.load_optouts(self.optout)
        raised: list[Alert] = []
        raised += self._heartbeat(now)
        src_breakers, city_breaker = breaker_states(self.db, self.writer.city_uuid, now)
        company = load_company_budget(self.db, now.date())
        out["breakers"] = {"sources": src_breakers, "city": city_breaker}
        from .extract import Extractor

        self.extractor = Extractor(self.store, self.provider, company)

        night = force_night or self.cfg.night_of(now)
        if night is not None:
            self._open_night(night, now)
            due = self.due_sources(night, now)
            if due:
                out["sources"] = self.run_sources(due, "nightly", src_breakers, city_breaker, company, raised,
                                                  None if force_night is not None else night)
            if not self.due_sources(night, self.clock()):
                out["sweep"] = self.store.sweep(self.clock())
        out["model"] = self.extractor.flush(self.clock(), self.city.tz)
        out["rechecks"] = self.recheck(self.clock())
        sync = self.writer.sync(self.clock(), self.optout)
        out["writer"] = sync.as_dict()
        raised += self._checks(self.clock(), sync, src_breakers, city_breaker, company)
        closing = self.cfg.last_night(self.clock())
        if force_night is None and self._night_open(closing):
            out["night_report"] = self.finish_night(closing)
        out["alerts"] = [a.key for a in raised]
        self.db.commit()
        return out

    def _heartbeat(self, now: datetime) -> list[Alert]:
        wid = f"discovery:{self.city.id}"
        row = self.db.execute("select seen_at from worker_heartbeats where worker_id = ?", (wid,)).fetchone()
        self.db.execute(
            """insert into worker_heartbeats (worker_id, seen_at) values (?, ?)
               on conflict (worker_id) do update set seen_at = excluded.seen_at, updated_at = now()""", (wid, _iso(now)))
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
        stopped = self.writer.stopped()
        for s in self.city.sources:
            if not s.enabled or s.adapter in NOT_CRAWLED or s.id in stopped:
                continue
            days = CADENCE_DAYS.get(str(s.options.get("cadence", "nightly")), 1)
            row = self.db.execute(
                """select max(started_at) from discovery_runs
                    where source_key = ? and city = ? and trigger = 'nightly' and finished_at is not null""",
                (s.id, self.city.id)).fetchone()
            last = datetime.fromisoformat(row[0]) if row and row[0] else None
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
            ctl = self.writer.controls[src.id]
            run_ids[src.id] = self.db.execute(
                """insert into discovery_runs (source_id, source_key, city, trigger, started_at) values (?, ?, ?, ?, ?)
                   returning id""", (ctl.uuid, src.id, self.city.id, trigger, _iso(self.clock()))).fetchone()[0]
            self.db.commit()
            budgets[src.id] = SourceBudget.from_options(self.cfg.budget, src.options)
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
            failure = f"the run failed ({type(e).__name__}: {str(e).splitlines()[0]})"
            sync = None
        summaries = []
        for src in due:
            if src.id not in run_ids:
                summaries.append({"source": src.id, "skipped": "too close to the end of the window"})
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
            }
            if budget.cost_micro_usd:
                record_spend(self.db, company, budget.cost_micro_usd)
            self.db.execute(
                """update discovery_runs set finished_at = ?, fetched = ?, new_count = ?, changed = ?, errors = ?,
                          cost_micro_usd = ?, fetches = ?, published = ?, queued = ?, held = ?, rejected = ?, dropped = ?,
                          stopped_reason = ?, report = ? where id = ?""",
                (_iso(self.clock()), summary["found"], summary["new"], summary["changed"], len(summary["errors"]),
                 budget.cost_micro_usd, budget.fetches, summary["published"], summary["queued"], summary["held"],
                 summary["rejected"], summary["dropped"], budget.spent_reason, json.dumps(summary, default=str),
                 run_ids[src.id]))
            mine = source_run_alerts(src.id, summary)
            empty = source_empty_alert(self.db, src.id, summary["found"])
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

    # -------------------------------------------------------------- re-checks

    def recheck(self, now: datetime) -> dict[str, Any]:
        budget = SourceBudget(max_fetches=self.cfg.recheck_pages_per_tick, max_seconds=10 * 60)
        results = run_rechecks(self.store, BudgetedFetcher(self.fetcher, budget), self.optout, now)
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
        self.alerts.resolve("source_breaker:", {f"source_breaker:{k}" for k in tripped}, now)
        if city_breaker["tripped"]:
            out.append(Alert(f"city_breaker:{cid}", "critical", "city_breaker",
                             f"{self.city.name}: {city_breaker['per_100']} corrections per 100 listings this week. "
                             f"Auto-publish now needs {city_breaker['raised_line']:.2f}.", city_breaker))
        else:
            self.alerts.resolve(f"city_breaker:{cid}", set(), now)
        if company.state != "ok":
            sev = "critical" if company.state == "tripped" else "warn"
            out.append(Alert(f"company_budget:{company.day.isoformat()}", sev, "company_budget",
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
        for a in out:
            self.alerts.raise_(a, now)
        return out

    # -------------------------------------------------------------- the night report

    def finish_night(self, night: date) -> dict[str, Any]:
        now = self.clock()
        start, end = self.cfg.window_bounds(night, now)
        rows = self.db.execute(
            """select source_key, fetched, new_count, changed, published, queued, held, rejected, dropped, errors,
                      cost_micro_usd, fetches, stopped_reason, started_at, finished_at
                 from discovery_runs where city = ? and trigger = 'nightly' and started_at >= ? and started_at < ?
                order by started_at""", (self.city.id, _iso(start), _iso(end))).fetchall()
        sources = [dict(zip(r.keys(), list(r))) for r in rows]
        keys = ("fetched", "new_count", "changed", "published", "queued", "held", "rejected", "dropped", "errors",
                "cost_micro_usd", "fetches")
        totals = {k: sum(int(s[k] or 0) for s in sources) for k in keys}
        due_left = [s.id for s in self.due_sources(night, start)]
        open_q = self.db.execute(
            """select count(*) from verification_queue v join discovery_queue q on q.candidate_id = v.candidate_id
                where v.state <> 'decided'""").fetchone()[0]
        report = {
            "city": self.city.id, "night": night.isoformat(), "window": [start.isoformat(), end.isoformat()],
            "found": totals["fetched"], "auto_published": totals["published"], "queued": totals["queued"],
            "held": totals["held"], "rejected": totals["rejected"], "dropped_opt_out": totals["dropped"],
            "errors": totals["errors"], "pages_fetched": totals["fetches"], "cost_usd": totals["cost_micro_usd"] / 1e6,
            "new": totals["new_count"], "changed": totals["changed"], "queue_open": open_q,
            "sources": sources, "not_finished": due_left,
            "alerts_open": self.alerts.open_alerts(),
        }
        if due_left:
            a = Alert(f"night_unfinished:{self.city.id}:{night.isoformat()}", "critical", "night_unfinished",
                      f"The {night.isoformat()} night did not reach {', '.join(due_left)} before {self.cfg.window_end}.",
                      {"sources": due_left})
            self.alerts.raise_(a, now)
        self.db.execute("update discovery_nights set finished_at = ?, report = ? where city = ? and night = ?",
                        (_iso(now), json.dumps(report, default=str), self.city.id, night.isoformat()))
        write_report_files(self.var_dir / "reports", report)
        return {k: v for k, v in report.items() if k not in ("sources", "alerts_open")}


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
        "",
        "| Source | Found | Published | Queued | Held | Errors | Pages | Stopped |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for s in r.get("sources", []):
        lines.append(f"| {s['source_key']} | {s['fetched']} | {s['published']} | {s['queued']} | {s['held']} | "
                     f"{s['errors']} | {s['fetches']} | {s['stopped_reason'] or ''} |")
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
