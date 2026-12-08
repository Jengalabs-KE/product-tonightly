"""Settings of the trends job, from `config/trends/<city>.toml`.

The pace has limits in code that the file cannot pass: at most 500 requests a day, and at least 30
seconds between two requests. A value past a limit is pulled back to it (and said in `notes`).
"""

from __future__ import annotations

import re
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from zoneinfo import ZoneInfo

from ..config import CONFIG_DIR

TRENDS_CONFIG_DIR = CONFIG_DIR / "trends"

HARD_MAX_REQUESTS_PER_DAY = 500   # no config value can raise the daily cap past this
MIN_WAIT_FLOOR_SECONDS = 30.0     # no config value can make a wait shorter than this
DEFAULT_REQUESTS_PER_DAY = 300
DEFAULT_MIN_WAIT = 30.0
DEFAULT_MAX_WAIT = 180.0

SOURCE_ID = "ig:trends"
ADAPTER = "ig_trends"
LICENCE = "instagram_own_session_d46"   # our provenance tag: read with Nilay's own session under decision 46

_TAG = re.compile(r"^[a-z0-9_]{2,60}$")
_ID = re.compile(r"^[a-z0-9][a-z0-9_-]{1,60}$")
_HANDLE = re.compile(r"^[a-z0-9._]{1,30}$")
_LOCATION = re.compile(r"^[0-9]{1,24}$")
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


@dataclass
class Venue:
    id: str                       # our own short name for the venue's rows
    name: str
    place_id: str | None = None   # Plansy place uuid; only then do counts go to ranking.record_buzz
    location_id: str | None = None  # the venue's Instagram location page id
    handle: str | None = None     # the venue's own business account
    area: str | None = None


@dataclass
class Pace:
    max_requests_per_day: int = DEFAULT_REQUESTS_PER_DAY
    max_requests_per_run: int = 40
    max_run_minutes: float = 50.0
    min_wait_seconds: float = DEFAULT_MIN_WAIT
    max_wait_seconds: float = DEFAULT_MAX_WAIT
    max_posts_per_target: int = 50
    count_days: int = 2           # today and yesterday (local days)


@dataclass
class TrendsConfig:
    city: str
    enabled: bool = False
    source_id: str = SOURCE_ID
    timezone: str = "Africa/Nairobi"
    user_env: str = "PLANSY_TRENDS_IG_USER"
    hashtags: list[str] = field(default_factory=list)
    venues: list[Venue] = field(default_factory=list)
    pace: Pace = field(default_factory=Pace)
    notes: list[str] = field(default_factory=list)
    path: Path | None = None

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)


def clamp_pace(raw: dict, notes: list[str]) -> Pace:
    p = Pace()
    cap = int(raw.get("max_requests_per_day", DEFAULT_REQUESTS_PER_DAY))
    if cap > HARD_MAX_REQUESTS_PER_DAY:
        notes.append(f"max_requests_per_day {cap} is above the hard ceiling; using {HARD_MAX_REQUESTS_PER_DAY}")
        cap = HARD_MAX_REQUESTS_PER_DAY
    p.max_requests_per_day = max(cap, 0)
    p.max_requests_per_run = max(min(int(raw.get("max_requests_per_run", p.max_requests_per_run)), p.max_requests_per_day), 0)
    p.max_run_minutes = max(float(raw.get("max_run_minutes", p.max_run_minutes)), 1.0)
    lo = float(raw.get("min_wait_seconds", DEFAULT_MIN_WAIT))
    hi = float(raw.get("max_wait_seconds", DEFAULT_MAX_WAIT))
    if lo < MIN_WAIT_FLOOR_SECONDS:
        notes.append(f"min_wait_seconds {lo:g} is under the floor; using {MIN_WAIT_FLOOR_SECONDS:g}")
        lo = MIN_WAIT_FLOOR_SECONDS
    if hi < lo:
        notes.append(f"max_wait_seconds {hi:g} is under min_wait_seconds; using {lo:g}")
        hi = lo
    p.min_wait_seconds, p.max_wait_seconds = lo, hi
    p.max_posts_per_target = max(min(int(raw.get("max_posts_per_target", p.max_posts_per_target)), 500), 1)
    p.count_days = max(min(int(raw.get("count_days", p.count_days)), 7), 1)
    return p


def norm_tag(tag: str) -> str:
    return tag.strip().lstrip("#").lower()


def load_trends(city: str = "nairobi", config_dir: Path | None = None) -> TrendsConfig:
    path = (config_dir or TRENDS_CONFIG_DIR) / f"{city}.toml"
    data = tomllib.loads(path.read_text())
    notes: list[str] = []
    cfg = TrendsConfig(city=city, path=path, notes=notes)
    cfg.enabled = data.get("enabled") is True        # anything but a real true is off
    cfg.timezone = str(data.get("timezone", cfg.timezone))
    cfg.user_env = str(data.get("user_env", cfg.user_env))
    if not re.fullmatch(r"[A-Z][A-Z0-9_]{2,60}", cfg.user_env):
        raise ValueError("user_env must be the name of an environment variable")
    cfg.pace = clamp_pace(data.get("pace", {}), notes)
    for t in data.get("hashtags", []):
        tag = norm_tag(str(t))
        if not _TAG.fullmatch(tag):
            notes.append(f"hashtag left out (not a plain tag): {t!r}")
            continue
        if tag not in cfg.hashtags:
            cfg.hashtags.append(tag)
    seen: set[str] = set()
    for v in data.get("venues", []):
        vid = str(v.get("id", "")).strip().lower()
        if not _ID.fullmatch(vid) or vid in seen:
            notes.append(f"venue left out (missing or repeated id): {vid!r}")
            continue
        handle = str(v.get("handle") or "").strip().lstrip("@").lower() or None
        loc = str(v.get("location_id") or "").strip() or None
        place = str(v.get("place_id") or "").strip().lower() or None
        if handle and not _HANDLE.fullmatch(handle):
            notes.append(f"venue {vid}: handle left out (not a plain account name)")
            handle = None
        if loc and not _LOCATION.fullmatch(loc):
            notes.append(f"venue {vid}: location_id left out (not a number)")
            loc = None
        if place and not _UUID.fullmatch(place):
            notes.append(f"venue {vid}: place_id left out (not a Plansy place uuid)")
            place = None
        seen.add(vid)
        cfg.venues.append(Venue(id=vid, name=str(v.get("name") or vid), place_id=place, location_id=loc,
                                handle=handle, area=(str(v.get("area")).strip() or None) if v.get("area") else None))
    return cfg


def is_enabled_now(cfg: TrendsConfig) -> bool:
    """Read the file again: switching `enabled` off stops a run between two requests."""
    if cfg.path is None:
        return cfg.enabled
    try:
        return tomllib.loads(cfg.path.read_text()).get("enabled") is True
    except (OSError, tomllib.TOMLDecodeError):
        return False
