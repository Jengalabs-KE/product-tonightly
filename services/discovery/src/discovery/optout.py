"""Opt-out list: domains, URLs, venues, organisers and social handles we never read or show.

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
from urllib.parse import unquote_to_bytes, urlsplit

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


_SCHEME = re.compile(r"^(?:[a-z][a-z0-9+.-]*:(?=[\\/]))?[\\/]+", re.I)
_ESCAPES = re.compile(r"(?:%[0-9a-f]{2})+", re.I)


def _read_escapes(m: re.Match[str]) -> str:
    raw = unquote_to_bytes(m.group())
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("latin-1")  # as older sites write them


def _plain(text: str) -> str:
    """Escapes read (a few rounds: an escape can itself be escaped), one form per accented letter, lower case."""
    for _ in range(5):
        text, before = _ESCAPES.sub(_read_escapes, text), text
        if text == before:
            break
    return unicodedata.normalize("NFC", text).lower()


def _plain_host(host: str) -> str:
    """One spelling per host: letters, not their "xn--" code; no "www.", no closing dot. A leading "*." stays."""
    text = unicodedata.normalize("NFKC", _plain(host)).replace("\u3002", ".")
    text = "".join(c for c in text if unicodedata.category(c) != "Cf")
    labels = []
    for label in text.rstrip(".").split("."):
        if label.startswith("xn--"):
            try:
                label = label[4:].encode("ascii").decode("punycode")
            except (UnicodeError, ValueError):
                pass  # not a real code: compared as it is
        labels.append(label)
    out = ".".join(labels)
    star = "*." if out.startswith("*.") else ""
    return star + out.lstrip("*.").removeprefix("www.")


def _no_dots(path: str) -> str:
    """"/a/../bar" is "/bar", as a browser or a server reads it."""
    out: list[str] = []
    for part in path.split("/")[1:]:
        if part == "..":
            out = out[:-1]
        elif part != ".":
            out.append(part)
    return "/" + "/".join(out) if out else ""


def optout_form(url: str | None) -> tuple[str, str]:
    """(host, path) in the one spelling opt-outs and pages are compared in: no scheme, "www.", port, query or
    fragment; escapes read, lower case, "\\" as "/", no doubled or closing slash, no closing "*". Two spellings
    that could be one page are treated as one: this may block a little more, never less. The Ask's page reader
    keeps the same rules (services/agents/src/live/opt-out.ts)."""
    if not url:
        return "", ""
    parts = urlsplit("https://" + _SCHEME.sub("", url.strip()))
    path = _no_dots(re.sub(r"[\\/]+", "/", _plain(parts.path))).rstrip("/* \t\r\n\xa0")
    # Kept escaped, so a saved entry reads back the same.
    return _plain_host(parts.hostname or ""), path.replace("?", "%3f").replace("#", "%23")


def _in_domain(host: str, domain: str) -> bool:
    return host == domain or host.endswith("." + domain)


def _covers(entry: str, host: str, path: str) -> bool:
    """A stored URL opt-out ("host/path", or "*.host/path" for its subdomains too) covers this page."""
    ehost, slash, rest = entry.partition("/")
    same = _in_domain(host, ehost[2:]) if ehost.startswith("*.") else host == ehost
    return same and (path == slash + rest or path.startswith(slash + rest + "/"))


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
            value = optout_form(value.replace("\\", "/"))[0].removeprefix("*.")  # a domain covers its subdomains anyway
        elif kind == "urls":
            host, path = optout_form(value.replace("\\", "/"))
            value = host + path if host.removeprefix("*.") else ""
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
        for reading in {url, url.replace("\\", "/")}:
            host, path = optout_form(reading)
            if any(_in_domain(host, d) for d in self.domains) or any(_covers(u, host, path) for u in self.urls):
                return True
        if any(domain_covers(d, url) for d in self.domains) or any(link_covered(u, url) for u in self.urls):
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
