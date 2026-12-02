"""City and source settings, read from `config/cities/<city>.toml`."""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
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

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)

    def in_bbox(self, lat: float | None, lng: float | None) -> bool:
        if lat is None or lng is None:
            return True  # unknown location is not proof it is elsewhere
        s, w, n, e = self.bbox
        return s <= lat <= n and w <= lng <= e

    def held_hosts(self) -> set[str]:
        """Hosts of ticket sites that are switched off (listing and sitemap hosts of every disabled
        `ticketing` source). Nothing may fetch them, whatever link leads there, until the source is on."""
        from urllib.parse import urlsplit

        def hosts(src) -> set[str]:
            urls = list(src.options.get("listing_urls") or []) + [src.options.get("sitemap_url") or ""]
            return {(urlsplit(u).hostname or "").lower().removeprefix("www.") for u in urls if u} - {""}

        off, on = set(), set()
        for s in self.sources:
            if s.adapter == "ticketing":
                (on if s.enabled else off).update(hosts(s))
        return off - on

    def source(self, source_id: str) -> SourceConfig | None:
        return next((s for s in self.sources if s.id == source_id), None)

    def select(self, name: str) -> list[SourceConfig]:
        """Sources matching an adapter name, a source id, or 'all'."""
        enabled = [s for s in self.sources if s.enabled]
        if name == "all":
            return enabled
        return [s for s in enabled if s.adapter == name or s.id == name]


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
    )
