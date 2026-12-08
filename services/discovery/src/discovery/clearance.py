"""Which venue sites our public-page reader may read: cleared one by one, by a person.

A venue page (menu, hours, events) is read only when its exact host and its path are on the clearance
list with `cleared = "yes"`. Everything else is skipped before any request: not fetched, not rendered,
not replayed from memory. It is counted and named in the run report, and it is not an error.

The list is a data file, `config/seeds/<city>-clearance.toml`, one `[[site]]` per site:

    [[site]]
    name = "Example Venue"
    host = "www.example-venue.co.ke"       # exact host; a subdomain or look-alike is a different site
    allowed_paths = ["/menu", "/events/"]  # path prefixes, matched by whole segments
    blocked_paths = ["/checkout/"]         # optional: never read, even under an allowed prefix
    robots = "allows all except /wp-admin/"
    terms = "read: no clause bars reading facts"
    checked = "2026-12-03"
    where = "knowledge/research/2026-12-explore-source-facts.md, table B row 13"
    cleared = "yes"                        # "yes" or "no"
    reason = "robots.txt and terms both allow it"

Rules (repo rule 1, plan/19 item 2.5):
- a missing, unreadable or malformed list clears nothing: no venue page is read;
- clearance is per exact host: `www.` is a different host, so is any subdomain or look-alike;
- a redirect is checked again at every hop, so a cleared page that moves to an uncleared host or path is
  not read (`hop_check`);
- clearance never overrides robots.txt, opt-outs, the per-host gap or a block: the fetcher still applies
  every one of those to a cleared site.
"""

from __future__ import annotations

import posixpath
import tomllib
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

from .fetch import Blocked

REQUIRED = ("name", "host", "allowed_paths", "robots", "terms", "checked", "where", "cleared", "reason")


class NotCleared(Blocked):
    """This page's site or path is not cleared for the public-page reader. Skipped, not an error."""

    def __init__(self, url: str, why: str):
        super().__init__(f"{url}: not cleared ({why}); not read")
        self.url = url
        self.why = why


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


def _norm_host(h: str) -> str:
    return (h or "").strip().lower().rstrip(".")


def _norm_path(path: str) -> str | None:
    """The path as a server would see it, or None when it tries to climb out (`..`) or hides a slash."""
    raw = path or "/"
    low = raw.lower()
    if "%2f" in low or "%5c" in low or "\\" in raw:
        return None
    p = unquote(raw)
    if any(seg == ".." for seg in p.split("/")):
        return None
    p = posixpath.normpath(p) if p not in ("", "/") else "/"
    if not p.startswith("/"):
        p = "/" + p
    return p


def _under(path: str, prefix: str) -> bool:
    """`/movies/today` is under `/movies/` and `/movies`; `/moviesx` is under neither."""
    pre = prefix if prefix.startswith("/") else "/" + prefix
    if pre == "/":
        return True
    if pre.endswith("/"):
        return path.startswith(pre) or path == pre.rstrip("/")
    return path == pre or path.startswith(pre + "/")


@dataclass
class Clearance:
    sites: dict[str, Site] = field(default_factory=dict)
    broken: str = ""  # why the list could not be used; then nothing is cleared
    path: Path | None = None

    def why_not(self, url: str) -> str | None:
        """None when the page may be read; otherwise the reason it may not."""
        if self.broken:
            return f"clearance list unusable: {self.broken}"
        try:
            parts = urlsplit(url)
            port = parts.port
        except ValueError:
            return "not a valid address"
        if parts.scheme not in ("http", "https"):
            return "only http and https pages"
        if parts.username or parts.password:
            return "address carries a user name"
        if port is not None and port not in (80, 443):
            return f"port {port} is not cleared"
        host = _norm_host(parts.hostname or "")
        site = self.sites.get(host)
        if site is None:
            return f"{host or 'no host'} is not on the clearance list"
        if not site.cleared:
            return f"{host} is listed but not cleared ({site.reason})"
        path = _norm_path(parts.path)
        if path is None:
            return "path is not plain"
        # barred paths match as plain prefixes, as robots.txt does (stricter than the allowed-path match)
        if any(path.startswith(b) or path == b.rstrip("/") for b in site.blocked_paths):
            return f"{path} is a barred path on {host}"
        if not any(_under(path, a) for a in site.allowed_paths):
            return f"{path} is not a cleared path on {host}"
        return None

    def check(self, url: str) -> None:
        why = self.why_not(url)
        if why:
            raise NotCleared(url, why)

    def hop_check(self, url: str) -> str | None:
        """For the fetcher: checked on every redirect hop."""
        return self.why_not(url)

    def cleared_sites(self) -> list[Site]:
        return [s for s in self.sites.values() if s.cleared]

    def not_cleared_sites(self) -> list[Site]:
        return [s for s in self.sites.values() if not s.cleared]


