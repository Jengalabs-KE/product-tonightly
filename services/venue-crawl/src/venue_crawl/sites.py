"""The venue sites this job may read: cleared one by one, by a person (repo rule 1, DECISIONS 46).

The list is `config/sites.toml`, one `[[site]]` per site, in the same shape as the discovery reader's
clearance list (ps205, `services/discovery/config/seeds/nairobi-clearance.toml`) plus the pages to read:

    [[site]]
    name = "Example Venue"
    host = "www.example-venue.co.ke"       # exact host: "www." or any subdomain is a different site
    allowed_paths = ["/menu", "/hours/"]   # path prefixes, matched by whole segments
    blocked_paths = ["/checkout/"]         # never read, even under an allowed prefix
    robots = "allows all except /wp-admin/"
    terms = "read: no clause bars reading facts"
    checked = "2026-12-03"
    where = "knowledge/research/2026-12-explore-source-facts.md, table B row 13"
    cleared = "yes"                        # "yes" or "no"
    reason = "robots.txt and terms both allow it"

    [[site.page]]
    url = "https://www.example-venue.co.ke/menu"
    kind = "menu"                          # hours | menu | prices
    venue = "Example Venue"                # optional: the place this page is about (default: the site's name)

Rules:
- a missing, unreadable or malformed list clears nothing: no page is read, and the run says why;
- a page is read only if its exact host is a cleared site and its path is allowed and not blocked;
- the site's own robots.txt is the one other address the job may ask for;
- clearance never overrides robots.txt, opt-outs, the per-host gap or a block (the fetcher applies those).
"""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

REQUIRED = ("name", "host", "allowed_paths", "robots", "terms", "checked", "where", "cleared", "reason")
KINDS = ("hours", "menu", "prices")
ROBOTS_PATH = "/robots.txt"


@dataclass(frozen=True)
class Page:
    url: str
    kind: str
    venue: str


@dataclass
class Site:
    name: str
    host: str
    allowed_paths: list[str]
    blocked_paths: list[str]
    robots: str
    terms: str
    checked: date
    where: str
    cleared: bool
    reason: str
    pages: list[Page] = field(default_factory=list)


def norm_host(host: str | None) -> str:
    return (host or "").strip().lower().rstrip(".")


def norm_path(path: str) -> str | None:
    """The path as the server sees it, or None when it climbs out (`..`) or hides a slash."""
    raw = path or "/"
    low = raw.lower()
    if "%2f" in low or "%5c" in low or "\\" in raw:
        return None
    p = unquote(raw)
    if any(seg == ".." for seg in p.split("/")):
        return None
    return p if p.startswith("/") else "/" + p


def under(path: str, prefix: str) -> bool:
    """`path` is `prefix` or below it, by whole segments ("/menu" covers "/menu/drinks", not "/menus")."""
    prefix = prefix.rstrip("/") or "/"
    if prefix == "/":
        return True
    return path == prefix or path.startswith(prefix + "/")


