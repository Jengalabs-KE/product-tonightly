"""One run of the listings job: gate each site, crawl the ones that pass, then discovery's pipeline.

Collected records go through discovery's own cleaning, de-duplication (the same event from two sites becomes
one item with both source links), scoring, takedown filter and store. A stopped or failing site never stops
the others.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from discovery.config import CityConfig, SourceConfig, load_city
from discovery.fetch import PoliteFetcher, Transport
from discovery.optout import OptOutList
from discovery.pipeline import RunReport
from discovery.pipeline import run as pipeline_run
from discovery.store import Store

from .adapters import ADAPTERS, register
from .config import SiteConfig
from .fetching import NoFetch, SiteFetcher
from .gate import config_gate, network_gate


@dataclass
class SiteResult:
    name: str
    source_id: str
    status: str = "stopped"          # stopped | ran
    reasons: list[str] = field(default_factory=list)
    requests: list[str] = field(default_factory=list)
    found: int = 0
    errors: list[str] = field(default_factory=list)


@dataclass
class JobReport:
    dry_run: bool
    sites: list[SiteResult]
    pipeline: RunReport | None = None

    def render(self) -> str:
        mode = "DRY RUN, nothing saved" if self.dry_run else "saved"
        lines = [f"Nairobi listings job ({mode})"]
        for s in self.sites:
            if s.status == "stopped":
                lines.append(f"- {s.name} ({s.source_id}): STOPPED before any listing request: " + "; ".join(s.reasons))
            else:
                lines.append(f"- {s.name} ({s.source_id}): read {len(s.requests)} pages, found {s.found} records")
                lines.extend(f"    ! {e}" for e in s.errors)
        p = self.pipeline
        if p is not None:
            c = p.counts()
            lines.append(f"Records: {p.raw_count} raw -> {len(p.rows)} items, {len(p.merges)} merged. "
                         f"Publish {c['publish']}, person check {c['queue']}, reject or hold {c['reject']}.")
            for r in p.rows:
                lines.append(f"  [{r.decision}] {r.title} | {r.when} | "
                             f"{r.venue or '-'} | sources: {', '.join(r.sources)}")
        else:
            lines.append("Records: none (no site passed the gate).")
        return "\n".join(lines)


def source_for(site: SiteConfig) -> SourceConfig:
    """The discovery source for a site. Discovery's own `enabled` is true here only because this job's gate
    has already decided; the site's switch is `site.enabled` in this job's config."""
    return SourceConfig(id=site.source_id, adapter=ADAPTERS[site.reader].name, source_type=site.source_type,
                        licence=site.licence, risk_tier="medium", onboarded=False, enabled=True,
                        options={"site": site, "name": f"Listing site: {site.name}"})


def run_job(
    sites: list[SiteConfig],
    *,
    store: Store,
    transport: Transport,
    optout: OptOutList,
    now: datetime,
    dry_run: bool = True,
    only: str | None = None,
    stopped: set[str] | None = None,
    city: CityConfig | None = None,
    sleep: Callable[[float], None] | None = None,
    clock: Callable[[], float] | None = None,
    data_dir: Path | None = None,
    human_only: set[str] | None = None,
    known_venues: list[Any] | None = None,
    read_clock: Callable[[], datetime] | None = None,
) -> JobReport:
    """`read_clock`: the time for the shared limit of one read an hour per page (default: the wall clock)."""
    register()
    city = city or load_city("nairobi")
    stopped = set(stopped or ())
    store.load_optouts_into(optout)
    purged = store.purged_sources()
    chosen = [s for s in sites if only in (None, "all", s.name, s.source_id)]
    results: dict[str, SiteResult] = {}
    fetchers: dict[str, SiteFetcher] = {}
    passing: list[SiteConfig] = []
    for site in chosen:
        res = results[site.source_id] = SiteResult(site.name, site.source_id)
        res.reasons = config_gate(site, purged=purged, stopped=stopped, optout=optout)
        if res.reasons:
            continue
        polite = PoliteFetcher(transport=transport, optout=optout, min_interval=site.gap_seconds)
        store.join(polite, read_clock)  # the hourly limit, the resting hosts and the opt-outs of every other reader
        if sleep is not None:
            polite.sleep = sleep
        if clock is not None:
            polite.clock = clock
        fetchers[site.source_id] = SiteFetcher(site, polite)
        passing.append(site)

    report = JobReport(dry_run=dry_run, sites=list(results.values()))
    if not passing:
        return report

    def before_source(src: SourceConfig) -> bool:
        store.load_optouts_into(optout)  # a no given while the sites before it were read
        site = next(s for s in passing if s.source_id == src.id)
        why = network_gate(site, fetchers[src.id], (read_clock or (lambda: datetime.now(timezone.utc)))())
        results[src.id].reasons = why
        return not why

    job_city = replace(city, sources=[source_for(s) for s in passing], browser_allow=[])  # never a browser
    p = pipeline_run(
        job_city, "all", store=store, fetcher=NoFetch(), optout=optout, now=now, data_dir=data_dir or Path("."),
        dry_run=dry_run, link_check=False, known_venues=known_venues, stopped=stopped, human_only=human_only,
        fetcher_for=lambda src: fetchers[src.id], before_source=before_source,
    )
    for sid, f in fetchers.items():
        r = results[sid]
        r.requests = list(f.requested)
        per = p.per_source.get(sid) or {}
        if per.get("skipped") or (sid not in p.sources):
            r.status = "stopped"
            if not r.reasons:
                r.reasons = [e for e in p.errors if e.startswith(sid)] or ["not read by the pipeline"]
            continue
        r.status = "ran"
        r.found = int(per.get("found", 0))
        r.errors = list(per.get("errors", []))
        if f.stopped:
            r.errors.append(f"{sid}: site stopped for the rest of this run: {f.stopped}")
    report.pipeline = p
    return report
