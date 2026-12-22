"""City and source settings, read from `config/cities/<city>.toml`."""

from __future__ import annotations

import re
import tomllib
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from .models import SourceType
from .sites import check_source

PACKAGE_ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = PACKAGE_ROOT / "config"


@dataclass
class SourceConfig:
    id: str
    adapter: str
    source_type: SourceType
    licence: str
    risk_tier: str = "low"
    # Ops sets this once the first 20 items from a source have been checked by a
    # person (docs/product/16: "a new source the first 20 times" goes to a human).
    onboarded: bool = False
    enabled: bool = True
    options: dict[str, Any] = field(default_factory=dict)


@dataclass
class Rules:
    publish_at: float = 0.90
    queue_at: float = 0.60
    hold_days: int = 7
    spot_check_share: float = 0.05
    new_source_checks: int = 20
    paid_business_threshold: float = 10_000.0  # KES; paid registration above this goes to a human
    partnership_words: list[str] = field(default_factory=list)


@dataclass
class LocalReaderConfig:
    """`[reader.local]` in the city file: the reader for pages with no markup, on a small open model
    served on our own server (decision PX-D3 b). It costs nothing and is off unless `endpoint` is set.

        [reader.local]
        endpoint = "http://127.0.0.1:8080/v1/chat/completions"   # this machine, or a host in own_hosts
        model = "the-model-name"
        nightly_page_cap = 20          # pages a night, counted across ticks
        page_timeout_seconds = 60      # the time one page may take
        own_hosts = []                 # our own machines other than this one, by exact host name

    The rules for the endpoint are in `extract.check_local_endpoint`; the caps are in `budget.py`."""

    endpoint: str = ""
    model: str = ""
    nightly_page_cap: int = 20
    page_timeout_seconds: float = 60.0
    own_hosts: list[str] = field(default_factory=list)


def local_reader_from(reader: Any) -> LocalReaderConfig:
    """The `[reader]` table of a city file as settings. No table, or one that is not a table: the reader is
    off. A cap or time limit that is not a number becomes 0, which also leaves the reader off."""
    t = reader.get("local") if isinstance(reader, dict) else None
    if not isinstance(t, dict):
        return LocalReaderConfig()

    def number(key: str, default: float) -> float:
        v = t.get(key, default)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or v in (float("inf"), float("-inf")):
            return 0
        return v

    hosts = t.get("own_hosts")
    return LocalReaderConfig(
        endpoint=str(t.get("endpoint") or "").strip(),
        model=str(t.get("model") or "").strip(),
        nightly_page_cap=int(number("nightly_page_cap", 20)),
        page_timeout_seconds=float(number("page_timeout_seconds", 60.0)),
        own_hosts=[str(h) for h in hosts] if isinstance(hosts, list) else [],
    )


# The run script's way to name the reader on our own server without editing the city file. Read by name;
# none of them is a secret. `own_hosts` is never taken from here: an endpoint given this way must be this
# machine (the night batch and the category job refuse anything else anyway).
LOCAL_ENDPOINT_ENV = "DISCOVERY_LOCAL_ENDPOINT"
LOCAL_MODEL_ENV = "DISCOVERY_LOCAL_MODEL"
LOCAL_PAGE_CAP_ENV = "DISCOVERY_LOCAL_PAGE_CAP"
LOCAL_PAGE_TIMEOUT_ENV = "DISCOVERY_LOCAL_PAGE_TIMEOUT"


def local_reader_override(base: LocalReaderConfig, env: Any = None, *, endpoint: str | None = None,
                          model: str | None = None, page_cap: int | None = None,
                          page_timeout: float | None = None) -> LocalReaderConfig:
    """The `[reader.local]` setting with the run script's values laid over it. A flag wins over the
    environment, and the environment over the city file. When an endpoint comes from a flag or the
    environment, `own_hosts` is emptied, so only this machine can pass the address check. Nothing given:
    the city file's setting, unchanged (off when it has no endpoint)."""
    env = env if env is not None else {}

    def pick(flag: Any, key: str) -> str:
        if flag is not None:
            return str(flag).strip()
        return str(env.get(key) or "").strip()

    ep = pick(endpoint, LOCAL_ENDPOINT_ENV)
    md = pick(model, LOCAL_MODEL_ENV)
    cap = pick(page_cap, LOCAL_PAGE_CAP_ENV)
    secs = pick(page_timeout, LOCAL_PAGE_TIMEOUT_ENV)
    if not (ep or md or cap or secs):
        return base

    def number(text: str, default: float) -> float:
        if not text:
            return default
        try:
            v = float(text)
        except ValueError:
            return 0  # not a number: 0, which leaves the reader off (as in the city file)
        return v if v == v and v not in (float("inf"), float("-inf")) else 0

    return LocalReaderConfig(
        endpoint=ep or base.endpoint,
        model=md or base.model,
        nightly_page_cap=int(number(cap, base.nightly_page_cap)),
        page_timeout_seconds=float(number(secs, base.page_timeout_seconds)),
        own_hosts=[] if ep else list(base.own_hosts),
    )


