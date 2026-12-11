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


# Records of one venue become one place (part fix1) --------------------------------------------------

LAT0, LNG0 = -1.2700, 36.7500


def rec(num, name, dlat=0.0, labels=("Dining and Drinking > Restaurant",), closed=None, **extra):
    row = {"fsq_place_id": f"fx-{num:02d}", "name": name, "latitude": round(LAT0 + dlat, 7), "longitude": LNG0,
           "country": "KE", "fsq_category_labels": list(labels), "date_closed": closed, **extra}
    return next(fsq.shape([row], NAIROBI, "file-x"))


def plan_for(records, targets=()):
    targets = list(targets)
    return fsq.plan_matches(records, targets, targets, records)


def test_two_records_of_one_venue_make_one_new_place_with_both_ids():
    a, b = rec(1, "Fixture Twin Grill"), rec(2, "Fixture Twin Grill", dlat=0.0002, tel="+254 700 000 222")
    plan = plan_for([b, a])  # the file order does not matter
    assert [v.key for v in plan.result.new] == ["fx-01"] and plan.members == {"fx-01": ["fx-02"]}
    counts = fsq.dry_run_counts([a, b], plan)
    assert counts["new"] == 1 and counts["twins"] == 1 and counts["unsure"] == 0
    assert plan_for([a, b]).members == plan.members  # same answer every run


def test_two_different_venues_nearby_stay_two_places():
    a, b = rec(1, "Fixture Alpha Grill"), rec(2, "Fixture Zebra Lounge", dlat=0.0002)
    plan = plan_for([a, b])
    assert sorted(v.key for v in plan.result.new) == ["fx-01", "fx-02"] and not plan.members


def test_two_branches_about_100_m_apart_go_to_review_once_not_into_two_places():
    a, b = rec(1, "Fixture Java Grill"), rec(2, "Fixture Java Grill 2", dlat=0.0009)  # different number, ~100 m
    plan = plan_for([a, b])
    assert [v.key for v in plan.result.new] == ["fx-01"] and not plan.members
    assert [(p.osm.key, p.other.key, p.reason) for p in plan.twin_unsure] == [("fx-02", "fx-01", "weak_match")]
    assert fsq.dry_run_counts([a, b], plan)["unsure"] == 1


def test_a_second_record_of_a_venue_joins_a_place_that_is_there_and_the_dry_run_agrees():
    here = Venue("place-1", "Fixture Twin Grill", LNG0, LAT0, "food")
    a, b = rec(1, "Fixture Twin Grill"), rec(2, "Fixture Twin Grill")
    plan = plan_for([a, b], [here])
    assert [(p.osm.key, p.other.key) for p in plan.result.matched] == [("fx-01", "place-1")]
    assert plan.members == {"fx-01": ["fx-02"]} and not plan.result.new and not plan.result.unsure
    counts = fsq.dry_run_counts([a, b], plan)
    assert (counts["matched"], counts["twins"], counts["new"]) == (1, 1, 0)


def test_a_removed_place_still_blocks_both_records():
    gone = Venue("place-1", "Fixture Twin Grill", LNG0, LAT0, "food", blocked=True)
    a, b = rec(1, "Fixture Twin Grill"), rec(2, "Fixture Twin Grill")
    plan = plan_for([a, b], [gone])
    assert not plan.result.new and len(plan.result.skipped) == 1 and plan.members == {"fx-01": ["fx-02"]}
    assert fsq.dry_run_counts([a, b], plan)["skipped_removed"] == 2


def test_a_closed_duplicate_never_creates_a_place_and_is_not_grouped():
    a, closed = rec(1, "Fixture Twin Grill"), rec(2, "Fixture Twin Grill", closed="2026-10-01")
    plan = plan_for([a, closed])
    assert [v.key for v in plan.result.new] == ["fx-01", "fx-02"] and not plan.members  # fx-02 is closed_left
    counts = fsq.dry_run_counts([a, closed], plan)
    assert counts["new"] == 1 and counts["closed_left"] == 1


def test_a_chain_sharing_a_website_is_not_merged_by_the_website():
    a = rec(1, "Fixture Chain Cafe", website="https://chain.example.com")
    b = rec(2, "Fixture Chain Cafe", dlat=0.0030, website="https://chain.example.com")  # ~330 m away
    plan = plan_for([a, b])
    assert not plan.members and [p.osm.key for p in plan.twin_unsure] == ["fx-02"]  # asked about, never merged
