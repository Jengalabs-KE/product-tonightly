"""The clearance gate: the first thing the job reads, before any request, browser or database.

The record (clearance.json) says what Google's robots.txt and terms said when someone last read them,
logged out, and whether the owner has decided to read the pages although the terms forbid it. The job
may run only if every part says yes:
  * the file exists and parses, and names this source;
  * robots.txt was read and allows the pages (verdict "allows");
  * the terms were read, and either allow it (verdict "allows"), or forbid it and the record holds a
    complete `owner_decision`: who, the date, their words, and the DECISIONS row;
  * `allowed` is true;
  * the check is at most 30 days old (and not dated in the future).
Anything else is "no". A verdict of "not checked" (a page we could not reach) counts as no, whatever
the owner decided. Editing `allowed` alone does not open the gate. The terms verdict is never changed
to make it open: what the terms say stays written down.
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
OWNER_FIELDS = ("who", "date", "words", "decision")


@dataclass(frozen=True)
class Verdict:
    allowed: bool
    reasons: list[str] = field(default_factory=list)
    robots: str = "not checked"
    terms: str = "not checked"
    checked_on: str | None = None
    owner: str | None = None  # "Nilay, 2026-12-22, DECISIONS #46", when that is what opens the gate

    def summary(self) -> str:
        head = "allowed" if self.allowed else "not allowed"
        owner = f", read by the owner's decision ({self.owner})" if self.owner else ""
        return f"{head} (robots: {self.robots}, terms: {self.terms}, checked {self.checked_on or 'never'}{owner})"


def _date(text: object) -> date | None:
    try:
        return date.fromisoformat(text) if isinstance(text, str) else None
    except ValueError:
        return None


def _owner_decision(record: object, today: date) -> tuple[str | None, str | None]:
    """(the short form, None) for a complete record, else (None, what is wrong with it)."""
    if not isinstance(record, dict):
        return None, "no owner_decision record"
    missing = [k for k in OWNER_FIELDS if not (isinstance(record.get(k), str) and record[k].strip())]
    if missing:
        return None, f"owner_decision is missing {', '.join(missing)}"
    when = _date(record["date"])
    if when is None or when > today:
        return None, "owner_decision has no valid date"
    if not record["decision"].startswith("DECISIONS #"):
        return None, "owner_decision names no DECISIONS row"
    return f"{record['who'].strip()}, {when}, {record['decision'].strip()}", None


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
    owner = None
    if terms == "forbids":
        owner, wrong = _owner_decision(data.get("owner_decision"), today)
        if owner is None:
            reasons.append(f"terms: forbids ({wrong})")
    elif terms != "allows":
        reasons.append(f"terms: {terms}")
    if data.get("allowed") is not True:
        reasons.append("the record says allowed: no")

    when = _date(checked_on)
    if when is None:
        reasons.append("the record has no valid check date")
    elif when > today:
        reasons.append(f"the check date {when} is in the future")
    elif (today - when).days > MAX_AGE_DAYS:
        reasons.append(f"the check of {when} is older than {MAX_AGE_DAYS} days: read robots.txt and the terms again")

    return Verdict(not reasons, reasons, robots, terms, checked_on if isinstance(checked_on, str) else None, owner)
