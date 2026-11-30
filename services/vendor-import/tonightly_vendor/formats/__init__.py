"""One import interface, one plug-in per vendor output format.

A plug-in turns one record of a vendor's file into our shapes (`model.py`). To add a vendor:
write a module with a `Plugin` subclass, register it in `PLUGINS`, add a sample file in its
documented shape and a test. Nothing else changes: the writer, switches and purge work on any
plug-in. Swap vendors by naming another plug-in on the command line (`--format`).
"""

from __future__ import annotations

from .apify_google_maps import ApifyGoogleMaps
from .apify_google_maps_reviews import ApifyGoogleMapsReviews
from .base import Plugin, RecordError

PLUGINS: dict[str, type[Plugin]] = {
    ApifyGoogleMaps.name: ApifyGoogleMaps,
    ApifyGoogleMapsReviews.name: ApifyGoogleMapsReviews,
}


def get(name: str) -> Plugin:
    try:
        return PLUGINS[name]()
    except KeyError:
        known = ", ".join(sorted(PLUGINS))
        raise SystemExit(f"Unknown vendor format {name!r}. Known formats: {known}.") from None


__all__ = ["PLUGINS", "Plugin", "RecordError", "get"]
