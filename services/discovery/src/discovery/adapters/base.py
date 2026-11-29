"""The one adapter interface: `fetch() -> list[RawItem]`.

Each adapter records source, URL, licence and fetched_at on every item. The
pipeline calls `collect()`, which runs `fetch()` and then drops anything on the
opt-out list, so no adapter can forget the takedown rules.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from ..config import CityConfig, SourceConfig
from ..fetch import Fetcher, FetchError
from ..models import RawItem
from ..optout import OptOutList


@dataclass
class AdapterContext:
    city: CityConfig
    fetcher: Fetcher
    optout: OptOutList
    now: datetime
    data_dir: Path


@dataclass
class CollectResult:
    items: list[RawItem] = field(default_factory=list)
    dropped: list[tuple[str, str]] = field(default_factory=list)  # (what, why)
    errors: list[str] = field(default_factory=list)


class BaseAdapter(ABC):
    #: name used in config and on the command line (`--source luma`)
    name: str = ""

    def __init__(self, source: SourceConfig, ctx: AdapterContext):
        self.source = source
        self.ctx = ctx
        self.errors: list[str] = []

    @property
    def opt(self) -> dict[str, Any]:
        return self.source.options

    @abstractmethod
    def fetch(self) -> list[RawItem]:
        """Read the source and return raw items. Must record source, url, licence, fetched_at."""

    def collect(self) -> CollectResult:
        result = CollectResult()
        try:
            items = self.fetch()
        except FetchError as e:
            result.errors.append(f"{self.source.id}: {e}")
            items = []
        except Exception as e:  # noqa: BLE001 (a broken source must not stop the run)
            result.errors.append(f"{self.source.id}: adapter failed ({type(e).__name__}: {e})")
            items = []
        result.errors.extend(self.errors)
        for raw in items:
            why = self.ctx.optout.item_blocked(raw)
            if why:
                result.dropped.append((raw.fields.get("title") or raw.fields.get("name") or raw.url, why))
                continue
            result.items.append(raw)
        return result

    def path(self, value: str) -> Path:
        p = Path(value)
        return p if p.is_absolute() else self.ctx.data_dir / p
