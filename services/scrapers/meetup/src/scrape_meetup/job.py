"""One run of the Meetup job: gate, then the Crawlee loop through the polite fetcher, then discovery's pipeline.

Live mode: nothing is requested unless the gate (gate.py) opens; robots.txt is the only request before then.
Fixtures mode: saved pages are read from a folder; the network is never touched. The kill switch, pauses,
opt-outs and takedowns still apply in fixtures mode.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field, replace
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from discovery.config import CONFIG_DIR, CityConfig, SourceConfig, load_city
from discovery.fetch import FetchError, PoliteFetcher, Response, Transport, urllib_transport
from discovery.optout import OptOutList, norm_url
from discovery.pipeline import RunReport, run
from discovery.store import Store, _under_url

from .adapter import ADAPTER_NAME, register
from .config import JobConfig
from .crawl import CrawlOutcome
from .gate import GateResult, offline_gate, robots_gate, stop_reasons


class OfflineOnly(FetchError):
    """Fixtures mode asked for a page that is not in the fixtures. Never fetched."""


@dataclass
class FixtureReader:
    """Serves saved pages from `<dir>/pages/index.json` ({url: file}). No network, ever."""

    root: Path
    index: dict[str, str] = field(default_factory=dict)

    @classmethod
    def load(cls, root: Path | str) -> "FixtureReader":
        root = Path(root)
        p = root / "pages" / "index.json"
        return cls(root, json.loads(p.read_text()) if p.exists() else {})

    def get(self, url: str) -> Response:
        name = self.index.get(url)
        if name is None:
            raise OfflineOnly(f"{url}: not in the fixtures; fixtures mode never uses the network")
        return Response(url=url, status=200, text=(self.root / "pages" / name).read_text(), content_type="text/html",
                        final_url=url)


@dataclass
class JobReport:
    mode: str                     # "live" or "fixtures"
    dry_run: bool
    gate: GateResult
    outcome: CrawlOutcome = field(default_factory=CrawlOutcome)
    pipeline: RunReport | None = None
    notes: dict[str, int] = field(default_factory=dict)

    @property
    def ran(self) -> bool:
        return self.pipeline is not None

    def summary(self) -> str:
        lines = [f"Meetup job ({self.mode}{', dry run' if self.dry_run else ''})"]
        if not self.ran:
            lines.append("STOPPED before any event-page request:")
            lines += [f"  - {r}" for r in self.gate.reasons]
            lines.append(f"robots.txt read: {'yes' if self.gate.robots_checked else 'no'}; event-page requests: 0")
            return "\n".join(lines)
        if self.mode == "fixtures" and self.gate.reasons:
            lines.append("Live gate is closed (fixtures mode reads no network):")
            lines += [f"  - {r}" for r in self.gate.reasons]
        p = self.pipeline
        c = p.counts()
        lines.append(f"page requests: {self.outcome.requests} ({self.outcome.event_pages} event pages)"
                     + (" from fixtures, no network" if self.mode == "fixtures" else ""))
        if self.outcome.stopped:
            lines.append(f"run stopped early: {self.outcome.stopped}")
        lines.append(f"events found: {p.raw_count}; publish {c['publish']}, queue {c['queue']}, reject {c['reject']}")
        for what, why in p.dropped:
            lines.append(f"  not kept: {what}: {why}")
        for e in p.errors:
            lines.append(f"  note: {e}")
        seen = self.notes.get("pages_with_attendance_not_kept", 0)
        if seen:
            lines.append(f"pages showing a number of people going: {seen} (not kept: no field holds it)")
        for r in p.rows:
            lines.append(f"  {r.decision:7} {r.confidence:.2f}  {r.when:16} {r.title} @ {r.venue}")
        return "\n".join(lines)


def job_city(cfg: JobConfig, options: dict[str, Any], city: CityConfig | None = None) -> CityConfig:
    """Nairobi's settings (box, areas, rules) with this job's one source. The source is on inside this run
    only; whether the run may read anything live is the gate's call, not this flag's."""
    base = city or load_city("nairobi", CONFIG_DIR)
    src = SourceConfig(id=cfg.source_id, adapter=ADAPTER_NAME, source_type=cfg.source_type, licence=cfg.licence,
                       risk_tier="high", onboarded=False, enabled=True, options=options)
    return replace(base, sources=[src])


def run_job(
    cfg: JobConfig,
    *,
    store: Store,
    optout: OptOutList,
    now: datetime,
    dry_run: bool = True,
    fixtures: Path | str | None = None,
    transport: Transport = urllib_transport,
    sleep: Callable[[float], None] | None = None,
    clock: Callable[[], float] | None = None,
    stopped: set[str] | None = None,
    city: CityConfig | None = None,
    read_clock: Callable[[], datetime] | None = None,
) -> JobReport:
    """`read_clock`: the time for the shared limit of one read an hour per page (default: the wall clock)."""
    register()
    if fixtures is not None:
        return _run_fixtures(cfg, Path(fixtures), store=store, optout=optout, now=now, dry_run=dry_run,
                             stopped=stopped, city=city)
    gate = offline_gate(cfg, store, optout, now, stopped)
    report = JobReport(mode="live", dry_run=dry_run, gate=gate)
    if not gate.open:
        return report
    extra: dict[str, Any] = {}
    if sleep is not None:
        extra["sleep"] = sleep
    if clock is not None:
        extra["clock"] = clock
    fetcher = PoliteFetcher(transport=transport, optout=optout, job=cfg.source_id, min_interval=cfg.gap_seconds,
                            cooldowns=store.host_blocks(now), **extra)
    store.join(fetcher, read_clock)  # the hourly limit, the resting hosts and the opt-outs of every other reader
    robots_gate(cfg, fetcher, gate)
    if not gate.open:
        return report
    options: dict[str, Any] = {"job": cfg, "getter": fetcher, "start": list(cfg.pages),
                               "outcome": report.outcome, "notes": report.notes, "blocked_pages": []}
    report.pipeline = run(job_city(cfg, options, city), cfg.source_id, store=store, fetcher=fetcher, optout=optout,
                          now=now, data_dir=Path(fixtures or "."), dry_run=dry_run, link_check=False, stopped=stopped)
    _hide_blocked(report, options, store, optout, now, dry_run)
    return report


def _run_fixtures(cfg: JobConfig, root: Path, *, store: Store, optout: OptOutList, now: datetime, dry_run: bool,
                  stopped: set[str] | None, city: CityConfig | None) -> JobReport:
    """Offline: the same loop and parser over saved pages. Kill switch, pauses and opt-outs still stop it."""
    gate = offline_gate(cfg, store, optout, now, stopped)  # reported only: fixtures never go live
    report = JobReport(mode="fixtures", dry_run=dry_run, gate=gate)
    hard = stop_reasons(cfg, store, optout, now, stopped)
    hard = [r for r in hard if "resting until" not in r]  # a resting host does not matter offline
    if hard:
        report.gate = GateResult(reasons=hard)
        return report
    reader = FixtureReader.load(root)
    options: dict[str, Any] = {"job": cfg, "getter": reader, "start": list(reader.index),
                               "outcome": report.outcome, "notes": report.notes, "blocked_pages": []}
    refuse = _refusing_transport
    report.pipeline = run(job_city(cfg, options, city), cfg.source_id, store=store,
                          fetcher=PoliteFetcher(transport=refuse, optout=optout), optout=optout, now=now,
                          data_dir=root, dry_run=dry_run, link_check=False, stopped=stopped)
    _hide_blocked(report, options, store, optout, now, dry_run)
    return report


def _hide_blocked(report: JobReport, options: dict[str, Any], store: Store, optout: OptOutList, now: datetime,
                  dry_run: bool) -> None:
    """A record already stored for an event page dropped because its organiser or group is opted out is hidden
    too (a takedown of that page). Not on a dry run. Nothing here names the organiser."""
    if dry_run:
        return
    pages = list(dict.fromkeys(options.get("blocked_pages", [])))
    if not pages:
        return
    # Match in Python, as Store.takedown(url=...) does: payload is jsonb on Postgres, so no SQL `like` on it.
    links: list[str] = []
    for row in store.db.execute("select id, payload from discovery_items where visibility != 'taken_down'").fetchall():
        p = row["payload"]
        p = json.loads(p) if isinstance(p, (str, bytes)) else p
        found = [p.get("ticket_url"), p.get("website")] + [s.get("url") for s in p.get("sources", [])]
        links += [norm_url(u) for u in found if u]
    for url in pages:
        target = norm_url(url)
        if any(_under_url(link, target) for link in links):
            store.takedown(optout, now, reason="organiser or group opted out", requested_by="scrape:meetup", url=url)


def _refusing_transport(url: str, headers: dict[str, str], timeout: float) -> Response:
    raise OfflineOnly(f"{url}: fixtures mode never uses the network")
