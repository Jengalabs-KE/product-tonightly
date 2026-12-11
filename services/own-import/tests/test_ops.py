"""The command line's own checks that run before any database call (plan/20 S2)."""

from __future__ import annotations

import pytest

pytest.importorskip("psycopg")

from tonightly_own import ops  # noqa: E402


@pytest.mark.parametrize("platform", ["instagram", "tiktok", "facebook"])
@pytest.mark.parametrize("kinds", [["places"], ["reviews"], ["events"], ["trends", "places"]])
def test_social_source_trends_only(platform, kinds):
    with pytest.raises(ops.OpError, match="trend counts only"):
        ops.add("postgresql://unused.invalid/none", f"own.{platform}.example", platform, kinds, "Made-up credit")