@dataclass
class CityConfig:
    id: str
    name: str
    country: str
    timezone: str
    currency: str
    bbox: tuple[float, float, float, float]  # south, west, north, east
    vendor_review_text: bool = False
    areas: list[str] = field(default_factory=list)
    sources: list[SourceConfig] = field(default_factory=list)
    rules: Rules = field(default_factory=Rules)
    schedule: dict[str, Any] = field(default_factory=dict)  # [schedule] section: night window, budgets
    # Zero spend (Nilay, 2 Dec 2026): no money is spent on anything while this is on. It forces the company
    # cap to zero whatever app_config holds, and no model provider is built even if a key is present.
    zero_spend: bool = True
    # Hosts whose pages may be opened in a headless browser (Playwright). Empty by default: nothing is.
    browser_allow: list[str] = field(default_factory=list)
    # The reader on our own server ([reader.local]). Off unless the city file names an endpoint.
    local_reader: LocalReaderConfig = field(default_factory=LocalReaderConfig)

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)

    def in_bbox(self, lat: float | None, lng: float | None) -> bool:
        if lat is None or lng is None:
            return True  # unknown location is not proof it is elsewhere
        s, w, n, e = self.bbox
        return s <= lat <= n and w <= lng <= e

    def held_hosts(self, data_dir: Path | None = None, today: date | None = None) -> set[str]:
        """Hosts of ticket sites that are switched off (listing and sitemap hosts of every disabled
        `ticketing` source), and hosts of venue seed lines that are not cleared (refused, ask-founder,
        stale, undated: `venue_events`, read from `data_dir`). Nothing may fetch them, whatever link leads
        there: not a link check of a ticket link, not a re-check of a stored event, not a redirect."""
        from urllib.parse import urlsplit

        from .adapters.venue_events import denied_seed_hosts

        def hosts(src) -> set[str]:
            urls = list(src.options.get("listing_urls") or []) + [src.options.get("sitemap_url") or ""]
            return {(urlsplit(u).hostname or "").lower().removeprefix("www.") for u in urls if u} - {""}

        from .sites import LUMA_HOSTS, permission_problem

        off, on = set(), set()
        for s in self.sources:
            if s.adapter == "ticketing":
                (on if s.enabled else off).update(hosts(s))
        denied: set[str] = set()
        for s in self.sources:
            if s.adapter == "venue_events":  # enabled or not: stored events of the source are re-checked
                denied |= denied_seed_hosts(s.options, data_dir or PACKAGE_ROOT, today or date.today())
        # The Eventbrite API (adapters/eventbrite.py API_HOST): held while no Eventbrite source is enabled,
        # so `enabled = false` stops its re-checks too, from `discovery recheck` and the scheduled tick.
        if not any(s.adapter == "eventbrite" and s.enabled for s in self.sources):
            off.add("eventbriteapi.com")
        # Luma: held unless the luma source is on with a full permission (D6). Then its own feed is read;
        # pages on Luma are still never fetched by the link check or the re-check (they skip Luma links).
        luma_ok = any(s.adapter == "luma" and s.enabled and permission_problem(s.adapter, s.enabled, s.options) is None
                      for s in self.sources)
        if not luma_ok:
            off.update(LUMA_HOSTS)
        return (off - on) | denied

    def source(self, source_id: str) -> SourceConfig | None:
        return next((s for s in self.sources if s.id == source_id), None)

    def select(self, name: str) -> list[SourceConfig]:
        """Sources matching an adapter name, a source id, or 'all'."""
        # Reddit mention counts (reddit_counts.py) and search-trend counts (search_trends.py) have their own hourly
        # jobs and give no events: never selected here.
        enabled = [s for s in self.sources if s.enabled and s.adapter not in ("reddit_counts", "search_trends")]
        if name == "all":
            return enabled
        return [s for s in enabled if s.adapter == name or s.id == name]


