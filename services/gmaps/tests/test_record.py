"""Record shape, provenance on every row, and nothing personal kept."""

from __future__ import annotations

import json
from datetime import UTC, datetime

import pytest
from conftest import PAGES

from tonightly_gmaps.load import load_rows, scan_rows
from tonightly_gmaps.record import Refused, shape

WHEN = datetime(2026, 12, 9, 1, 30, tzinfo=UTC)
PROVENANCE_FIELDS = {"source", "external_id", "url", "licence_class", "credit", "fetched_at", "extract_version"}
PLANTED = ["Jane Testperson", "John Example", "jane.test@example.com", "owner@test-rooftop.example",
           "photo-of-people", "contrib", "DJ night", "Parking?", "0722 000 111", "Great views"]


def _page(name: str) -> dict:
    return json.loads((PAGES / f"{name}.json").read_text(encoding="utf-8"))


def test_shape_keeps_the_venue_facts():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    assert rec.google_place_id == "ChIJTestPlaceAAA1"
    assert rec.name == "Test Rooftop Lounge"
    assert rec.address == "Test Towers, 12 Example Road, Nairobi"
    assert (rec.lat, rec.lng) == (-1.2921, 36.8219)
    assert rec.category == "drinks" and rec.subcategory == "cocktail bar"
    assert rec.hours == {"0": ["17:00-23:00"], "4": ["17:00-02:00"]}
    assert rec.price_band == 2
    assert (rec.rating, rec.rating_count) == (4.4, 1210)
    assert rec.status == "open"
    assert rec.phone == "+254712345678"
    assert rec.website == "https://test-rooftop.example"


def test_every_provenance_field_and_the_source_tag():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    p = rec.provenance.__dict__
    assert set(p) == PROVENANCE_FIELDS
    assert all(p.values())
    assert p["source"] == "google_maps_web"
    assert p["external_id"] == "ChIJTestPlaceAAA1"
    assert p["url"] == "https://www.google.com/maps/place/?q=place_id:ChIJTestPlaceAAA1"
    assert p["licence_class"] == "public_page"
    assert p["credit"] == "Google Maps"
    assert p["fetched_at"] == "2026-12-09T01:30:00+00:00"
    assert p["extract_version"] == "gmaps-shape-1"


def test_load_rows_carry_provenance():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rows = load_rows(rec, "place-1", "src-gmaps")
    tables = {r.table for r in rows}
    assert tables == {"place_ratings_external", "place_sources", "place_external_ids"}
    for r in rows:
        assert r.values["place_id"] == "place-1"
        if r.table == "place_ratings_external":
            assert r.values["source_id"] == "src-gmaps"
            assert (r.values["rating"], r.values["rating_count"], r.values["as_of"]) == (4.4, 1210, "2026-12-09")
    ps = next(r for r in rows if r.table == "place_sources").values
    assert ps["source"] == "google_maps_web" and ps["source_id"] == "ChIJTestPlaceAAA1"
    assert ps["attribution"] == "Google Maps" and ps["release"] == "gmaps-shape-1"
    assert ps["fetched_at"] == "2026-12-09T01:30:00+00:00"
    facts = ps["raw_facts"]
    assert facts["url"].startswith("https://www.google.com/maps/place/")
    assert facts["licence_class"] == "public_page" and facts["credit"] == "Google Maps"
    assert facts["phone"] == "+254712345678"
    ext = next(r for r in rows if r.table == "place_external_ids").values
    assert ext == {"place_id": "place-1", "system": "google_maps_web", "external_id": "ChIJTestPlaceAAA1"}


def test_no_place_field_values_row_is_ever_loaded():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rec.status = "open"
    rows = load_rows(rec, "place-1", "src-gmaps")
    assert not any(r.table == "place_field_values" for r in rows)


def test_every_fact_read_is_kept_in_raw_facts_with_provenance():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rec.status = "open"
    ps = next(r for r in load_rows(rec, "place-1", "src-gmaps") if r.table == "place_sources").values
    facts = ps["raw_facts"]
    for key in ("name", "address", "category", "hours", "price_band", "phone", "website", "status"):
        assert facts[key] is not None, key
    assert facts["status"] == "open"
    assert ps["source"] == "google_maps_web" and ps["attribution"] == "Google Maps"
    assert facts["url"] and facts["licence_class"] == "public_page" and facts["extract_version"] == "gmaps-shape-1"


