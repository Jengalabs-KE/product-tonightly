"""The Apify plug-ins: mapping, and nothing about a reviewer gets past the door."""

import json
from dataclasses import asdict
from pathlib import Path

import pytest

from tonightly_vendor import formats, reader
from tonightly_vendor.model import MAX_EXCERPT_CHARS, MAX_EXCERPTS, VendorPlace

FIX = Path(__file__).parent / "fixtures"
SAMPLES = Path(__file__).parent.parent / "samples"


@pytest.fixture()
def small():
    return reader.read(FIX / "apify-small.json", formats.get("apify-google-maps"))


def test_maps_the_documented_fields(small):
    p = next(p for p in small.places if p.vendor_id == "ChIJsample0000000001")
    assert p.name == "Sample Rooftop Social"
    assert (p.category, p.subcategory) == ("drinks", "bar")
    assert p.country == "KE" and p.locality == "Westlands"
    assert p.phone == "+254200000001"
    assert p.website == "https://rooftop-social.example"
    assert p.rating == 4.4 and p.rating_count == 1210
    assert p.spread == {"1": 20, "2": 30, "3": 100, "4": 400, "5": 660}
    assert p.price_band == 2
    assert p.status == "open"
    assert p.hours == {
        "0": ["12:00-23:00"],
        "1": [],
        "4": ["12:00-02:00"],
        "5": ["11:00-15:00", "18:00-23:00"],
        "6": ["00:00-24:00"],
    }


def test_excerpts_are_short_few_newest_and_clean(small):
    p = next(p for p in small.places if p.vendor_id == "ChIJsample0000000001")
    assert 0 < len(p.excerpts) <= MAX_EXCERPTS
    assert all(len(e.text) <= MAX_EXCERPT_CHARS for e in p.excerpts)
    dates = [e.review_date for e in p.excerpts]
    assert dates == sorted(dates, reverse=True)
    joined = " ".join(e.text for e in p.excerpts)
    assert "0712" not in joined and "kamau@" not in joined and "@theta_eats" not in joined
    assert "[removed]" in joined
    long = next(e for e in p.excerpts if e.text.startswith("Lovely views"))
    assert long.text.endswith("…") and len(long.text) <= 300


def test_no_reviewer_identity_photo_or_owner_reply_survives(small):
    dumped = json.dumps([asdict(p) for p in small.places], default=str)
    for banned in ("Made-up Reviewer", "999000001", "example.invalid", "Thanks Alpha", "reviewer", "photo"):
        assert banned not in dumped, banned
    assert set(asdict(small.places[0])) == {f for f in VendorPlace.__dataclass_fields__}


def test_broken_records_are_counted_without_their_content(small):
    assert small.records == 6
    assert small.skipped["broken"] == 3
    assert small.skipped["repeated"] == 1
    assert all(e.startswith("record ") for e in small.errors)
    assert not any("No place id" in e or "Bad location" in e for e in small.errors)


def test_a_repeated_place_keeps_the_newest_copy(small):
    cafe = next(p for p in small.places if p.vendor_id == "ChIJsample0000000002")
    assert cafe.rating_count == 90 and cafe.status == "closed_permanently" and cafe.country == "KE"


def test_reviews_only_format_groups_by_place(tmp_path):
    rows = [
        {
            "placeId": "ChIJx",
            "name": "Made-up Person",
            "reviewerId": "1",
            "text": f"Review number {i} was fine enough.",
            "stars": 4,
            "publishedAtDate": f"2026-10-{i + 1:02d}T10:00:00Z",
        }
        for i in range(8)
    ]
    f = tmp_path / "reviews.jsonl"
    f.write_text("\n".join(json.dumps(r) for r in rows))
    res = reader.read(f, formats.get("apify-google-maps-reviews"))
    assert list(res.reviews) == ["ChIJx"]
    got = res.reviews["ChIJx"].excerpts
    assert len(got) == 5 and got[0].text.startswith("Review number 7")
    assert "Made-up Person" not in json.dumps([asdict(e) for e in got], default=str)


def test_items_wrapper_and_unknown_format(tmp_path):
    f = tmp_path / "wrapped.json"
    f.write_text(json.dumps({"items": [{"title": "X Bar", "placeId": "p1", "location": {"lat": -1.2, "lng": 36.8}}]}))
    assert len(reader.read(f, formats.get("apify-google-maps")).places) == 1
    with pytest.raises(SystemExit):
        formats.get("someone-elses-scraper")


def test_the_committed_samples_hold_no_real_looking_reviewer_data():
    names = 0
    for f in sorted(SAMPLES.glob("*.json*")):
        text = f.read_text()
        rows = [json.loads(x) for x in text.splitlines() if x.strip()] if f.suffix == ".jsonl" else json.loads(text)
        reviews = [r for row in rows for r in (row.get("reviews") or [])] + [r for r in rows if "reviewId" in r]
        for r in reviews:
            names += 1
            assert str(r.get("name", "Made-up")).startswith("Made-up"), f.name
            for k in ("reviewerUrl", "reviewerPhotoUrl", "reviewUrl"):
                assert not r.get(k) or ".example.invalid/" in r[k], (f.name, k)
    assert names > 0


def test_a_json_lines_file_with_one_record(tmp_path):
    f = tmp_path / "one.jsonl"
    f.write_text(json.dumps({"title": "X Bar", "placeId": "p1", "location": {"lat": -1.2, "lng": 36.8}}) + "\n")
    assert len(reader.read(f, formats.get("apify-google-maps")).places) == 1
