"""Jump detection for the vendor's ratings and counts (docs/product/08: monthly refresh, big jumps
flagged as possible fraud or a change of owner). Thresholds live in app_config
`vendor.refresh_jump` so they change without a release."""

from __future__ import annotations

DEFAULTS = {
    "rating_delta": 0.5,  # stars, either way
    "min_count_for_rating": 20,  # below this many reviews a rating moves a lot by itself
    "count_up_ratio": 0.5,  # more than half as many reviews again ...
    "count_up_min": 50,  # ... and at least this many more
    "count_down_ratio": 0.1,  # a tenth of the reviews gone ...
    "count_down_min": 10,  # ... and at least this many
}


def jump_reasons(
    old_rating: float | None,
    old_count: int | None,
    new_rating: float | None,
    new_count: int | None,
    cfg: dict | None = None,
) -> list[str]:
    c = {**DEFAULTS, **(cfg or {})}
    reasons = []
    if (
        old_rating is not None
        and new_rating is not None
        and (old_count or 0) >= c["min_count_for_rating"]
        and abs(float(new_rating) - float(old_rating)) >= c["rating_delta"]
    ):
        reasons.append("rating_jump")
    if old_count is not None and new_count is not None:
        up = new_count - old_count
        if up > c["count_up_min"] and up > old_count * c["count_up_ratio"]:
            reasons.append("count_jump")
        down = old_count - new_count
        if down >= c["count_down_min"] and down >= old_count * c["count_down_ratio"]:
            reasons.append("count_drop")
    return reasons
