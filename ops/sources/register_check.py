#!/usr/bin/env python3
"""Check the source register (ops/sources/source-register.csv).

Every source named in plan section 2 has one row. The check fails when:
- a row has no owner, or its owner cannot be resolved;
- a row has no legal status, or a status outside the list below;
- a row says terms were not read but its terms cell is not "[U]";
- a row has switch "on" unless its status is Clear, or its status is "Ask Nilay" and its
  accepted_by cell names the decision in DECISIONS.md that accepts the risk;
- an accepted_by cell is not empty and is not "#<number>", or that decision is not in DECISIONS.md,
  or it does not name the source;
- a row is "on" and a sentence of its cited decision naming the source says it is waiting
  ("waits for", "waiting", "confirmed ... before");
- DECISIONS.md holds the same decision number twice;
- freshness is not a whole number of hours, or is 0 for a source that is still fetched;
- health check or decision is empty.

Run: python3 ops/sources/register_check.py [path/to/source-register.csv]
Exit 0 when clean, 1 when there is any problem.
"""

from __future__ import annotations

import csv
import re
import sys
from collections import Counter
from pathlib import Path

# Decision 40 (plan section 8c), option (a): Nilay is the curator until the beta.
# The register's owner column says "curator"; it resolves to this name.
# To change the curator, change this one line (and nothing else in the register).
CURATOR_OWNER = "Nilay"

LEGAL_STATUSES = {"Clear", "Feed terms [U]", "Ask Nilay", "Unknown [U]", "No", "Never", "Paused"}
# Plan 2a: only a Clear row may be "on", unless Nilay has accepted the risk in a numbered decision.
# A decision can lift "Ask Nilay" only. No, Never, Paused, Unknown [U] and Feed terms [U] stay off.
LIFTABLE_STATUS = "Ask Nilay"
SWITCHES = {"on", "off"}
PLAN_REFS = {"2b", "2c", "2d", "2e", "2f", "2g", "2h"}
REQUIRED_COLUMNS = [
    "source_id", "source_name", "plan_ref", "how_we_read", "freshness_hours",
    "freshness_basis", "health_check", "owner", "terms_read", "terms_as_read",
    "legal_status", "switch", "accepted_by", "decision_waits_for", "notes",
]

DEFAULT_PATH = Path(__file__).with_name("source-register.csv")
DECISIONS_PATH = Path(__file__).resolve().parents[2] / "DECISIONS.md"
DECISION_ROW = re.compile(r"^\|\s*(\d+)\s*\|(.*)\|[^|]*\|\s*$")  # number | decision | answer | source
CITATION = re.compile(r"#(\d+)")
# Words in a decision that say a source may not be read yet. Not complete: see the sources README.
WAITING = re.compile(r"\b(?:waits?|waiting|(?:is|are) confirmed\b.*\bbefore)\b", re.IGNORECASE)
CLAUSE_END = re.compile(r"(?<=[.;!?])\s+|\|")  # not the dot inside a name such as allevents.in


