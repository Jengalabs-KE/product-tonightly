"""The one opt-out link rule, from services/discovery (discovery/optout_link.py, standard library only).

It sits next to this service; bin/run.sh mounts it at the same place in the container.
"""

from __future__ import annotations

import sys
from pathlib import Path

try:
    from discovery.optout_link import domain_covers, link_hits, url_key
except ImportError:  # not installed: read it from the folder beside this service
    sys.path.append(str(Path(__file__).resolve().parents[2] / "discovery" / "src"))
    from discovery.optout_link import domain_covers, link_hits, url_key

__all__ = ["domain_covers", "link_hits", "url_key"]
