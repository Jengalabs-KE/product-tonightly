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
from typing import Any, Callable

from ..config import CityConfig, SourceConfig
from ..fetch import Fetcher, FetchError, Response
from ..models import RawItem
from ..optout import ORGANISER_OPTED_OUT, OptOutList
from ..pages import dated, read_time


@dataclass
class AdapterContext:
    city: CityConfig
    fetcher: Fetcher
    optout: OptOutList
    now: datetime
    data_dir: Path
    pages: Any = None  # PageStates: change detection (None in dry runs: always read)
    extractor: Any = None  # Extractor: model reading for what rules cannot read (extract/)
    browser: Any = None  # render.BrowserPolicy: a headless browser only for allow-listed hosts (none by default)


@dataclass
class CollectResult:
    items: list[RawItem] = field(default_factory=list)
    dropped: list[tuple[str, str]] = field(default_factory=list)  # (what, why)
    errors: list[str] = field(default_factory=list)
    #: external ids of events by an opted-out organiser whose name we do not keep (Luma): the run takes
    #: down the stored ones too, because nothing stored says whose they are
    organiser_opted_out: list[str] = field(default_factory=list)


class BaseAdapter(ABC):
    #: name used in config and on the command line (`--source luma`)
    name: str = ""
    #: bump when the adapter reads pages differently, so remembered pages are read again
    parser_version: str = "1"
    #: False: the page memory keeps nothing that was read (pages.py), because the text names private people
    remembers_pages: bool = True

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
            if ORGANISER_OPTED_OUT in raw.flags and raw.external_id:
                result.organiser_opted_out.append(raw.external_id)
            why = self.ctx.optout.item_blocked(raw)
            if why:
                result.dropped.append((raw.fields.get("title") or raw.fields.get("name") or raw.url, why))
                continue
            result.items.append(raw)
        return result

    def read(self, url: str, parse: Callable[[Response], list[RawItem]], lastmod: str | None = None) -> list[RawItem]:
        """Fetch and parse a page, unless it has not changed since last time (pages.py)."""
        if self.ctx.pages is None:
            resp = self.ctx.fetcher.get(url)
            return dated(parse(resp), read_time(resp, self.ctx.now))
        return self.ctx.pages.read(self.ctx.fetcher, self.source.id, url, parse, self.ctx.now, lastmod=lastmod,
                                   city=self.ctx.city, parser_version=f"{self.name}:{self.parser_version}",
                                   keep=self.remembers_pages)

    def path(self, value: str) -> Path:
        p = Path(value)
        return p if p.is_absolute() else self.ctx.data_dir / p
