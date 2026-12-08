"""Foursquare open places: shaping, categories, closed dates, no email, and the match step.

Made-up fixture rows only. No network and no database (the database tests are in test_fsq_load.py).
"""

import json
from pathlib import Path

import duckdb

from tonightly_ingest import cli, fsq
from tonightly_ingest.areas import AREAS
from tonightly_ingest.match import Venue, match

NAIROBI = AREAS["nairobi"]
FIXTURES = Path(__file__).parent / "fixtures"
SAMPLE = FIXTURES / "fsq_places_sample.ndjson"


def places():
    found, _ = fsq.read_file(SAMPLE, NAIROBI)
    return {p.fsq_id[-1]: p for p in found}


def test_shape_keeps_named_rows_inside_the_box():
    by = places()
    # Row 4 is in Mombasa (outside the box); row 6 has no name.
    assert sorted(by) == ["1", "2", "3", "5", "7", "8"]


def test_categories_map_to_ours_and_everyday_rows_are_other():
    by = places()
    assert (by["1"].category, by["1"].subcategory) == ("drinks", "bar")  # Rooftop Bar -> bar
    assert (by["3"].category, by["3"].subcategory) == ("nightlife", "lounge")
    # The first going-out label wins, most specific segment first.
    assert (by["5"].category, by["5"].subcategory) == ("nightlife", "jazz_and_blues_venue")
    assert (by["7"].category, by["7"].subcategory) == ("food", "restaurant")
    assert (by["2"].category, by["2"].subcategory) == ("other", "convenience_store")
    assert (by["8"].category, by["8"].subcategory) == ("other", "pharmacy")
    assert [k for k, p in sorted(by.items()) if p.going_out] == ["1", "3", "5", "7"]


def test_classify_labels_falls_back_to_top_level_and_other():
    assert fsq.classify_labels(["Dining and Drinking > Something New"]) == (
        "food", "food_and_drink", "Dining and Drinking > Something New")
    assert fsq.classify_labels([]) == ("other", "other", None)
    assert fsq.classify_labels(["Retail > Shoe Store", "Dining and Drinking > Bar"])[:2] == ("drinks", "bar")


def test_closed_dates_are_kept_and_never_written_as_status():
    by = places()
    assert by["3"].closed and by["3"].closed_on == "2026-05-15"
    assert by["3"].raw_facts["date_closed"] == "2026-05-15"
    assert not by["1"].closed
    assert "status" not in by["3"].fields() and "hours" not in by["1"].fields()


def test_no_email_is_read_or_kept():
    rows = fsq.read_rows(SAMPLE, NAIROBI)
    assert rows and all("email" not in r for r in rows)
    for p in places().values():
        dump = json.dumps({**p.fields(), **p.raw_facts})
        assert "@example.com" not in dump
        assert "email" not in dump


def test_fields_licence_and_links():
    p = places()["1"]
    assert p.country == "KE"
    assert p.phone == "+254 700 000001"
    assert p.instagram == "https://www.instagram.com/fixture_rooftop"
    assert places()["5"].instagram == "https://www.instagram.com/fixture_jazz"
    assert p.licence == "Apache-2.0"
    assert "Foursquare" in p.attribution and "Apache" in p.attribution
    assert p.raw_facts["url"] == "https://foursquare.com/v/fx0000000000000000000001"
    assert p.raw_facts["date_refreshed"] == "2026-10-01"


def test_parquet_reads_the_same_as_ndjson(tmp_path):
    out = tmp_path / "fsq.parquet"
    con = duckdb.connect()
    con.execute(f"COPY (SELECT * FROM read_json('{SAMPLE}', format = 'newline_delimited')) TO '{out}' (FORMAT parquet)")
    from_parquet, v1 = fsq.read_file(out, NAIROBI)
    from_json, _ = fsq.read_file(SAMPLE, NAIROBI)
    assert [p.fields() for p in from_parquet] == [p.fields() for p in from_json]
    assert v1.startswith("file-")
    folder = tmp_path / "release"
    folder.mkdir()
    out.rename(folder / "part-0.parquet")
    assert len(fsq.read_file(folder, NAIROBI)[0]) == 6


def test_file_version_changes_with_the_file(tmp_path):
    f = tmp_path / "a.ndjson"
    f.write_text(SAMPLE.read_text())
    first = fsq.file_version(f)
    assert fsq.file_version(f) == first
    f.write_text(SAMPLE.read_text() + "\n")
    assert fsq.file_version(f) != first


def held_places():
    return [
        Venue("ov-1", "Fixture Rooftop Bar", 36.82, -1.28, "drinks"),
        Venue("ov-3", "Fixture Gone Lounge", 36.81, -1.27, "nightlife"),
        Venue("ov-7", "Fixture Java Grill", 36.8000, -1.26365, "food"),  # ~150 m away
        Venue("ov-8", "Fixture Pharmacy", 36.79, -1.29, "other"),
    ]


def test_match_step_joins_clear_twins_and_sends_unsure_to_review():
    found = list(places().values())
    result = match([fsq.as_venue(p) for p in found], held_places())
    assert {(x.osm.key[-1], x.other.key) for x in result.matched} == {("1", "ov-1"), ("3", "ov-3"), ("8", "ov-8")}
    assert [(x.osm.key[-1], x.other.key, x.reason) for x in result.unsure] == [("7", "ov-7", "weak_match")]
    assert sorted(v.key[-1] for v in result.new) == ["2", "5"]

    counts = fsq.dry_run_counts(found, result)
    # Rooftop bar and pharmacy join (an everyday row may join); the closed lounge goes to a person as a
    # closure; the jazz spot is new; the corner shop is everyday, so it is never added.
    assert counts == {"loaded": 6, "matched": 2, "new": 1, "unsure": 1, "everyday_left": 1, "closed_left": 0,
                      "closures": 1, "skipped_removed": 0}


def test_a_removed_twin_is_skipped_not_added():
    found = [places()["1"]]
    blocked = [Venue("ov-1", "Fixture Rooftop Bar", 36.82, -1.28, "drinks", blocked=True)]
    result = match([fsq.as_venue(p) for p in found], blocked)
    assert not result.new and not result.matched and len(result.skipped) == 1


def test_closed_row_with_no_twin_is_never_added():
    found = list(places().values())
    result = match([fsq.as_venue(p) for p in found], [])
    counts = fsq.dry_run_counts(found, result)
    assert counts["closed_left"] == 1 and counts["new"] == 3 and counts["everyday_left"] == 2


def test_cli_without_a_file_says_it_is_waiting(capsys, monkeypatch):
    monkeypatch.delenv("INGEST_FSQ_PATH", raising=False)
    assert cli.main(["fsq", "--area", "nairobi"]) == 0
    out = capsys.readouterr().out
    assert "waiting on Nilay" in out and "Nothing was loaded" in out


def test_cli_dry_run_prints_counts(capsys):
    code = cli.main([
        "fsq", "--area", "nairobi", "--dry-run", "--input", str(SAMPLE),
        "--overture-input", str(FIXTURES / "overture_places_sample.ndjson"),
    ])
    out = capsys.readouterr().out
    assert code == 0
    assert "Shaped 6 named places from Foursquare" in out
    assert "nothing written to the database" in out
    assert "Foursquare Labs" in out
