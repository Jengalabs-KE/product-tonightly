"""One plug-in per own-data file shape. The manifest's `format` names it; `kind` must agree."""

from __future__ import annotations

from .base import Plugin, RecordError, TripwireError, pick
from .own_events_v1 import OwnEventsV1
from .own_places_v1 import OwnPlacesV1
from .own_reviews_v1 import OwnReviewsV1
from .own_trends_v1 import OwnTrendsV1

PLUGINS: dict[str, type[Plugin]] = {p.name: p for p in (OwnPlacesV1, OwnReviewsV1, OwnEventsV1, OwnTrendsV1)}


def get(name: str) -> Plugin:
    try:
        return PLUGINS[name]()
    except KeyError:
        raise ValueError(f"unknown format; known formats: {', '.join(sorted(PLUGINS))}") from None


__all__ = ["PLUGINS", "Plugin", "RecordError", "TripwireError", "get", "pick"]
