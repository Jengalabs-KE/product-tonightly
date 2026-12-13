from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

# Every offline test runs "as if" it is this moment, so fixtures never go stale.
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=ZoneInfo("Africa/Nairobi"))


@pytest.fixture
def now() -> datetime:
    return NOW
