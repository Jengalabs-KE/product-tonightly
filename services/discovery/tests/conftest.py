from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

FIXTURES = Path(__file__).parent / "fixtures"
NAIROBI = ZoneInfo("Africa/Nairobi")
# Every offline test runs "as if" it is this moment, so fixtures never go stale.
NOW = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)


@pytest.fixture
def fixtures() -> Path:
    return FIXTURES


@pytest.fixture
def now() -> datetime:
    return NOW
