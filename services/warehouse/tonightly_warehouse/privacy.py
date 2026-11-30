"""The privacy check: no name, number or exact coordinate in any Parquet file in the lake.

Run after every export and build; a finding fails the run. It reads every file and looks at:

- column names: none may be named like personal data (name, phone, email, address, text, lat, ...),
  except the public words in reference tables (`specs.REFERENCE_TEXT_COLUMNS`);
- column types: no binary (an encrypted phone is still a phone) and no geometry;
- every text value, inside lists and JSON too: no phone-shaped number, no email address, no
  coordinate pair, no long digit run (UUIDs are taken out first);
- every number: none that looks like a Kenyan coordinate (a latitude of -5 to 5 or a longitude of
  33.5 to 42 with four or more decimals), except in columns that are known measures;
- optionally, a list of names that must never appear (the fixture people, in the tests).
"""

from __future__ import annotations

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

PATTERNS = {
    "phone number": re.compile(r"(?<![0-9])(?:\+?254|0)[0-9 ]{8,11}[0-9](?![0-9])"),
    "email address": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    "coordinate pair": re.compile(r"-?[0-9]{1,3}\.[0-9]{4,}\s*,\s*-?[0-9]{1,3}\.[0-9]{4,}"),
    "long digit run": re.compile(r"[0-9]{9,}"),
}
UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
TIMESTAMP_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9:.]+(?:Z|[+-][0-9:]+)?")
HASH_RE = re.compile(r"\b[0-9a-f]{32,64}\b")

# Number columns that are measures, not places.
MEASURE_COLUMNS = re.compile(
    r"(share|rate|reliability|confidence|score|momentum|minutes|seconds|hours|rating|overall|weight|value|numerator|"
    r"denominator|median|p90|cost|spend|usd|trust|parse_confidence|match_score|value_number|taste_vector|"
    r"category_weights|criteria|freshness)", re.I)


def _table_of(path: Path, lake: Lake) -> str:
    rel = path.relative_to(lake.root).parts
    if rel[0] == "landing":
        return rel[1]
    return path.stem


def _clean(s: str) -> str:
    return HASH_RE.sub("", TIMESTAMP_RE.sub("", UUID_RE.sub("", s)))


def scan(lake: Lake, forbidden_names: list[str] | None = None) -> list[dict]:
    con = duckdb.connect()
    findings: list[dict] = []
    names = [n for n in (forbidden_names or []) if len(n) >= 3]
    name_re = re.compile(r"\b(" + "|".join(re.escape(n) for n in names) + r")\b", re.I) if names else None
    for f in lake.all_parquet():
        table = _table_of(f, lake)
        src = f"read_parquet({sql_str(str(f))})"
        cols = con.execute(f"describe select * from {src}").fetchall()
        for col, typ, *_ in cols:
            where = f"{f.relative_to(lake.root)}:{col}"
            if PERSONAL_COLUMN.match(col) and (table, col) not in REFERENCE_TEXT_COLUMNS:
                findings.append({"where": where, "what": "column named like personal data"})
            t = typ.upper()
            if t in ("BLOB", "GEOMETRY") or t.startswith("BLOB"):
                findings.append({"where": where, "what": f"{t.lower()} column"})
                continue
            if t in ("DOUBLE", "FLOAT", "REAL") or t.startswith("DECIMAL"):
                if MEASURE_COLUMNS.search(col):
                    continue
                n = con.execute(f"""select count(*) from {src} where "{col}" is not null
                    and abs("{col}" * 10000 - round("{col}" * 10000)) < 1e-6 and abs("{col}" * 1000 - round("{col}" * 1000)) > 1e-6
                    and (("{col}" between -5 and 5.5) or ("{col}" between 33.5 and 42))""").fetchone()[0]
                if n:
                    findings.append({"where": where, "what": f"{n} numbers that look like coordinates"})
                continue
            if t in ("VARCHAR", "JSON") or t.endswith("[]") or t.startswith("STRUCT") or t.startswith("MAP"):
                if (table, col) in REFERENCE_TEXT_COLUMNS:
                    vals = []
                else:
                    vals = [r[0] for r in con.execute(f'select distinct cast("{col}" as varchar) from {src} '
                                                      f'where "{col}" is not null').fetchall()]
                for v in vals:
                    c = _clean(v)
                    for what, rx in PATTERNS.items():
                        if rx.search(c):
                            findings.append({"where": where, "what": what, "sample": rx.search(c).group(0)[:4] + "…"})
                            break
                    else:
                        if name_re and name_re.search(v):
                            findings.append({"where": where, "what": "a person's name", "sample": name_re.search(v).group(0)})
    return findings
