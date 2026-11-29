from __future__ import annotations

from pathlib import Path

from discovery.adapters import REGISTRY, AdapterContext
from discovery.config import load_city
from discovery.fetch import PoliteFetcher, fixture_transport
from discovery.optout import OptOutList

FIXTURES = Path(__file__).parent / "fixtures"


def fixture_ctx(now, optout: OptOutList | None = None, **city_overrides) -> AdapterContext:
    city = load_city("nairobi", FIXTURES / "config")
    for k, v in city_overrides.items():
        setattr(city, k, v)
    optout = optout or OptOutList.load(FIXTURES / "optout.json")
    fetcher = PoliteFetcher(transport=fixture_transport(FIXTURES), optout=optout, min_interval=0, sleep=lambda s: None)
    return AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=FIXTURES)


def collect(source_id: str, ctx: AdapterContext):
    src = ctx.city.source(source_id)
    adapter = REGISTRY[src.adapter](src, ctx)
    return adapter.collect()
