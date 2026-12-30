"""Opt-out list: domains, URLs, venues, organisers and social handles we never read or show.

Every adapter honours it twice: the fetcher refuses to fetch an opted-out URL,
and BaseAdapter.collect() drops any item that points at one. The takedown
function (store.takedown) adds entries here so future runs stay clean.

Links are compared by the one shared rule in optout_link.py.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from .models import RawItem
from .optout_link import account_of, domain_covers, domain_of, link_covered, one_luma, profile_covered, social_part, url_key

KINDS = ("domains", "urls", "venues", "organisers", "place_ids", "handles", "terms")  # terms: search-trend takedowns
ORGANISER_OPTED_OUT = "organiser_opted_out"  # set by an adapter that checks the name and then forgets it (Luma)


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
    return host.lower().rstrip(".").removeprefix("www.")


def norm_handle(handle: str | None) -> str:
    """A social handle as `name`: no @, no profile URL around it, lower case. '' for a link that names no account."""
    h = (handle or "").strip()
    return account_of(h) if "/" in h or "\\" in h else h.lstrip("@").lower()


def norm_url(url: str | None) -> str:
    """URL without scheme, www, query string, fragment or trailing slash. lu.ma/x is luma.com/x: one event."""
    if not url:
        return ""
    parts = urlsplit(url if "://" in url else f"https://{url}")
    host = (parts.hostname or "").lower().removeprefix("www.")
    return f"{one_luma(host)}{parts.path.rstrip('/')}"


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
        if kind == "handles" and "/" in url_key(value) and not norm_handle(value):
            kind = "urls"  # a link that names no account (/profile.php?id=7) stops that link only
        if kind == "domains":
            value = domain_of(value)
        elif kind == "urls":
            value = url_key(value)  # with the parameters that name the page; it reads back the same
        elif kind in ("venues", "organisers", "terms"):
            value = norm_name(value)
        elif kind == "handles":
            value = norm_handle(value)
        if value or kind not in ("domains", "urls"):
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
        # A "\\" before the first "/" is read two ways, as part of the host or as a "/": both are checked.
        for reading in {url, url.replace("\\", "%5c")}:
            if any(domain_covers(d, reading) for d in self.domains) or any(link_covered(u, reading) for u in self.urls):
                return True
        return self._handle_listed(social_part(url))

    def _handle_listed(self, name: str) -> bool:
        # A list saved before optout-p1 may hold a path word ("profile.php") as a name. It still blocks as it did.
        return bool(name) and name in self.handles

    def handle_blocked(self, handle: str | None) -> bool:
        return self._handle_listed(norm_handle(handle)) or self._handle_listed(social_part(handle))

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
        if ORGANISER_OPTED_OUT in raw.flags or self.organiser_blocked(f.get("organiser")):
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
