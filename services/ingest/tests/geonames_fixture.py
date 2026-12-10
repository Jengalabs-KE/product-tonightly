"""A small GeoNames-shaped fixture: made-up names on test shapes (tests/fixtures/geonames/geo).

The dump has 19 tab-separated columns and the alternate names file 10, as in GeoNames' readme.txt.
Every name here is invented. Nothing is downloaded.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import Path

GEO_DIR = Path(__file__).parent / "fixtures" / "geonames" / "geo"

# geonameid, name, ascii name, feature class, feature code, lat, lng
RECORDS = [
    ("100001", "Alpha Estate", "Alpha Estate", "P", "PPLX", -1.25, 36.72),  # kept, in alpha
    ("100002", "Beta Gardens", "Beta Gardens", "P", "PPLX", -1.25, 36.78),  # kept, in beta (Ward A, east of the cut)
    ("100003", "Béta East", "Beta East", "L", "LCTY", -1.25, 36.85),  # kept, in beta; two spellings
    ("100004", "Outer Village", "Outer Village", "P", "PPL", -1.40, 36.65),  # kept, in no launch area
    ("100005", "Test Stream", "Test Stream", "H", "STM", -1.26, 36.72),  # dropped: water
    ("100006", "Test Hotel", "Test Hotel", "S", "HTL", -1.25, 36.73),  # dropped: a building, not an area
    ("100007", "Hole Place", "Hole Place", "P", "PPLX", -1.40, 37.00),  # dropped: in the county's hole
    ("100008", "Far Town", "Far Town", "P", "PPL", -4.05, 39.66),  # dropped: outside the county
    ("100009", "Old Ruin", "Old Ruin", "P", "PPLQ", -1.25, 36.74),  # dropped: abandoned place
    ("100010", "Ward Zero", "Ward Zero", "A", "ADM4", -1.22, 36.88),  # kept, in beta (beta wins over gamma)
]

# alternateNameId, geonameid, isolanguage, alternate name
ALTERNATES = [
    ("1", "100001", "en", "Alpha Est"),
    ("2", "100001", "sw", "Mtaa wa Alpha"),
    ("3", "100001", "", "Alfa Estate"),
    ("4", "100001", "link", "https://en.wikipedia.org/wiki/Alpha"),
    ("5", "100001", "post", "00100"),
    ("6", "100001", "fr", "Domaine Alpha"),
    ("7", "100002", "wkdt", "Q123"),
    ("8", "100002", "en", "beta  gardens"),  # the same name: kept once
    ("9", "100005", "en", "River alt"),  # its record is dropped
    ("10", "100003", "abbr", "BE"),
    ("11", "100003", "", "http://example.org"),
    ("12", "100004", "EN", "Outer Vlg"),
]

KEPT_IDS = {"100001", "100002", "100003", "100004", "100010"}
EXPECTED_NAMES = 10


def dump_line(gid, name, ascii_name, cls, code, lat, lng, modified="2026-11-30"):
    cols = [gid, name, ascii_name, "", str(lat), str(lng), cls, code, "KE", "", "30", "", "", "", "0", "", "1700",
            "Africa/Nairobi", modified]
    return "\t".join(cols)


def alt_line(alt_id, gid, lang, name):
    return "\t".join([alt_id, gid, lang, name, "", "", "", "", "", ""])


def dump_text(records=RECORDS, modified="2026-11-30"):
    return "".join(dump_line(*r, modified=modified) + "\n" for r in records)


def alt_text(alternates=ALTERNATES):
    return "".join(alt_line(*a) + "\n" for a in alternates)


def zip_bytes(member: str, text: str | bytes) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(member, text)
    return buf.getvalue()


def write_zips(folder: Path, records=RECORDS, alternates=ALTERNATES) -> tuple[Path, Path]:
    folder.mkdir(parents=True, exist_ok=True)
    dump, alt = folder / "KE.zip", folder / "alternates-KE.zip"
    dump.write_bytes(zip_bytes("KE.txt", dump_text(records)))
    alt.write_bytes(zip_bytes("KE.txt", alt_text(alternates)))
    return dump, alt