def _site(entry: Any, i: int) -> Site:
    if not isinstance(entry, dict):
        raise ValueError(f"site {i} is not a table")
    missing = [k for k in REQUIRED if k not in entry]
    if missing:
        raise ValueError(f"site {i} lacks {', '.join(missing)}")
    cleared = entry["cleared"]
    if cleared not in ("yes", "no"):
        raise ValueError(f"site {i}: cleared must be \"yes\" or \"no\"")
    host = _norm_host(str(entry["host"]))
    if not host or "/" in host or ":" in host or "*" in host or " " in host:
        raise ValueError(f"site {i}: host must be one exact host name")
    allowed = entry["allowed_paths"]
    blocked = entry.get("blocked_paths", [])
    if not isinstance(allowed, list) or not all(isinstance(p, str) and p.startswith("/") for p in allowed):
        raise ValueError(f"site {i}: allowed_paths must be a list of paths starting with /")
    if not isinstance(blocked, list) or not all(isinstance(p, str) and p.startswith("/") for p in blocked):
        raise ValueError(f"site {i}: blocked_paths must be a list of paths starting with /")
    if cleared == "yes" and not allowed:
        raise ValueError(f"site {i}: a cleared site needs at least one allowed path")
    checked = entry["checked"]
    if isinstance(checked, str):
        checked = date.fromisoformat(checked)
    if not isinstance(checked, date):
        raise ValueError(f"site {i}: checked must be a date")
    return Site(name=str(entry["name"]), host=host, allowed_paths=list(allowed), blocked_paths=list(blocked),
                robots=str(entry["robots"]), terms=str(entry["terms"]), checked=checked, where=str(entry["where"]),
                cleared=cleared == "yes", reason=str(entry["reason"]))


def parse_clearance(text: str, path: Path | None = None) -> Clearance:
    try:
        data = tomllib.loads(text)
        entries = data.get("site")
        if not isinstance(entries, list) or not entries:
            raise ValueError("no [[site]] entries")
        sites: dict[str, Site] = {}
        for i, e in enumerate(entries, 1):
            s = _site(e, i)
            if s.host in sites:
                raise ValueError(f"site {i}: {s.host} is listed twice")
            sites[s.host] = s
    except (tomllib.TOMLDecodeError, ValueError, TypeError) as e:
        return Clearance(broken=str(e), path=path)
    return Clearance(sites=sites, path=path)


def load_clearance(path: Path) -> Clearance:
    """The clearance list. Missing or broken: a list that clears nothing, with the reason kept."""
    try:
        text = Path(path).read_text()
    except OSError as e:
        return Clearance(broken=f"{path} could not be read ({type(e).__name__})", path=Path(path))
    return parse_clearance(text, Path(path))


class GatedFetcher:
    """The fetcher the venue-page reader uses: the clearance list first, then every rule of the fetcher it
    wraps. The page itself and every redirect hop must be cleared; a page that ends anywhere else is not
    read. Anything else (link checks, robots.txt, the per-host gap) is the wrapped fetcher's."""

    def __init__(self, inner, clearance: Clearance):
        self.inner = inner
        self.clearance = clearance
        try:
            import inspect

            self._hops = "hop_check" in inspect.signature(inner.get).parameters
        except (TypeError, ValueError):
            self._hops = False

    def get(self, url: str, headers: dict[str, str] | None = None):
        self.clearance.check(url)
        refused: dict[str, str] = {}

        def hop(u: str) -> str | None:
            why = self.clearance.why_not(u)
            if why and not refused:
                refused.update(url=u, why=why)
            return why

        if not self._hops:
            # fail closed: a fetcher that cannot check each redirect hop is never used for venue pages
            raise NotCleared(url, "the fetcher cannot check redirect hops, so no venue page is read through it")
        try:
            resp = self.inner.get(url, headers=headers, hop_check=hop)
        except Blocked as e:
            if refused:
                raise NotCleared(url, f"redirects to {refused['url']}, which is not cleared: {refused['why']}") from e
            raise
        final = resp.final_url or url
        why = self.clearance.why_not(final)
        if why:
            raise NotCleared(url, f"ends at {final}, which is not cleared: {why}")
        return resp

    def __getattr__(self, name: str):
        return getattr(self.inner, name)
