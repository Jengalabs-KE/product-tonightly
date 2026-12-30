"""One weekly run: every cleared page, fetched politely, change-checked, read by rules, loaded.

Order per run: the source switch first (paused or opted out: no request at all), then each cleared
page. A page that is not cleared is named in the report and never asked for. A block on one host stops
that host only. A dry run fetches and reads but writes nothing.
"""

from __future__ import annotations

from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from discovery.fetch import Blocked, FetchError, ReadRecently, SourceBlocked

from . import facts as facts_mod
from . import load
from .fetching import PageMemory, fetch_if_changed
from .sites import SiteList
from .text import page_text

KEEP_HASH = ("written", "unchanged")  # only these outcomes let the page be skipped next run
Connect = Callable[[], AbstractContextManager[Any]]


@dataclass
class PageResult:
    url: str
    kind: str
    venue: str
    state: str  # read | unchanged | read_recently | blocked | failed | stopped_host | written | no_match | review | ...
    note: str = ""
    hours: dict[str, list[str]] = field(default_factory=dict)
    items: int = 0
    left_out: int = 0


@dataclass
class Report:
    state: str = "ok"  # ok | source_off | no_list | stopped
    message: str = ""
    pages: list[PageResult] = field(default_factory=list)
    not_cleared: list[tuple[str, str]] = field(default_factory=list)

    def lines(self, dry_run: bool) -> list[str]:
        out = [f"Venue sites job ({'DRY RUN, nothing saved' if dry_run else 'saved'})"]
        if self.message:
            out.append(self.message)
        for p in self.pages:
            extra = []
            if p.hours:
                extra.append(f"hours for {len(p.hours)} days")
            if p.items:
                extra.append(f"{p.items} menu items")
            if p.left_out:
                extra.append(f"{p.left_out} left out (not certain)")
            out.append(f"- {p.venue} [{p.kind}] {p.url}: {p.state}" + (f" ({', '.join(extra)})" if extra else "")
                       + (f" - {p.note}" if p.note else ""))
        if self.not_cleared:
            out.append(f"NOT CLEARED, NOT READ ({len(self.not_cleared)})")
            out += [f"  {what}: {why}" for what, why in self.not_cleared]
        return out


def run(sites: SiteList, fetcher: Any, memory: PageMemory, *, connect: Connect | None = None, dry_run: bool = False,
        source_on: Callable[[], bool] | None = None, data_dir: Path | None = None) -> Report:
    report = Report(not_cleared=sites.not_cleared())
    if not sites.usable:
        report.state, report.message = "no_list", "Site list not usable, nothing read: " + "; ".join(sites.errors[:5])
        return report
    if source_on is not None and not source_on():
        report.state, report.message = "source_off", "The venue_site source is paused or opted out: no request made."
        return report
    if connect is None and not dry_run:
        raise ValueError("a database connection is needed unless this is a dry run")
    stopped: set[str] = set()
    for page in sites.pages():
        site = sites.site_for(page.url.split("/")[2])
        res = PageResult(page.url, page.kind, page.venue, "read")
        report.pages.append(res)
        if site is None or site.host in stopped:
            res.state, res.note = "stopped_host", "this host stopped earlier in the run"
            continue
        if getattr(getattr(fetcher, "optout", None), "venue_blocked", lambda _n: False)(page.venue):
            res.state, res.note = "blocked", "venue opted out"
            continue
        try:
            got = fetch_if_changed(fetcher, page.url, memory)
        except SourceBlocked as exc:
            stopped.add(site.host)
            res.state, res.note = "blocked", str(exc)
            continue
        except ReadRecently as exc:  # another job read it within the hour: the next run looks again
            res.state, res.note = "read_recently", str(exc)
            continue
        except Blocked as exc:
            res.state, res.note = "blocked", str(exc)
            continue
        except FetchError as exc:
            res.state, res.note = "failed", str(exc)
            continue
        if got.status == "unchanged":
            res.state = "unchanged"
            continue
        text = page_text(got.html, page.url, data_dir)
        found = facts_mod.extract(got.html, text.markdown, page.url, page.kind)
        res.hours, res.items, res.left_out = found.hours, len(found.items), found.left_out
        if dry_run:
            continue
        try:
            with connect() as conn:  # type: ignore[misc]
                written = load.write(conn, site, page, found, got.page_hash)
                conn.commit()
        except load.SourceOff as exc:
            report.state, report.message = "stopped", f"Stopped: {exc}. Nothing more written."
            memory.data.pop(page.url, None)  # read again next time
            break
        except Exception as exc:
            if getattr(exc, "sqlstate", None) == "55000":  # the database refused a stopped source
                report.state, report.message = "stopped", "Stopped: the database refused the venue_site source (55000)."
                memory.data.pop(page.url, None)
                break
            memory.data.pop(page.url, None)  # a load error: read again next time
            raise
        res.state = written.outcome
        if written.outcome not in KEEP_HASH:
            memory.data.pop(page.url, None)  # no_match, review, empty, kept menu...: load it again next run
    if not dry_run:
        memory.save()
    return report
