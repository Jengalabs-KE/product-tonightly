"""The gate: a live request to Meetup is made only when every condition holds.

1. discovery's site list opens Meetup for this job alone (`sites.no_parser_site(url, job)` is None for this job's
   source id, and the config check `sites.check_source(..., job=...)` accepts the pages). Today the Meetup entry
   names no job, so the committed job reads nothing.
2. The job's own `enabled = true`.
3. Terms verdict "allowed", or "not checked" with a filled permission record. "forbidden" is never opened,
   whatever `enabled` or the permission record say.
4. The source is not purged (kill switch), paused or opted out, Meetup is not on the opt-out list, and the
   host is not resting after an earlier pushback.
5. robots.txt, read through discovery's PoliteFetcher, allows every listed page.

Conditions 1 to 4 need no network. Condition 5 reads robots.txt only, and only when 1 to 4 hold.
Any failure stops the run with its reasons and no event-page request.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from urllib.parse import urlsplit

from discovery import sites
from discovery.fetch import MAX_CRAWL_DELAY, ROBOTS_AGENT, PoliteFetcher
from discovery.optout import OptOutList, host_of
from discovery.store import Store

from .config import BASE_URL, JobConfig


@dataclass
class GateResult:
    reasons: list[str] = field(default_factory=list)
    robots_checked: bool = False

    @property
    def open(self) -> bool:
        return not self.reasons


def site_reasons(cfg: JobConfig) -> list[str]:
    """Condition 1: discovery's own guard. Checked for Meetup itself and for every listed page."""
    out: list[str] = []
    for url in (BASE_URL, *cfg.pages):
        s = sites.no_parser_site(url, cfg.source_id)
        if s is not None:
            out.append(f"{url}: discovery's site list says {s.name} is never read ({s.why_not})")
            break
    if not out:
        try:
            sites.check_source(cfg.source_id, "meetup", {"urls": [BASE_URL, *cfg.pages]}, job=cfg.source_id)
        except sites.SiteNotAllowed as e:
            out.append(f"discovery's config check refuses the source: {e}")
    return out


def terms_reasons(cfg: JobConfig) -> list[str]:
    """Condition 3. A forbidden verdict is final: nothing in this job can open it."""
    v = cfg.terms.verdict
    if v == "forbidden":
        return ["Meetup's robots.txt or terms forbid this reading (verdict 'forbidden'); "
                "neither enabled nor a permission record opens it"]
    if v == "allowed":
        return []
    if v == "not checked":
        if cfg.permission.filled:
            return []
        return ["Meetup's terms are 'not checked' and the permission record (who, date, where) is empty"]
    return [f"unknown terms verdict {v!r}"]


def stop_reasons(cfg: JobConfig, store: Store, optout: OptOutList, now: datetime, stopped: set[str] | None) -> list[str]:
    """Condition 4: kill switch, pause, opt-outs and resting hosts."""
    out: list[str] = []
    # `purge-source` always writes a takedown row, even before the source has a row of its own.
    recorded = store.db.execute(
        "select 1 from discovery_takedowns where target_kind = 'source' and target = ?", (cfg.source_id,)
    ).fetchone() is not None
    if recorded or cfg.source_id in store.purged_sources():
        out.append(f"{cfg.source_id} is purged by the kill switch (discovery purge-source)")
    if cfg.source_id in (stopped or set()):
        out.append(f"{cfg.source_id} is paused or opted out by staff")
    store.load_optouts_into(optout)
    blocked = [u for u in (BASE_URL, *cfg.pages) if optout.url_blocked(u)]
    if blocked:
        out.append(f"opted out or taken down: {', '.join(blocked)}")
    host = host_of(BASE_URL)
    until = store.host_blocks(now).get(host)
    if until is not None:
        out.append(f"{host} pushed back earlier; resting until {until.isoformat()}")
    return out


def offline_gate(cfg: JobConfig, store: Store, optout: OptOutList, now: datetime,
                 stopped: set[str] | None = None) -> GateResult:
    """Conditions 1 to 4, all of them, so the report names every reason at once. No network."""
    reasons = site_reasons(cfg)
    if not cfg.enabled:
        reasons.append("the job is switched off (enabled = false in config/meetup.toml)")
    reasons += terms_reasons(cfg)
    reasons += stop_reasons(cfg, store, optout, now, stopped)
    return GateResult(reasons=reasons)


def robots_gate(cfg: JobConfig, fetcher: PoliteFetcher, result: GateResult) -> GateResult:
    """Condition 5, only after 1 to 4 hold: read robots.txt once through the polite fetcher and check every page.
    The fetcher treats an unreadable robots.txt (error, 401, 403, 5xx, login wall, bot check) as "fetch nothing"."""
    if not result.open:
        return result
    parts = urlsplit(BASE_URL)
    robots = fetcher._robots_for(parts.scheme, parts.netloc)  # the fetcher's own cached RFC 9309 reader
    result.robots_checked = True
    status = next((line.rsplit("-> ", 1)[-1] for line in reversed(fetcher.log) if "/robots.txt" in line), None)
    if host_of(BASE_URL) in fetcher._blocked_hosts:
        result.reasons.append(f"robots.txt answered with a pushback (HTTP {status}); the source stops")
        return result
    if robots is None or status is None or not robots.can_fetch(ROBOTS_AGENT, BASE_URL):
        # The fetcher reads an unreadable robots.txt as "Disallow: /", so the site root is refused too.
        why = f"HTTP {status}" if status else "no answer"
        result.reasons.append(f"robots.txt could not be read or disallows everything ({why}); nothing is fetched")
        return result
    delay = robots.crawl_delay(ROBOTS_AGENT)
    if delay and delay > MAX_CRAWL_DELAY:
        result.reasons.append(f"robots.txt asks for {delay:.0f} s between requests; more than we wait")
    for url in cfg.pages:
        if not robots.can_fetch(ROBOTS_AGENT, url):
            result.reasons.append(f"{url}: disallowed by robots.txt")
    return result
