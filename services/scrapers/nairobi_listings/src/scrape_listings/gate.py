"""The gate: a site gets a live request only when every condition holds.

1. discovery's `sites.no_parser_site(url)` names none of its start URLs (that guard is never weakened here);
2. `enabled = true`;
3. terms verdict `allowed`, or `not checked` with a filled permission record. `forbidden` is never opened;
4. the source is not purged (kill switch), paused or opted out;
5. its robots.txt can be read and allows the start URLs (checked last, by the site's PoliteFetcher).

Conditions 1 to 4 need no network. Any failure stops that site, with the reasons in the run report, before any
listing request. Other sites carry on.
"""

from __future__ import annotations

from datetime import datetime

from discovery import sites as discovery_sites
from discovery.optout import OptOutList, host_of

from .config import SiteConfig
from .fetching import SiteFetcher


def config_gate(site: SiteConfig, *, purged: set[str], stopped: set[str], optout: OptOutList) -> list[str]:
    """Why this site may not run (conditions 1 to 4), or an empty list."""
    why: list[str] = []
    for url in site.start_urls:
        never = discovery_sites.no_parser_site(url)
        if never is not None:
            why.append(f"{url} is on {never.name}, which discovery never reads ({never.why_not})")
    if site.terms.verdict == "forbidden":
        why.append("robots.txt or the terms forbid reading it; this is never opened by a permission record "
                   "or by switching it on")
    elif site.terms.verdict == "not checked" and not site.permission.filled:
        why.append("terms not checked and no written permission recorded (who agreed, date, where kept)")
    if not site.enabled:
        why.append("switched off (enabled = false)")
    if site.source_id in purged:
        why.append("purged by the kill switch (discovery purge-source)")
    if site.source_id in stopped:
        why.append("paused or opted out by staff")
    blocked = [u for u in site.start_urls if optout.url_blocked(u)]
    if blocked:
        why.append(f"opted out: {', '.join(blocked)}")
    return why


def network_gate(site: SiteConfig, fetcher: SiteFetcher, now: datetime) -> list[str]:
    """Condition 5, after 1 to 4 passed: a resting host, then robots.txt. Reads robots.txt only."""
    why: list[str] = []
    for url in site.start_urls:
        until = fetcher.polite.cooldowns.get(host_of(url))
        if until is not None and now < until:
            why.append(f"{host_of(url)} pushed back before; resting until {until.isoformat()}")
            continue
        reason = fetcher.robots_check(url)
        if reason:
            why.append(reason)
    if why:
        fetcher.stop("; ".join(why))
    return why
