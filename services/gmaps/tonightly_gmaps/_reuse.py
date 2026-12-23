"""Shared code this job reuses without copying: discovery's robots and privacy rules, and the vendor
importer's hours, price and category mapping and place matching, and the open-data loader's list of
hosts many venues share. They live in sibling folders of this repository."""

from __future__ import annotations

import sys
from pathlib import Path

_SERVICES = Path(__file__).resolve().parent.parent.parent
for _p in (_SERVICES / "discovery" / "src", _SERVICES / "vendor-import", _SERVICES / "ingest"):
    if str(_p) not in sys.path:
        sys.path.append(str(_p))

from discovery import pii, privacy  # noqa: E402
from discovery.optout_link import link_hits  # noqa: E402
from discovery.robots import Robots  # noqa: E402
from tonightly_ingest.match import SHARED_HOSTS  # noqa: E402
from tonightly_vendor import categories, clean, hours, match, price  # noqa: E402

__all__ = ["SHARED_HOSTS", "Robots", "categories", "clean", "hours", "link_hits", "match", "pii", "price", "privacy"]
