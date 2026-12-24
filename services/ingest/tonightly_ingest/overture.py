"""Overture Maps places: find the release, pull an area, and shape rows for loading.

Overture is open data. Each place lists its sources, and each source carries its own licence
(CDLA-Permissive-2.0 for most, Apache-2.0 for Foursquare, CC0-1.0 for AllThePlaces). We keep the
licences per row so the app can show the right attribution.
"""

from __future__ import annotations

import json
import re
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

import duckdb

from .areas import BBox
from .categories import classify_overture, is_kept_out

BUCKET_HTTP = "https://overturemaps-us-west-2.s3.amazonaws.com"
S3_PLACES = "s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*"
RELEASE_RE = re.compile(r"<Prefix>release/(\d{4}-\d{2}-\d{2}\.\d+)/</Prefix>")

# Credit lines (plan/18; docs.overturemaps.org/attribution, read 8 Dec 2026). Foursquare's rows also carry
# its notice file.
ATTRIBUTION_BY_DATASET = {
    "Foursquare": "Foursquare Labs, Inc. (Apache-2.0; notice: https://opensource.foursquare.com/places-notice-txt/)",
    "AllThePlaces": "AllThePlaces (CC0-1.0)",
}
BASE_ATTRIBUTION = "Overture Maps Foundation, overturemaps.org"

STATUS_MAP = {
    "open": "open",
    "temporarily_closed": "closed_temporarily",
    "permanently_closed": "closed_permanently",
    "closed": "closed_permanently",
}


def latest_release(timeout: float = 30) -> str:
    """Newest release folder in the public Overture bucket, e.g. '2026-11-18.0'."""
    url = f"{BUCKET_HTTP}/?list-type=2&prefix=release/&delimiter=/"
    with urllib.request.urlopen(url, timeout=timeout) as res:  # noqa: S310 (fixed public URL)
        body = res.read().decode()
    releases = sorted(RELEASE_RE.findall(body))
    if not releases:
        raise RuntimeError("No Overture releases found in the public bucket listing")
    return releases[-1]


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region = 'us-west-2';")
    return con


def extract_area(con: duckdb.DuckDBPyConnection, release: str, bbox: BBox, out: Path) -> Path:
    """Copy every Overture place inside the box to a local Parquet file (a cache for reruns)."""
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".part")
    src = S3_PLACES.format(release=release)
    con.execute(
        f"""
        COPY (
          SELECT * EXCLUDE (geometry)
          FROM read_parquet('{src}', hive_partitioning = 1)
          WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ?
        ) TO '{tmp}' (FORMAT parquet)
        """,
        [bbox.min_lng, bbox.max_lng, bbox.min_lat, bbox.max_lat],
    )
    tmp.rename(out)
    return out


# Flattens Overture's nested record into the columns we load. Reads from a relation named `src`.
TRANSFORM_SQL = """
SELECT
  id                                        AS overture_id,
  names."primary"                           AS name,
  taxonomy."primary"                        AS tax_primary,
  taxonomy.hierarchy                        AS tax_hierarchy,
  basic_category                            AS basic_category,
  (bbox.xmin + bbox.xmax) / 2               AS lng,
  (bbox.ymin + bbox.ymax) / 2               AS lat,
  addresses[1].freeform                     AS address,
  addresses[1].locality                     AS locality,
  addresses[1].country                      AS country,
  phones[1]                                 AS phone,
  websites[1]                               AS website,
  confidence                                AS confidence,
  operating_status                          AS operating_status,
  list_sort(list_distinct([s.license FOR s IN sources IF s.license IS NOT NULL])) AS licences,
  list_sort(list_distinct([s.dataset FOR s IN sources IF s.dataset IS NOT NULL])) AS datasets,
  to_json(sources)                          AS sources_json
FROM src
WHERE names."primary" IS NOT NULL
  AND bbox.xmin BETWEEN ? AND ?
  AND bbox.ymin BETWEEN ? AND ?
ORDER BY id
"""


@dataclass
class PlaceRow:
    overture_id: str
    name: str
    category: str
    subcategory: str | None
    lng: float
    lat: float
    address: str | None
    locality: str | None
    country: str | None
    phone: str | None
    website: str | None
    confidence: float | None
    status: str
    licence: str
    attribution: str
    raw_facts: dict = field(default_factory=dict)


def _attribution(datasets: list[str]) -> str:
    extra = [ATTRIBUTION_BY_DATASET[d] for d in datasets if d in ATTRIBUTION_BY_DATASET]
    return "; ".join([BASE_ATTRIBUTION, *extra])


def transform(con: duckdb.DuckDBPyConnection, bbox: BBox, release: str) -> list[PlaceRow]:
    """Shape every row in relation `src` for loading. Rows without a name, and kinds the app keeps out, are dropped."""
    cur = con.execute(
        TRANSFORM_SQL, [bbox.min_lng, bbox.max_lng, bbox.min_lat, bbox.max_lat]
    )
    cols = [d[0] for d in cur.description]
    rows: list[PlaceRow] = []
    for values in cur.fetchall():
        r = dict(zip(cols, values, strict=True))
        # Casinos, betting shops and strip clubs are not in the app.
        if is_kept_out(r["tax_primary"], r["basic_category"], *(r["tax_hierarchy"] or [])):
            continue
        category, subcategory = classify_overture(
            r["tax_primary"], r["tax_hierarchy"], r["basic_category"]
        )
        licences = r["licences"] or ["CDLA-Permissive-2.0"]
        rows.append(
            PlaceRow(
                overture_id=r["overture_id"],
                name=r["name"].strip(),
                category=category,
                subcategory=subcategory,
                lng=round(float(r["lng"]), 7),
                lat=round(float(r["lat"]), 7),
                address=r["address"],
                locality=r["locality"],
                country=r["country"],
                phone=r["phone"],
                website=r["website"],
                confidence=r["confidence"],
                status=STATUS_MAP.get(r["operating_status"] or "", "unverified"),
                licence=", ".join(licences),
                attribution=_attribution(r["datasets"] or []),
                raw_facts={
                    "release": release,
                    "taxonomy": {"primary": r["tax_primary"], "hierarchy": r["tax_hierarchy"]},
                    "basic_category": r["basic_category"],
                    "operating_status": r["operating_status"],
                    "sources": json.loads(r["sources_json"]) if r["sources_json"] else [],
                },
            )
        )
    return rows


def load_parquet_as_src(con: duckdb.DuckDBPyConnection, path: Path) -> None:
    con.execute(f"CREATE OR REPLACE VIEW src AS SELECT * FROM read_parquet('{path}')")
