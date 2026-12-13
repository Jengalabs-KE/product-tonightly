"""The job's own settings: one block per listing site in `config/sites.toml`.

Each block carries the source id, licence class, the on/off switch (`enabled`, false as shipped), start URLs,
the request cap per run, the gap between requests, the terms record and the permission record.
"""

from __future__ import annotations

import re
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from discovery.models import SourceType

PACKAGE_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG = PACKAGE_ROOT / "config" / "sites.toml"

MIN_GAP_SECONDS = 10.0  # never closer than this between two requests to one site
VERDICTS = ("allowed", "forbidden", "not checked")
READERS = ("jsonld", "rss")
SOURCE_IDS = {"kenyabuzz": "scrape:kenyabuzz", "nairobinow": "scrape:nairobinow", "myjiji": "scrape:myjiji"}


class ConfigError(ValueError):
    """The sites file is wrong. Nothing runs."""


@dataclass(frozen=True)
class Terms:
    verdict: str            # allowed | forbidden | not checked
    checked_on: str         # date the robots.txt and terms were read
    links: tuple[str, ...]  # what was read
    clause: str             # the clause, or why it could not be read, in a line or two


@dataclass(frozen=True)
class Permission:
    """Written permission from the site, recorded by Nilay. Empty as shipped."""

    who: str = ""    # who agreed, by role and organisation (no personal contact details)
    date: str = ""   # when
    where: str = ""  # where the written permission is kept

    @property
    def filled(self) -> bool:
        return bool(self.who.strip() and self.date.strip() and self.where.strip())


@dataclass(frozen=True)
class SiteConfig:
    name: str
    source_id: str
    reader: str                 # jsonld (schema.org Event) or rss (the site's own feed)
    source_type: SourceType
    licence: str
    enabled: bool
    hosts: tuple[str, ...]
    start_urls: tuple[str, ...]
    max_requests: int
    gap_seconds: float
    terms: Terms
    permission: Permission = field(default_factory=Permission)
    feed_only: bool = False     # read the start URLs (feeds) and nothing else on the site
    follow: str = ""            # same-host paths (a regex) of event pages to follow from a start page

    def host_allowed(self, url: str) -> bool:
        h = (urlsplit(url).hostname or "").lower().rstrip(".").removeprefix("www.")
        return any(h == x or h.endswith("." + x) for x in self.hosts)


def _str_list(v, what: str) -> tuple[str, ...]:
    if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v):
        raise ConfigError(f"{what} must be a list of strings")
    return tuple(x.strip() for x in v)


def parse_site(raw: dict) -> SiteConfig:
    name = str(raw.get("name", "")).strip()
    if name not in SOURCE_IDS:
        raise ConfigError(f"unknown site {name!r}; this job reads only {', '.join(SOURCE_IDS)}")
    sid = raw.get("source_id")
    if sid != SOURCE_IDS[name]:
        raise ConfigError(f"{name}: source_id must be {SOURCE_IDS[name]!r}, not {sid!r}")
    reader = raw.get("reader")
    if reader not in READERS:
        raise ConfigError(f"{name}: reader must be one of {READERS}")
    enabled = raw.get("enabled")
    if not isinstance(enabled, bool):
        raise ConfigError(f"{name}: enabled must be true or false")
    try:
        gap = float(raw.get("gap_seconds"))
        cap = int(raw.get("max_requests"))
    except (TypeError, ValueError) as e:
        raise ConfigError(f"{name}: gap_seconds and max_requests must be numbers") from e
    if not gap >= MIN_GAP_SECONDS:
        raise ConfigError(f"{name}: gap_seconds must be at least {MIN_GAP_SECONDS:.0f}")
    if cap < 1:
        raise ConfigError(f"{name}: max_requests must be at least 1")
    t = raw.get("terms") or {}
    verdict = t.get("verdict")
    if verdict not in VERDICTS:
        raise ConfigError(f"{name}: terms.verdict must be one of {VERDICTS}")
    terms = Terms(verdict, str(t.get("checked_on", "")), _str_list(t.get("links", []), f"{name}: terms.links"),
                  str(t.get("clause", "")).strip())
    p = raw.get("permission") or {}
    permission = Permission(str(p.get("who", "")), str(p.get("date", "")), str(p.get("where", "")))
    hosts = tuple(h.lower().removeprefix("www.") for h in _str_list(raw.get("hosts"), f"{name}: hosts"))
    starts = _str_list(raw.get("start_urls"), f"{name}: start_urls")
    follow = str(raw.get("follow", ""))
    if follow:
        re.compile(follow)
    site = SiteConfig(
        name=name, source_id=sid, reader=reader, source_type=SourceType(raw.get("source_type")),
        licence=str(raw.get("licence", "")).strip(), enabled=enabled, hosts=hosts, start_urls=starts,
        max_requests=cap, gap_seconds=gap, terms=terms, permission=permission,
        feed_only=bool(raw.get("feed_only", False)), follow=follow,
    )
    if not site.licence:
        raise ConfigError(f"{name}: licence is required")
    for u in starts:
        if urlsplit(u).scheme != "https" or not site.host_allowed(u):
            raise ConfigError(f"{name}: start URL {u} must be https on {', '.join(hosts)}")
    if site.feed_only and site.follow:
        raise ConfigError(f"{name}: a feed-only site follows no links")
    return site


def load_sites(path: Path | str | None = None) -> list[SiteConfig]:
    data = tomllib.loads(Path(path or DEFAULT_CONFIG).read_text())
    sites = [parse_site(s) for s in data.get("site", [])]
    names = [s.name for s in sites]
    if len(set(names)) != len(names):
        raise ConfigError("a site is listed twice")
    return sites
