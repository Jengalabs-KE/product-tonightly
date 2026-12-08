from collections import Counter

from tonightly_ingest.areas import AREAS
from tonightly_ingest.overture import RELEASE_RE, transform

NAIROBI = AREAS["nairobi"]


def test_transform_shapes_fixture(src_con):
    rows = transform(src_con, NAIROBI, "fixture-release")
    ids = {r.overture_id for r in rows}

    # The unnamed place and the one outside the box are dropped.
    assert "fixture-09" not in ids
    assert "fixture-10" not in ids
    assert len(rows) == 8

    by_id = {r.overture_id: r for r in rows}
    assert by_id["fixture-01"].category == "drinks"
    assert by_id["fixture-01"].subcategory == "hotel_bar"
    assert by_id["fixture-06"].category == "other"  # airport lounge
    assert by_id["fixture-07"].category == "other"  # no taxonomy at all
    assert by_id["fixture-08"].status == "closed_permanently"
    assert by_id["fixture-03"].status == "open"
    assert by_id["fixture-04"].status == "unverified"

    assert Counter(r.category for r in rows) == Counter(
        {"other": 2, "drinks": 1, "food": 1, "nightlife": 1, "hospitality": 1, "getaways": 1, "culture": 1}
    )


def test_licence_and_attribution_recorded_per_row(src_con):
    by_id = {r.overture_id: r for r in transform(src_con, NAIROBI, "fixture-release")}
    grill = by_id["fixture-02"]
    assert grill.licence == "Apache-2.0, CDLA-Permissive-2.0"
    assert "Foursquare" in grill.attribution
    assert by_id["fixture-07"].licence == "CC0-1.0"
    assert by_id["fixture-01"].attribution == "Overture Maps Foundation, overturemaps.org"
    assert grill.raw_facts["release"] == "fixture-release"
    assert {s["dataset"] for s in grill.raw_facts["sources"]} == {"meta", "Foursquare"}


def test_coordinates_come_from_the_point_bbox(src_con):
    by_id = {r.overture_id: r for r in transform(src_con, NAIROBI, "x")}
    assert (by_id["fixture-01"].lng, by_id["fixture-01"].lat) == (36.82, -1.28)


def test_release_listing_parser():
    body = "<Prefix>release/</Prefix><Prefix>release/2026-10-21.0/</Prefix><Prefix>release/2026-11-18.0/</Prefix>"
    assert sorted(RELEASE_RE.findall(body))[-1] == "2026-11-18.0"
