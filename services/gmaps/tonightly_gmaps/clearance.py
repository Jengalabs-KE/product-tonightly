"""The clearance gate: the first thing the job reads, before any request, browser or database.

The record (clearance.json) says what Google's robots.txt and terms said when someone last read them,
logged out. The job may run only if every part says yes:
  * the file exists and parses, and names this source;
  * robots.txt was read and allows the pages (verdict "allows");
  * the terms were read and allow it (verdict "allows");
  * `allowed` is true;
  * the check is at most 30 days old (and not dated in the future).
Anything else is "no". A verdict of "not checked" (a page we could not reach) counts as no. Editing
`allowed` alone does not open the gate while the terms verdict says "forbids".
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

SOURCE = "google_maps_web"
MAX_AGE_DAYS = 30
DEFAULT_PATH = Path(__file__).resolve().parent.parent / "clearance.json"
VERDICTS = ("allows", "forbids", "not checked")


@dataclass(frozen=True)
class Verdict:
    allowed: bool
    reasons: list[str] = field(default_factory=list)
    robots: str = "not checked"
    terms: str = "not checked"
    checked_on: str | None = None

    def summary(self) -> str:
        head = "allowed" if self.allowed else "not allowed"
        return f"{head} (robots: {self.robots}, terms: {self.terms}, checked {self.checked_on or 'never'})"


def _verdict_of(part: object) -> str:
    v = part.get("verdict") if isinstance(part, dict) else None
    return v if v in VERDICTS else "not checked"


def check(path: Path | str | None = None, today: date | None = None) -> Verdict:
    """Read the clearance record and decide. Never raises: a broken record is a "no" with a reason."""
    p = Path(path) if path is not None else DEFAULT_PATH
    today = today or date.today()
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return Verdict(False, [f"no clearance record at {p}"])
    except (OSError, UnicodeDecodeError, ValueError) as e:
        return Verdict(False, [f"clearance record {p} cannot be read ({type(e).__name__})"])
    if not isinstance(data, dict):
        return Verdict(False, [f"clearance record {p} is not an object"])

    reasons: list[str] = []
    robots = _verdict_of(data.get("robots"))
    terms = _verdict_of(data.get("terms"))
    checked_on = data.get("checked_on")

    if data.get("source") != SOURCE:
        reasons.append(f"the record is for {data.get('source')!r}, not {SOURCE}")
    if robots != "allows":
        reasons.append(f"robots.txt: {robots}")
    if terms != "allows":
        reasons.append(f"terms: {terms}")
    if data.get("allowed") is not True:
        reasons.append("the record says allowed: no")

    try:
        when = date.fromisoformat(checked_on) if isinstance(checked_on, str) else None
    except ValueError:
        when = None
    if when is None:
        reasons.append("the record has no valid check date")
    elif when > today:
        reasons.append(f"the check date {when} is in the future")
    elif (today - when).days > MAX_AGE_DAYS:
        reasons.append(f"the check of {when} is older than {MAX_AGE_DAYS} days: read robots.txt and the terms again")

    return Verdict(not reasons, reasons, robots, terms, checked_on if isinstance(checked_on, str) else None)
