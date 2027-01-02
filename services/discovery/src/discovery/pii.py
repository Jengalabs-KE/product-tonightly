"""The no-personal-data scan (B26 done criterion: "no personal data stored, a scan proves it").

Walks everything discovery stores (its own store, what it remembers about pages, the model queue, and
the candidates and listings it wrote) and looks for phone numbers, email addresses, and organiser
names that may be a private person. It reports where it found them (table, row, field path), never the
values. A business phone on a place the venue itself sent is allowed (docs/product/16) and counted
separately.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Iterator

from . import privacy

# (table, key column, JSON or text columns) for the store, on both databases.
STORE_TABLES = [
    ("discovery_items", "id", ["payload", "reasons", "title", "venue_name"]),
    ("discovery_item_sources", "member_id", ["facts"]),
    ("discovery_page_state", "url_hash", ["items", "body"]),
    ("discovery_extractions", "key", ["input", "result"]),
    ("discovery_history", "id", ["detail"]),
    ("discovery_queue", "id", ["reasons"]),
    # The Instagram trends job (pdig_01): counts and dates only; the scan proves no text crept in.
    ("discovery_trend_tag_days", "tag", ["read_target", "tool"]),
    ("discovery_trend_venue_days", "venue_id", ["read_target", "area", "tool"]),
    ("discovery_trend_area_days", "area", ["read_target", "tool"]),
    ("discovery_trend_own_posts", "venue_id", ["read_target", "tool"]),
    ("discovery_trend_targets", "target", ["last_outcome"]),
    ("discovery_trend_runs", "run_id", ["outcome", "note"]),
]
# Rows the writer made in the shared tables (Postgres only).
WRITTEN = [
    ("candidates", "id", ["fields", "evidence", "kind"],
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
PHONE_ALLOWED = ("discovery_items", "discovery_item_sources", "discovery_page_state", "candidates")
SPACED_PHONE = re.compile(r"(?<![\d.])(?:\+?254|0)[\s-]?[17](?:[\s-]?\d){8}(?!\d|\.\d)")
ICS_IDS = re.compile(r"^(UID|RECURRENCE-ID)[;:].*$", re.M)  # calendar event IDs look like emails; they are not
OBFUSCATED_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+\s*(?:\[at\]|\(at\))\s*[A-Za-z0-9-]+\s*(?:\.|\[dot\]|\(dot\))\s*[A-Za-z]{2,}"
                              r"|[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(?:com|ke|co|org|net)\b", re.I)
IMAGE_NAME = re.compile(r"@\d+x\.(?:png|jpe?g|webp|gif|svg)\b", re.I)


def _place_paths(value: Any, path: str = "") -> set[str]:
    """Paths of the records in a value that are places (kind "place"): a business phone is allowed there only."""
    out: set[str] = set()
    if isinstance(value, dict):
        if value.get("kind") == "place":
            out.add(path)
        for k, x in value.items():
            out |= _place_paths(x, f"{path}.{k}" if path else str(k))
    elif isinstance(value, list):
        for i, x in enumerate(value):
            out |= _place_paths(x, f"{path}[{i}]")
    return out


@dataclass
class ScanReport:
    rows: int = 0
    findings: list[dict[str, str]] = field(default_factory=list)
    business_phones: int = 0

    @property
    def clean(self) -> bool:
        return not self.findings


def _spaced_phone(text: str) -> bool:
    """As in privacy.has_phone: what lies wholly inside a UUID is part of a random id, not a phone."""
    ids = [m.span() for m in privacy._UUID.finditer(text)]
    return any(not any(a <= m.start() and m.end() <= b for a, b in ids) for m in SPACED_PHONE.finditer(text))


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


def scan_value(table: str, key: str, column: str, value: Any, rep: ScanReport, kind: str | None = None) -> None:
    loaded = _load(value)
    places = _place_paths(loaded, column)  # the same path spelling _walk uses
    if kind == "place":
        places.add(column)
    for path, leaf, x in _walk(loaded, column):
        if not isinstance(x, str) or not x or leaf in NOT_PERSONAL_KEYS:
            continue
        in_evidence = ".evidence." in f".{path}." or ".where." in f".{path}."
        if leaf in BUSINESS_PHONE_KEYS and table in PHONE_ALLOWED and any(
                path == f"{p}.{leaf}" or path.startswith(f"{p}.") and path.count(".") <= p.count(".") + 2 for p in places):
            rep.business_phones += 1  # kept only on a place the venue sent (B02 rule)
            continue
        if privacy.has_phone(x) or _spaced_phone(x):
            rep.findings.append({"table": table, "row": key, "field": path, "kind": "phone number"})
        if column == "body":
            x = ICS_IDS.sub("", x)
        emails = [m.group(0) for m in privacy._EMAIL.finditer(x) if not IMAGE_NAME.search(m.group(0))]
        if emails or OBFUSCATED_EMAIL.search(x):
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
            kind = r[cols.index("kind") + 1] if "kind" in cols else None
            for i, c in enumerate(cols):
                if c != "kind":
                    scan_value(table, str(r[0]), c, r[i + 1], rep, kind)
    return rep
