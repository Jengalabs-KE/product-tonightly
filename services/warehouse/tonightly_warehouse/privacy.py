"""The privacy check: no name, number or exact coordinate in any Parquet file in the lake.

Run after every export and build; a finding fails the run. It reads every file and looks at:

- column names: none may be named like personal data (name, phone, email, address, text, lat, ...), except the
  public words in reference tables (`specs.REFERENCE_TEXT_COLUMNS`);
- column types: no binary (an encrypted phone is still a phone) and no geometry;
- every value, walked into lists, structs, maps and JSON:
  - text: no phone number (spaces, dashes, dots and brackets between digits are ignored), email address,
    coordinate (a number with five or more decimals), or long run of digits; UUIDs, times and hex fingerprints
    are taken out first; optionally no name from a given list (the fixture people, in tests);
  - whole numbers: none shaped like a phone number (9 digits, or 12 starting 254), except money and counts in
    `WHOLE_NUMBER_MEASURES`;
  - other numbers: none with four or more decimals inside the range of a latitude or longitude, except the
    measure columns in `MEASURES` (exact column names, so `lat_value` is not let off).

Findings say where and what, never the value itself: the run report is read by staff.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

import duckdb

from .db import sql_str
from .lake import Lake
from .specs import REFERENCE_TEXT_COLUMNS

PERSONAL_COLUMN = re.compile(
    r"^(name|first_name|last_name|full_name|display_name|handle|username|phone|phone_number|msisdn|whatsapp|"
    r"whatsapp_number|email|address|street|lat|lng|lon|latitude|longitude|location|coords?|point|geom|geometry|"
    r"start_point|venue_location|text|body|notes?|message|comment|title|description|bio|contact|contact_enc|"
    r"requester_contact_enc|ip|ip_address|device_id|push_token|date_of_birth|dob|allergies|intolerances|diet|"
    r"faith_rules|budget_cap_minor|not_tonight|table_name|organiser_name|performers|url|link|website|instagram|"
    r"payee_ref|payee_name|receipt_hash|phone_hash|contact_hash|user_id|author_id|payer_id|requested_by|decided_by|"
    r"checked_by|claimed_by|organiser_id|pitched_by|created_by)$")

SEPARATED_DIGITS = re.compile(r"(?<=[0-9])[ \-.()/]+(?=[0-9])")
PATTERNS = {
    "phone number": re.compile(r"(?<![0-9])(?:\+?254|0)?[17][0-9]{8}(?![0-9])"),
    "email address": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    "coordinate": re.compile(r"(?<![0-9.])-?[0-9]{1,3}\.[0-9]{5,}(?![0-9])"),
    "long digit run": re.compile(r"[0-9]{9,}"),
}
UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
TIMESTAMP_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9:.]+(?:Z|[+-][0-9:]+)?)?")
HASH_RE = re.compile(r"\b[0-9a-f]{32,64}\b")

# Decimal measures (shares, scores, vectors): exact column names.
MEASURES = {
    "confidence", "reliability", "rating", "overall", "weight", "trust_weight", "parse_confidence", "match_score",
    "value_number", "taste_vector", "category_weights", "criteria", "value", "numerator", "denominator",
    "share_of_cap", "freshness_share", "reply_rate", "confirm_rate", "median_reply_minutes", "p90_reply_minutes",
    "momentum", "current_reliability", "proposed_reliability", "value_score", "hours_before_start", "spread",
}
# Whole numbers that may be large: money in minor units or micro-dollars, counts, row numbers.
WHOLE_NUMBER_MEASURES = re.compile(
    r"^(.*_minor|.*_micro_usd|tokens_in|tokens_out|latency_ms|last_seq|seq|history_id|rows_removed|rating_count|"
    r"events|users|id|fetched|new_count|changed|errors|use_count|count|views|seconds_to_result|numerator|"
    r"denominator)$")


def _table_of(path: Path, lake: Lake) -> str:
    rel = path.relative_to(lake.root).parts
    if rel[0] == "landing":
        return rel[1]
    if rel[0] == "audit":
        return f"audit_{rel[1]}"
    return path.stem


def _clean(s: str) -> str:
    return HASH_RE.sub(" ", TIMESTAMP_RE.sub(" ", UUID_RE.sub(" ", s)))


def _walk(v, out: list) -> None:
    if isinstance(v, dict):
        for x in v.values():
            _walk(x, out)
    elif isinstance(v, list):
        for x in v:
            _walk(x, out)
    elif isinstance(v, str):
        if v[:1] in "{[":  # JSON held as text is walked too
            try:
                _walk(json.loads(v), out)
                return
            except ValueError:
                pass
        out.append(v)
    elif isinstance(v, (int, float)) and not isinstance(v, bool):
        out.append(v)


def _looks_like_coordinate(x: float) -> bool:
    if not math.isfinite(x) or abs(x) > 180:
        return False
    return abs(round(x * 1000) - x * 1000) > 1e-6  # four or more decimals


def _looks_like_phone(n: int) -> bool:
    n = abs(n)
    return 100_000_000 <= n <= 999_999_999 or 254_000_000_000 <= n <= 254_999_999_999


def _check(v, col: str, name_re: re.Pattern | None) -> str | None:
    if isinstance(v, str):
        c = _clean(v)
        # 0712-345-678 reads as 0712345678; coordinates are matched before the decimal point is joined away.
        joined = SEPARATED_DIGITS.sub("", c)
        what = next((w for w, rx in PATTERNS.items() if rx.search(c if w == "coordinate" else joined)), None)
        if what is None and name_re and name_re.search(v):
            what = "a person's name"
        return what
    if isinstance(v, int):
        if not WHOLE_NUMBER_MEASURES.match(col) and _looks_like_phone(v):
            return "number shaped like a phone number"
        return None
    if isinstance(v, float) and col not in MEASURES and _looks_like_coordinate(v):
        return "number that looks like a coordinate"
    return None


def scan(lake: Lake, forbidden_names: list[str] | None = None) -> list[dict]:
    con = duckdb.connect()
    findings: list[dict] = []
    names = [n for n in (forbidden_names or []) if len(n) >= 3]
    name_re = re.compile(r"\b(" + "|".join(re.escape(n) for n in names) + r")\b", re.I) if names else None
    for f in lake.all_parquet():
        table = _table_of(f, lake)
        src = f"read_parquet({sql_str(str(f))})"
        for col, typ, *_ in con.execute(f"describe select * from {src}").fetchall():
            where = f"{f.relative_to(lake.root)}:{col}"
            t = typ.upper()
            if PERSONAL_COLUMN.match(col) and (table, col) not in REFERENCE_TEXT_COLUMNS:
                findings.append({"where": where, "what": "column named like personal data"})
            if "BLOB" in t or "GEOMETRY" in t:
                findings.append({"where": where, "what": f"{t.lower()} column"})
                continue
            if (table, col) in REFERENCE_TEXT_COLUMNS or t in ("BOOLEAN", "UUID", "DATE") or t.startswith("TIMESTAMP"):
                continue
            hits: dict[str, int] = {}
            for (j,) in con.execute(f'select distinct to_json("{col}")::varchar from {src} '
                                    f'where "{col}" is not null').fetchall():
                vals: list = []
                _walk(json.loads(j), vals)
                for v in vals:
                    what = _check(v, col, name_re)
                    if what:
                        hits[what] = hits.get(what, 0) + 1
            findings.extend({"where": where, "what": what, "count": n} for what, n in hits.items())
    return findings
