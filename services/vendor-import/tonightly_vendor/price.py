"""Google Maps price labels to our price band (1 to 4).

Google shows either "$" to "$$$$" or a per-person range in local money ("KES 1,000–2,000",
"KSh 500–1,000"). Bands for Kenyan shillings per person (an assumption, written down in the
README until the product docs fix them): 1 up to 750, 2 up to 2,000, 3 up to 4,000, 4 above.
Other currencies' ranges give no band: we would be guessing.
"""

from __future__ import annotations

import re

KES_BANDS = (750, 2000, 4000)

_KES = re.compile(r"^(?:kes|ksh|kshs|ksh\.)\s*", re.I)
_NUM = re.compile(r"\d[\d,]*")


def band(label: object) -> int | None:
    if isinstance(label, (int, float)) and not isinstance(label, bool):
        return int(label) if 1 <= label <= 4 else None
    if not isinstance(label, str):
        return None
    v = label.strip()
    if v and set(v) <= {"$"} and len(v) <= 4:
        return len(v)
    if v and set(v) <= {"€"} and len(v) <= 4:
        return len(v)
    if not _KES.match(v):
        return None
    nums = [int(n.replace(",", "")) for n in _NUM.findall(v)]
    if not nums:
        return None
    if v.rstrip().endswith("+"):
        # "KES 4,000+": at least that much, so the band above a limit it reaches.
        floor = nums[0]
        for i, limit in enumerate(KES_BANDS, start=1):
            if floor < limit:
                return i
        return 4
    mid = sum(nums[:2]) / len(nums[:2])
    for i, limit in enumerate(KES_BANDS, start=1):
        if mid <= limit:
            return i
    return 4