def test_business_phone_in_raw_facts_does_not_refuse_the_record():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rows = load_rows(rec, "place-1", "src-gmaps")
    assert scan_rows(rows) == []


def test_planted_email_in_raw_facts_is_still_caught():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rows = load_rows(rec, "place-1", "src-gmaps")
    ps = next(r for r in rows if r.table == "place_sources")
    ps.values["raw_facts"]["address"] = "write to jane.test@example.com"
    assert scan_rows(rows)
    ps.values["raw_facts"]["address"] = "12 Test Road"
    ps.values["raw_facts"]["hours_note"] = "call 0722 000 111"
    assert scan_rows(rows)


def test_planted_reviews_names_photos_and_emails_are_never_kept():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rows = load_rows(rec, "place-1", "src-gmaps")
    blob = json.dumps([r.values for r in rows], default=str) + json.dumps(rec.facts(), default=str)
    for planted in PLANTED:
        assert planted not in blob, planted
    for key in ("reviews", "reviewer_names", "photos", "posts", "questions_and_answers", "owner_email", "author"):
        assert f'"{key}"' not in blob
    assert scan_rows(rows) == []


def test_email_in_address_drops_the_address_and_google_link_is_not_a_website():
    rec = shape(_page("ChIJTestPlaceBBB2"), WHEN)
    assert rec.address is None and "address" in rec.dropped
    assert rec.website is None
    assert rec.price_band == 2


def test_closed_status_is_never_written_as_a_field_value():
    rec = shape(_page("ChIJTestPlaceBBB2"), WHEN)
    assert rec.status == "closed_temporarily"
    rows = load_rows(rec, "place-2", "src-gmaps")
    assert not any(r.values.get("field") == "status" for r in rows)
    facts = next(r for r in rows if r.table == "place_sources").values["raw_facts"]
    assert facts["status"] == "closed_temporarily"


def test_phone_in_the_name_refuses_the_record():
    with pytest.raises(Refused, match="phone number or email"):
        shape(_page("ChIJTestPlaceCCC3"), WHEN)


@pytest.mark.parametrize("raw", [
    {},
    {"place_id": "x", "name": "Test", "lat": 1, "lng": 1},
    {"place_id": "ChIJTestPlaceZZZ9", "lat": 1, "lng": 1},
    {"place_id": "ChIJTestPlaceZZZ9", "name": "Test", "lat": 0, "lng": 0},
    {"place_id": "ChIJTestPlaceZZZ9", "name": "Test", "lat": 95, "lng": 1},
])
def test_records_without_id_name_or_location_are_refused(raw):
    with pytest.raises(Refused):
        shape(raw, WHEN)


def test_a_full_page_link_is_kept_and_does_not_read_as_a_phone_number():
    url = ("https://www.google.com/maps/place/Test+Rooftop+Lounge/@-1.252444,36.803108,17z/data=!4m6!3m5!1s0x182f"
           "177300000000:0x13ef000000000000!8m2!3d-1.2524300!4d36.8030140!16s%2Fg%2F11000000000")
    rec = shape({**_page("ChIJTestPlaceAAA1"), "url": url + "?hl=en&entry=ttu"}, WHEN)
    assert rec.provenance.url == url
    assert scan_rows(load_rows(rec, "place-1", "src-gmaps")) == []


def test_scan_catches_personal_data_if_it_reached_a_row():
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rows = load_rows(rec, "place-1", "src-gmaps")
    ps = next(r for r in rows if r.table == "place_sources")
    ps.values["raw_facts"]["name"] = "write to jane.test@example.com"
    assert scan_rows(rows)


def test_pgstore_write_runs_no_field_value_insert_and_no_recompute():
    import psycopg

    from tonightly_gmaps.load import PgStore

    sql: list[str] = []

    class Cur:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def execute(self, q, params=None):
            sql.append(q)

    class Conn:
        def transaction(self):
            return Cur()

        def cursor(self):
            return Cur()

    store = PgStore.__new__(PgStore)
    store._psycopg = psycopg
    store.conn = Conn()
    rec = shape(_page("ChIJTestPlaceAAA1"), WHEN)
    rec.status = "open"
    store.write("00000000-0000-4000-8000-000000000001", load_rows(rec, "00000000-0000-4000-8000-000000000001", "src-gmaps"))
    text = "\n".join(sql).lower()
    assert "place_field_values" not in text
    assert "recompute_place_fields" not in text
    assert "place_sources" in text and "place_ratings_external" in text
