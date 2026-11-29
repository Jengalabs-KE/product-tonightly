"""Opt-out list: domains, URLs, venues and organisers we never read or show.

Every adapter honours it twice: the fetcher refuses to fetch an opted-out URL,
and BaseAdapter.collect() drops any item that points at one. The takedown
function (store.takedown) adds entries here so future runs stay clean.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from .models import RawItem

KINDS = ("domains", "urls", "venues", "organisers", "place_ids")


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
        elif kind in ("venues", "organisers"):
            value = norm_name(value)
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
        host = host_of(url)
        if any(host == d or host.endswith("." + d) for d in self.domains):
            return True
        nu = norm_url(url)
        return any(nu == u or nu.startswith(u + "/") for u in self.urls)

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
        return None
