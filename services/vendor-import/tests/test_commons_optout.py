"""A venue's Wikimedia Commons photo takedown must not act as a vendor-import opt-out (no database)."""
from tonightly_vendor.importer import _opted_out

PLACE_ID = "00000000-0000-4000-8000-000000000001"
PLACE = {"id": PLACE_ID, "name": "Sample Rooftop Lounge", "website": None, "instagram": None,
         "external_ids": []}
# The pattern services/ingest records: wikimedia_commons:<lower-case place id>, scope venue.
COMMONS_PATTERN = f"wikimedia_commons:{PLACE_ID}"


def test_the_commons_venue_takedown_does_not_opt_the_place_out_of_the_vendor_import():
    assert _opted_out(None, PLACE, [(COMMONS_PATTERN, "venue")]) is False


def test_a_plain_place_id_opt_out_still_counts_for_the_vendor_import():
    assert _opted_out(None, PLACE, [(PLACE_ID, "venue")]) is True