@dataclass
class SiteList:
    sites: list[Site] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def usable(self) -> bool:
        return not self.errors

    def site_for(self, host: str | None) -> Site | None:
        if not self.usable:
            return None
        h = norm_host(host)
        return next((s for s in self.sites if s.host == h), None)

    def check(self, url: str) -> tuple[bool, str]:
        """(may this exact URL be asked for, why not). Robots.txt of a cleared site is allowed."""
        if not self.usable:
            return False, "the site list is missing or broken, so nothing is cleared"
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https"):
            return False, "only http and https"
        if parts.username or parts.password or parts.port not in (None, 80, 443):
            return False, "an address with a login or an unusual port is never read"
        site = self.site_for(parts.hostname)
        if site is None:
            return False, f"{norm_host(parts.hostname)} is not on the site list"
        if not site.cleared:
            return False, f"{site.host} is not cleared ({site.reason})"
        path = norm_path(parts.path)
        if path is None:
            return False, "the path tries to leave its folder"
        if path == ROBOTS_PATH:
            return True, ""
        if any(under(path, b) for b in site.blocked_paths):
            return False, f"{path} is a blocked path of {site.host}"
        if not any(under(path, a) for a in site.allowed_paths):
            return False, f"{path} is not under an allowed path of {site.host}"
        return True, ""

    def pages(self) -> list[Page]:
        """Every listed page of every cleared site whose URL passes the check."""
        return [p for s in self.sites if s.cleared for p in s.pages if self.check(p.url)[0]]

    def not_cleared(self) -> list[tuple[str, str]]:
        """(site or page, why) for everything listed that will not be read, for the run report."""
        out: list[tuple[str, str]] = []
        for s in self.sites:
            if not s.cleared:
                out.append((s.host, s.reason))
                continue
            for p in s.pages:
                ok, why = self.check(p.url)
                if not ok:
                    out.append((p.url, why))
        return out


def _site(raw: dict[str, Any], n: int) -> tuple[Site | None, list[str]]:
    errs = [f"site {n}: missing {k!r}" for k in REQUIRED if k not in raw]
    if errs:
        return None, errs
    cleared = raw["cleared"]
    if cleared not in ("yes", "no"):
        return None, [f"site {n}: cleared must be \"yes\" or \"no\""]
    host = norm_host(raw["host"])
    if not host or "/" in host or ":" in host:
        return None, [f"site {n}: host must be a bare host name"]
    paths = raw["allowed_paths"]
    blocked = raw.get("blocked_paths", [])
    if not isinstance(paths, list) or not isinstance(blocked, list):
        return None, [f"site {n}: allowed_paths and blocked_paths must be lists"]
    if cleared == "yes" and any(norm_path(p) in (None, "/") for p in paths):
        return None, [f"site {n}: a cleared site names its paths; \"/\" or an odd path is too wide"]
    try:
        checked = raw["checked"] if isinstance(raw["checked"], date) else date.fromisoformat(str(raw["checked"]))
    except ValueError:
        return None, [f"site {n}: checked must be a date (YYYY-MM-DD)"]
    pages = []
    for m, pg in enumerate(raw.get("page", []), 1):
        if not isinstance(pg, dict) or "url" not in pg or pg.get("kind") not in KINDS:
            return None, [f"site {n} page {m}: needs url and kind ({', '.join(KINDS)})"]
        if norm_host(urlsplit(pg["url"]).hostname) != host:
            return None, [f"site {n} page {m}: the page is on another host than the site"]
        pages.append(Page(pg["url"], pg["kind"], str(pg.get("venue") or raw["name"])))
    return Site(str(raw["name"]), host, [str(p) for p in paths], [str(b) for b in blocked], str(raw["robots"]),
                str(raw["terms"]), checked, str(raw["where"]), cleared == "yes", str(raw["reason"]), pages), []


def load(path: Path | str | None) -> SiteList:
    """Read the site list. Any problem at all clears nothing (errors are kept for the run report)."""
    if path is None or not Path(path).exists():
        return SiteList(errors=[f"no site list at {path}"])
    try:
        data = tomllib.loads(Path(path).read_text())
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as exc:
        return SiteList(errors=[f"site list unreadable: {type(exc).__name__}"])
    raw_sites = data.get("site")
    if not isinstance(raw_sites, list):
        return SiteList(errors=["site list has no [[site]] entries"])
    sites, errors, seen = [], [], set()
    for n, raw in enumerate(raw_sites, 1):
        site, errs = _site(raw, n) if isinstance(raw, dict) else (None, [f"site {n}: not a table"])
        errors += errs
        if site is not None:
            if site.host in seen:
                errors.append(f"site {n}: {site.host} is listed twice")
            seen.add(site.host)
            sites.append(site)
    return SiteList(sites, errors) if not errors else SiteList(errors=errors)
