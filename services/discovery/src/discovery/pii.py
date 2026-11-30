"""The no-personal-data scan (B26 done criterion: "no personal data stored, a scan proves it").

Walks everything discovery stores (its own store, what it remembers about pages, the model queue, and
the candidates and listings it wrote) and looks for phone numbers, email addresses, and organiser
names that may be a private person. It reports where it found them (table, row, field path), never the
values. A business phone on a place the venue itself sent is allowed (docs/product/16) and counted
separately.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any, Iterator

from . import privacy

# (table, key column, JSON or text columns) for the store, on both databases.
STORE_TABLES = [
    ("discovery_items", "id", ["payload", "reasons", "title", "venue_name"]),
    ("discovery_item_sources", "member_id", ["facts"]),
    ("discovery_page_state", "url_hash", ["items"]),
    ("discovery_extractions", "key", ["input", "result"]),
    ("discovery_history", "id", ["detail"]),
    ("discovery_queue", "id", ["reasons"]),
]
# Rows the writer made in the shared tables (Postgres only).
WRITTEN = [
    ("candidates", "id", ["fields", "evidence"],
     "where source_id in (select source_ref from discovery_sources where source_ref is not null)"),
    ("events", "id", ["title", "description", "organiser_name", "venue_text"],
     "where id in (select listing_id from discovery_items where listing_table = 'events' and listing_role = 'created')"),
    ("event_sources", "id", ["evidence", "url"],
     "where source_id in (select source_ref from discovery_sources where source_ref is not null)"),
    ("place_field_values", "id", ["value"],
     "where source_id in (select source_ref from discovery_sources where source_ref is not null) and field <> 'phone'"),
]
ORGANISER_KEYS = {"organiser", "organiser_name", "organizer"}
BUSINESS_PHONE_KEYS = {"phone"}
# Calendar UIDs look like emails ("evt-123@lu.ma") but name an event, not a person; the evidence map
# says where each field came from ("ics:ORGANIZER"), not what it was.
NOT_PERSONAL_KEYS = {"external_id", "uid", "member_id", "series_id"}


@dataclass
class ScanReport:
    rows: int = 0
    findings: list[dict[str, str]] = field(default_factory=list)
    business_phones: int = 0

    @property
    def clean(self) -> bool:
        return not self.findings


def _walk(v: Any, path: str = "") -> Iterator[tuple[str, str, Any]]:
    if isinstance(v, dict):
        for k, x in v.items():
            yield from _walk(x, f"{path}.{k}" if path else str(k))
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from _walk(x, f"{path}[{i}]")
    else:
        yield path, path.rsplit(".", 1)[-1].split("[")[0], v


def _load(v: Any) -> Any:
    if isinstance(v, str) and v[:1] in "{[":
        try:
            return json.loads(v)
        except ValueError:
            return v
    return v


def scan_value(table: str, key: str, column: str, value: Any, rep: ScanReport) -> None:
    for path, leaf, x in _walk(_load(value), column):
        if not isinstance(x, str) or not x or leaf in NOT_PERSONAL_KEYS:
            continue
        in_evidence = ".evidence." in f".{path}." or ".where." in f".{path}."
        if leaf in BUSINESS_PHONE_KEYS and table in ("discovery_items", "discovery_item_sources", "discovery_page_state",
                                                      "candidates"):
            rep.business_phones += 1  # kept only on a place the venue sent (B02 rule)
            continue
        if privacy.has_phone(x):
            rep.findings.append({"table": table, "row": key, "field": path, "kind": "phone number"})
        if privacy._EMAIL.search(x):
            rep.findings.append({"table": table, "row": key, "field": path, "kind": "email address"})
        if leaf in ORGANISER_KEYS and not in_evidence and not privacy.looks_like_organisation(x):
            rep.findings.append({"table": table, "row": key, "field": path, "kind": "organiser may be a person"})


def scan(db) -> ScanReport:
    rep = ScanReport()
    tables = [(t, k, cols, "") for t, k, cols in STORE_TABLES]
    if db.is_pg:
        tables += WRITTEN
    for table, key, cols, where in tables:
        for r in db.execute(f"select {key}, {', '.join(c + '::text' if db.is_pg else c for c in cols)} from {table} {where}").fetchall():
            rep.rows += 1
            for i, c in enumerate(cols):
                scan_value(table, str(r[0]), c, r[i + 1], rep)
    return rep