class PartnerSourceRefused(ValueError):
    """A partner feed that may not be read: no written agreement on record, or details that could name a person."""


PARTNER_ADAPTERS = {"ical", "rss", "partner"}  # partner: the settings-file importer (adapters/partner.py)
_PARTNER_REF = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$")
_LONG_NUMBER = re.compile(r"\d[\d\s().-]{7,}\d")


def check_partner_source(s: dict[str, Any], today: date | None = None) -> None:
    """A partner's own feed (`source_type = "partner_feed"`) is read only after a written agreement
    (plan/18: "Use after a written agreement"). An enabled one needs `name` (the partner business,
    shown as the credit) and `agreement = { ref = "...", signed = YYYY-MM-DD }`: a short reference to
    the written yes and its date. Never a person's name, address or phone: the reference may hold
    letters, digits and . _ / - only. Raised at config load, before any fetch."""
    sid = s.get("id", "?")
    if s.get("adapter") not in PARTNER_ADAPTERS:
        raise PartnerSourceRefused(f"{sid}: a partner feed is read as iCal or RSS, or through a settings file (adapter ical, rss or partner)")
    name, agreement = s.get("name"), s.get("agreement")
    if name is not None and (not isinstance(name, str) or not (2 <= len(name.strip()) <= 80) or "@" in name
                             or _LONG_NUMBER.search(name)):
        raise PartnerSourceRefused(f"{sid}: name is the partner business's name, 2 to 80 characters, no email or phone")
    if agreement is not None:
        if not isinstance(agreement, dict) or set(agreement) != {"ref", "signed"}:
            raise PartnerSourceRefused(f'{sid}: agreement is {{ ref = "...", signed = YYYY-MM-DD }} and nothing else')
        ref, signed = agreement["ref"], agreement["signed"]
        if not isinstance(ref, str) or not _PARTNER_REF.match(ref) or _LONG_NUMBER.search(ref):
            raise PartnerSourceRefused(f"{sid}: agreement ref is a short reference (letters, digits, . _ / -), not a name or number")
        if isinstance(signed, datetime) or not isinstance(signed, date):
            raise PartnerSourceRefused(f"{sid}: agreement signed is the date of the written yes, like 2027-01-15")
        if signed > (today or datetime.now(UTC).date()):
            raise PartnerSourceRefused(f"{sid}: agreement signed is in the future")
    if bool(s.get("enabled", True)) and (not name or not agreement):
        raise PartnerSourceRefused(f"{sid}: a partner feed stays off until its name and written agreement are recorded")


def load_city(city: str, config_dir: Path | None = None) -> CityConfig:
    path = (config_dir or CONFIG_DIR) / "cities" / f"{city}.toml"
    if not path.exists():
        raise FileNotFoundError(f"no city config at {path}")
    data = tomllib.loads(path.read_text())
    c = data["city"]
    sources = []
    for s in data.get("sources", []):
        known = {"id", "adapter", "source_type", "licence", "risk_tier", "onboarded", "enabled"}
        options = {k: v for k, v in s.items() if k not in known}
        check_source(s["id"], s["adapter"], options)  # a site with no parser is refused before any fetch
        if s.get("source_type") == SourceType.PARTNER_FEED:
            check_partner_source(s)
        sources.append(
            SourceConfig(
                id=s["id"],
                adapter=s["adapter"],
                source_type=SourceType(s["source_type"]),
                licence=s["licence"],
                risk_tier=s.get("risk_tier", "low"),
                onboarded=bool(s.get("onboarded", False)),
                enabled=bool(s.get("enabled", True)),
                options=options,
            )
        )
    rules = Rules(**data.get("rules", {}))
    return CityConfig(
        id=c["id"],
        name=c["name"],
        country=c["country"],
        timezone=c["timezone"],
        currency=c["currency"],
        bbox=tuple(c["bbox"]),
        vendor_review_text=bool(c.get("vendor_review_text", False)),
        areas=list(c.get("areas", [])),
        sources=sources,
        rules=rules,
        schedule=dict(data.get("schedule", {})),
        zero_spend=bool((data.get("spend") or {}).get("zero_spend", True)),
        browser_allow=[str(h).lower() for h in (data.get("render") or {}).get("browser_allow", [])],
        local_reader=local_reader_from(data.get("reader")),
    )
