"""Named import areas. Add a city here to import it; nothing else is Nairobi-specific."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class BBox:
    min_lng: float
    min_lat: float
    max_lng: float
    max_lat: float

    def contains(self, lng: float, lat: float) -> bool:
        return self.min_lng <= lng <= self.max_lng and self.min_lat <= lat <= self.max_lat


AREAS: dict[str, BBox] = {
    # Launch city. lat -1.45 to -1.16, lng 36.65 to 37.10 (brief B01).
    "nairobi": BBox(min_lng=36.65, min_lat=-1.45, max_lng=37.10, max_lat=-1.16),
}
