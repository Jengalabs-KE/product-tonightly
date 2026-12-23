"""Opt-out list: domains, URLs, venues, organisers and social handles we never read or show.

Every adapter honours it twice: the fetcher refuses to fetch an opted-out URL,
and BaseAdapter.collect() drops any item that points at one. The takedown
function (store.takedown) adds entries here so future runs stay clean.

Links are compared by the one shared rule in optout_link.py. The staff console stores opt-outs in lower
case, so paths are compared without case.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from .models import RawItem
from .optout_link import domain_covers, link_covered, profile_covered

KINDS = ("domains", "urls", "venues", "organisers", "place_ids", "handles", "terms")  # terms: search-trend takedowns
SOCIAL_HOSTS = ("instagram.com", "facebook.com", "tiktok.com", "x.com", "twitter.com", "threads.net")


def norm_name(name: str | None) -> str:
    """Lowercase, no accents, no punctuation, single spaces."""
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", " ", s.lower())
    return " ".join(s.split())


def host_of(url: str | None) -> str:
    if not url:
        return ""
    host = urlsplit(url if "://" in url else f"https://{url}").hostname or ""
    return host.lower().removeprefix("www.")


def norm_handle(handle: str | None) -> str:
    """A social handle as `name`: no @, no profile URL around it, lower case."""
    if not handle:
        return ""
    h = handle.strip()
    if "/" in h:
        parts = urlsplit(h if "://" in h else f"https://{h}")
        h = (parts.path.strip("/").split("/") or [""])[0]
    return h.lstrip("@").lower()


def handle_of(url: str | None) -> str:
    """The account a social profile or post URL belongs to, or ''."""
    if not url:
        return ""
    host = host_of(url)
    if not any(host == s or host.endswith("." + s) for s in SOCIAL_HOSTS):
        return ""
    return norm_handle(url)


def norm_url(url: str | None) -> str:
    """URL without scheme, www, query string, fragment or trailing slash."""
    if not url:
        return ""
    parts = urlsplit(url if "://" in url else f"https://{url}")
    host = (parts.hostname or "").lower().removeprefix("www.")
    return f"{host}{parts.path.rstrip('/')}"


@dataclass
class OptOutList:
    domains: set[str] = field(default_factory=set)
    urls: set[str] = field(default_factory=set)
    venues: set[str] = field(default_factory=set)
    organisers: set[str] = field(default_factory=set)
    place_ids: set[str] = field(default_factory=set)
    handles: set[str] = field(default_factory=set)
    terms: set[str] = field(default_factory=set)  # search terms taken down (search_trends.py)
    path: Path | None = None

    @classmethod
    def load(cls, path: Path | str | None) -> "OptOutList":
        if path is None:
            return cls()
        p = Path(path)
        if not p.exists():
            return cls(path=p)
        data = json.loads(p.read_text())
        out = cls(path=p)
        for kind in KINDS:
            for entry in data.get(kind, []):
                value = entry["value"] if isinstance(entry, dict) else entry
                out.add(kind, value)
        return out

    def add(self, kind: str, value: str) -> None:
        if kind not in KINDS:
            raise ValueError(f"unknown opt-out kind {kind!r}")
        if kind == "domains":
            value = host_of(value) or value.lower()
        elif kind == "urls":
            value = norm_url(value)
        elif kind in ("venues", "organisers", "terms"):
            value = norm_name(value)
        elif kind == "handles":
            value = norm_handle(value)
        getattr(self, kind).add(value)

    def save(self) -> None:
        if self.path is None:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        data = {kind: sorted(getattr(self, kind)) for kind in KINDS}
        self.path.write_text(json.dumps(data, indent=2) + "\n")

    def url_blocked(self, url: str | None) -> bool:
        if not url:
            return False
        if any(domain_covers(d, url) for d in self.domains):
            return True
        # This list keeps no query, so an opt-out for /page?id=1 stops /page with any query.
        nu = norm_url(url)
        if any(link_covered(u, url) or link_covered(u, nu) for u in self.urls):
            return True
        h = handle_of(url)
        return bool(h) and h in self.handles

    def handle_blocked(self, handle: str | None) -> bool:
        h = norm_handle(handle)
        return bool(h) and h in self.handles

    def profile_blocked(self, instagram: str | None) -> bool:
        """An Instagram field (`@name`, `name` or a profile link), against handles and account links."""
        return self.handle_blocked(instagram) or any(profile_covered(u, instagram) for u in self.urls)

    def venue_blocked(self, name: str | None) -> bool:
        return bool(name) and norm_name(name) in self.venues

    def organiser_blocked(self, name: str | None) -> bool:
        return bool(name) and norm_name(name) in self.organisers

    def item_blocked(self, raw: RawItem) -> str | None:
        """Why this raw item must be dropped, or None."""
        f = raw.fields
        for key in ("url", "ticket_url", "website", "source_url"):
            if self.url_blocked(f.get(key)):
                return f"opted-out link in {key}"
        if self.url_blocked(raw.url):
            return "opted-out source URL"
        for key in ("venue_name", "name"):
            if self.venue_blocked(f.get(key)):
                return "opted-out venue"
        if self.organiser_blocked(f.get("organiser")):
            return "opted-out organiser"
        if f.get("google_place_id") and f["google_place_id"] in self.place_ids:
            return "opted-out place"
        if self.profile_blocked(f.get("instagram")):
            return "opted-out social handle"
        return None

    def record_blocked(self, item) -> str | None:
        """The same check on a clean Event or Place, just before it is published."""
        links = [getattr(item, "ticket_url", None), getattr(item, "website", None)] + [s.url for s in item.sources]
        for u in links:
            if self.url_blocked(u):
                return "opted-out link"
        if self.venue_blocked(getattr(item, "venue_name", None)) or self.venue_blocked(getattr(item, "name", None)):
            return "opted-out venue"
        if self.organiser_blocked(getattr(item, "organiser", None)):
            return "opted-out organiser"
        if getattr(item, "google_place_id", None) and item.google_place_id in self.place_ids:
            return "opted-out place"
        if self.profile_blocked(getattr(item, "instagram", None)):
            return "opted-out social handle"
        return None
