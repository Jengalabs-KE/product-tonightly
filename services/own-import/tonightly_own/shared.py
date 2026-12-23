"""B27's pure code, used as a library: matching, cleaning, hours, prices, categories and rating jumps.

Only these modules are imported. B27's command line, switches, run logic and database code are not:
they are tied to licence class `vendor` and the global `vendor_sources` switch, and B27 stays off
(plan/20 section 4). Switching B27 on or off never touches own sources, and the other way round.

`services/vendor-import` sits next to this service; when it is not installed as a package, its
folder is put on the import path (bin/run.sh mounts it; pytest reads `pythonpath` in pyproject).
"""

from __future__ import annotations

import sys
from pathlib import Path

try:  # installed, or already on the path
    import tonightly_vendor  # noqa: F401
except ImportError:  # pragma: no cover - depends on how the service is started
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "vendor-import"))

from tonightly_vendor import categories, clean, hours, match, price  # noqa: E402
from tonightly_vendor._optout_link import link_hits  # noqa: E402
from tonightly_vendor.ratings import jump_reasons  # noqa: E402

__all__ = ["categories", "clean", "hours", "jump_reasons", "link_hits", "match", "price"]
