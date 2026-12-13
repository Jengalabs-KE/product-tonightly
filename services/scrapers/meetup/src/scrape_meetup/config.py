"""The job's own settings, read from config/meetup.toml and checked before anything runs."""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from discovery.models import SourceType

from . import SOURCE_ID

JOB_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG = JOB_ROOT / "config" / "meetup.toml"

VERDICTS = ("allowed", "forbidden", "not checked")
MIN_GAP_SECONDS = 10.0
MAX_REQUESTS_CEILING = 100
MEETUP_HOST = "meetup.com"
BASE_URL = "https://www.meetup.com/"


class ConfigError(ValueError):
    """The job's settings break a rule; nothing runs."""


@dataclass(frozen=True)
class TermsRecord:
    verdict: str
    checked_on: str
    robots_url: str
    terms_url: str
    robots: str
    terms: str


@dataclass(frozen=True)
class Permission:
    who: str = ""
    date: str = ""
    where: str = ""

    @property
    def filled(self) -> bool:
        return all(v.strip() for v in (self.who, self.date, self.where))


@dataclass(frozen=True)
class JobConfig:
    source_id: str
    licence: str
    source_type: SourceType
    enabled: bool
    pages: tuple[str, ...]
    max_requests: int
    gap_seconds: float
    terms: TermsRecord
    permission: Permission = field(default_factory=Permission)


def is_meetup(url: str) -> bool:
    h = (urlsplit(url).hostname or "").lower().rstrip(".")
    return h == MEETUP_HOST or h.endswith("." + MEETUP_HOST)


def parse_config(data: dict) -> JobConfig:
    src, crawl, terms, perm = (data.get(k) or {} for k in ("source", "crawl", "terms", "permission"))
    source_id = str(src.get("id", ""))
    if source_id != SOURCE_ID:
        raise ConfigError(f"source id must be {SOURCE_ID!r}, not {source_id!r}")
    licence = str(src.get("licence", "")).strip()
    if not licence:
        raise ConfigError("a licence class is required")
    enabled = src.get("enabled", False)
    if not isinstance(enabled, bool):
        raise ConfigError("enabled must be true or false")
    pages = crawl.get("pages", [])
    if not isinstance(pages, list) or not all(isinstance(p, str) for p in pages):
        raise ConfigError("pages must be a list of URLs")
    for p in pages:
        if urlsplit(p).scheme != "https" or not is_meetup(p):
            raise ConfigError(f"{p}: only https pages on meetup.com belong in this job")
        if urlsplit(p).query:
            raise ConfigError(f"{p}: no query strings (robots.txt bars Meetup's search filters)")
    max_requests = crawl.get("max_requests", 30)
    if isinstance(max_requests, bool) or not isinstance(max_requests, int) or not 1 <= max_requests <= MAX_REQUESTS_CEILING:
        raise ConfigError(f"max_requests must be a whole number from 1 to {MAX_REQUESTS_CEILING}")
    gap = crawl.get("gap_seconds", 15)
    if isinstance(gap, bool) or not isinstance(gap, (int, float)) or not gap >= MIN_GAP_SECONDS:
        raise ConfigError(f"gap_seconds must be at least {MIN_GAP_SECONDS:.0f}")
    verdict = str(terms.get("verdict", "")).strip().lower()
    if verdict not in VERDICTS:
        raise ConfigError(f"terms verdict must be one of {', '.join(VERDICTS)}")
    return JobConfig(
        source_id=source_id,
        licence=licence,
        source_type=SourceType(src.get("source_type", "structured_markup")),
        enabled=enabled,
        pages=tuple(dict.fromkeys(pages)),
        max_requests=max_requests,
        gap_seconds=float(gap),
        terms=TermsRecord(
            verdict=verdict,
            checked_on=str(terms.get("checked_on", "")),
            robots_url=str(terms.get("robots_url", "")),
            terms_url=str(terms.get("terms_url", "")),
            robots=str(terms.get("robots", "")),
            terms=str(terms.get("terms", "")),
        ),
        permission=Permission(
            who=str(perm.get("who", "")), date=str(perm.get("date", "")), where=str(perm.get("where", "")),
        ),
    )


def load_config(path: Path | str | None = None) -> JobConfig:
    return parse_config(tomllib.loads(Path(path or DEFAULT_CONFIG).read_text()))
