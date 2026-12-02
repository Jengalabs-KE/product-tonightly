"""Dry run on the Nairobi sample prints loaded, matched, new and unsure counts. No network, no database."""

import json
import re
from pathlib import Path

from tonightly_ingest import cli

FIXTURES = Path(__file__).parent / "fixtures"


def test_dry_run_prints_counts(capsys, tmp_path):
    review = tmp_path / "review.jsonl"
    code = cli.main([
        "osm", "--area", "nairobi", "--dry-run",
        "--input", str(FIXTURES / "osm_overpass_sample.json"),
        "--overture-input", str(FIXTURES / "overture_places_sample.ndjson"),
        "--review-file", str(review),
    ])
    out = capsys.readouterr().out
    assert code == 0
    found = re.findall(r"^\s+(loaded|matched|new|unsure)\s+([\d,]+)$", out, re.M)
    counts = {k: int(v.replace(",", "")) for k, v in found}
    # Matched: rooftop bar (exact), grill house (near name), old cinema (closed in both).
    # New: dance club (same name 2 km away), garden cafe. Unsure: city hotel (280 m), resort (closed in OSM only).
    assert counts == {"loaded": 7, "matched": 3, "new": 2, "unsure": 2}
    assert "nothing written to the database" in out

    rows = [json.loads(line) for line in review.read_text().splitlines()]
    assert {(r["osm_id"], r["reason"]) for r in rows} == {("node/1004", "weak_match"), ("node/1006", "status_conflict")}
    assert rows[0]["possible"]["key"].startswith("fixture-")


def test_dry_run_without_overture_extract_says_so(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    code = cli.main(["osm", "--dry-run", "--input", str(FIXTURES / "osm_overpass_sample.json")])
    assert code == 2
    assert "No Overture extract" in capsys.readouterr().err