def read_decisions(path: Path = DECISIONS_PATH) -> dict[int, str]:
    """Decision number to its decision and answer text. A missing file gives no decisions."""
    if not path.exists():
        return {}
    out: dict[int, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = DECISION_ROW.match(line)
        if m:
            out[int(m.group(1))] = m.group(2)
    return out


def duplicate_decisions(path: Path = DECISIONS_PATH) -> list[int]:
    """Decision numbers that have more than one row."""
    if not path.exists():
        return []
    seen = Counter(int(m.group(1)) for line in path.read_text(encoding="utf-8").splitlines()
                   if (m := DECISION_ROW.match(line)))
    return sorted(n for n, count in seen.items() if count > 1)


def citation_problem(cited: str, source_name: str, decisions: dict[int, str], on: bool = False) -> str:
    """Why an accepted_by cell is no good, or "" when it is good."""
    m = CITATION.fullmatch(cited)
    if not m:
        return f"accepted_by {cited!r} must be written as #<decision number>"
    text = decisions.get(int(m.group(1)))
    if text is None:
        return f"accepted_by {cited} is not in DECISIONS.md"
    name = source_name.removesuffix(" Nairobi")
    named = re.compile(rf"(?<!\w){re.escape(name)}(?!\w)", re.IGNORECASE)
    if not name or not named.search(text):
        return f"accepted_by {cited}: that decision does not name {name!r}"
    if on and any(named.search(c) and WAITING.search(c) for c in CLAUSE_END.split(text)):
        return f"accepted_by {cited}: that decision says {name!r} is waiting, so it must not be on"
    return ""


def read_rows(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        rows = [{k: (v or "").strip() for k, v in r.items() if k is not None} for r in reader]
    return header, rows


def resolve_owner(owner: str) -> str:
    return CURATOR_OWNER if owner.lower() == "curator" else owner


def check_rows(header: list[str], rows: list[dict[str, str]],
               decisions: dict[int, str] | None = None, duplicates: list[int] | None = None) -> list[str]:
    if decisions is None:
        decisions, duplicates = read_decisions(), duplicate_decisions()
    errs = [f"DECISIONS.md: decision #{n} is written more than once" for n in duplicates or []]
    missing = [c for c in REQUIRED_COLUMNS if c not in header]
    if missing:
        return [f"header is missing columns: {', '.join(missing)}"]
    seen_ids: set[str] = set()
    seen_names: set[str] = set()
    for n, r in enumerate(rows, start=2):  # line 1 is the header
        where = f"line {n} ({r.get('source_id') or 'no id'})"
        sid = r["source_id"]
        if not sid:
            errs.append(f"{where}: no source_id")
        elif sid in seen_ids:
            errs.append(f"{where}: source_id repeated")
        seen_ids.add(sid)
        name = r["source_name"]
        if not name:
            errs.append(f"{where}: no source_name")
        elif name in seen_names:
            errs.append(f"{where}: source_name repeated")
        seen_names.add(name)
        if r["plan_ref"] not in PLAN_REFS:
            errs.append(f"{where}: plan_ref {r['plan_ref']!r} is not a section 2 subsection (2b to 2h)")
        if not r["owner"]:
            errs.append(f"{where}: no owner")
        elif not resolve_owner(r["owner"]).strip():
            errs.append(f"{where}: owner 'curator' resolves to a blank name (set CURATOR_OWNER)")
        if r["terms_read"] not in {"yes", "no"}:
            errs.append(f"{where}: terms_read must be yes or no")
        elif r["terms_read"] == "no" and r["terms_as_read"] != "[U]":
            errs.append(f"{where}: terms not read, so terms_as_read must say [U]")
        elif r["terms_read"] == "yes" and not r["terms_as_read"]:
            errs.append(f"{where}: terms read, but terms_as_read is empty")
        if not r["legal_status"]:
            errs.append(f"{where}: no legal_status")
        elif r["legal_status"] not in LEGAL_STATUSES:
            errs.append(f"{where}: legal_status {r['legal_status']!r} is not one of {sorted(LEGAL_STATUSES)}")
        if r["switch"] not in SWITCHES:
            errs.append(f"{where}: switch must be on or off")
        cited = r["accepted_by"]
        problem = citation_problem(cited, name, decisions, r["switch"] == "on") if cited else ""
        if problem:
            errs.append(f"{where}: {problem}")
        accepted = bool(cited) and not problem and r["legal_status"] == LIFTABLE_STATUS
        if (r["switch"] == "on" and r["legal_status"] in LEGAL_STATUSES
                and r["legal_status"] != "Clear" and not accepted):
            errs.append(f"{where}: legal_status {r['legal_status']} must not have switch on "
                        "(only Clear rows, or Ask Nilay rows with an accepting decision)")
        fresh = r["freshness_hours"]
        if not fresh.isdigit():
            errs.append(f"{where}: freshness_hours must be a whole number of hours")
        elif int(fresh) == 0 and r["legal_status"] != "Never":
            errs.append(f"{where}: freshness_hours 0 is only for Never sources (never fetched)")
        if not r["freshness_basis"]:
            errs.append(f"{where}: no freshness_basis")
        if not r["health_check"]:
            errs.append(f"{where}: no health_check")
        if not r["decision_waits_for"]:
            errs.append(f"{where}: no decision_waits_for")
    if not rows:
        errs.append("the register has no rows")
    return errs


def main(argv: list[str]) -> int:
    path = Path(argv[1]) if len(argv) > 1 else DEFAULT_PATH
    if not path.exists():
        print(f"{path}: missing")
        return 1
    header, rows = read_rows(path)
    errs = check_rows(header, rows)
    for e in errs:
        print(e)
    print(f"{'OK' if not errs else 'FIX'}: {len(rows)} sources checked, {len(errs)} problem(s)")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
