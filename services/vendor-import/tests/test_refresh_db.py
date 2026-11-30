"""Monthly refresh, held jumps, and a person's queue decisions, against tonightly_b27."""

import json
from pathlib import Path

from tonightly_vendor import importer, refresh, review

from .conftest import decide, open_place

FIX = Path(__file__).parent / "fixtures" / "apify-small.json"
ROOFTOP = "ChIJsample0000000001"


def one(db, sql, *args):
    return db.execute(sql, args).fetchone()


def refresh_file(tmp_path, rows):
    f = tmp_path / "refresh.json"
    f.write_text(json.dumps(rows))
    return f


def rec(pid, score, count, **kw):
    return {
        "title": "Sample Rooftop Social",
        "placeId": pid,
        "location": {"lat": -1.26502, "lng": 36.80451},
        "countryCode": "KE",
        "totalScore": score,
        "reviewsCount": count,
        "scrapedAt": "2026-12-28T10:00:00Z",
        **kw,
    }


def test_refresh_updates_small_changes_and_holds_big_ones(db, db_url, tmp_path):
    importer.run(db_url, FIX, "apify-google-maps")
    rep = refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 4.3, 1250), rec("ChIJnever-seen", 4.0, 10)]))
    assert rep.state == "done" and rep.counts["ratings_written"] == 1 and rep.counts["unknown_places"] == 1
    assert one(db, "select rating::float, rating_count, as_of::text from place_ratings_external") == (
        4.3,
        1250,
        "2026-12-28",
    )
    assert one(db, "select count(*) from places")[0] == 1  # a refresh never adds a place

    rep = refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 3.2, 2400)]))
    assert rep.counts["ratings_held"] == 1
    # The old value is still the one served.
    assert one(db, "select rating::float, rating_count from place_ratings_external") == (4.3, 1250)
    held = review.list_holds(db_url)
    assert len(held) == 1 and set(held[0]["reasons"]) == {"rating_jump", "count_jump"}
    review.settle_hold(db_url, held[0]["id"], accept=True)
    assert one(db, "select rating::float, rating_count from place_ratings_external") == (3.2, 2400)
    assert review.list_holds(db_url) == []


def test_a_rejected_hold_keeps_the_old_value(db, db_url, tmp_path):
    importer.run(db_url, FIX, "apify-google-maps")
    refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 4.4, 700)]))
    hid = review.list_holds(db_url)[0]["id"]
    review.settle_hold(db_url, hid, accept=False)
    assert one(db, "select rating_count from place_ratings_external")[0] == 1210
    assert one(db, "select state from vendor_rating_holds")[0] == "rejected"


def test_refresh_flags_a_closure_and_stops_when_paused(db, db_url, tmp_path):
    importer.run(db_url, FIX, "apify-google-maps")
    rep = refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 4.4, 1211, permanentlyClosed=True)]))
    assert rep.counts["closure_flags"] == 1
    db.execute("update sources set paused = true where key = 'vendor.apify'")
    rep = refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 4.4, 1212)]))
    assert rep.state == "stopped"


def test_a_newer_refresh_supersedes_an_open_hold(db, db_url, tmp_path):
    importer.run(db_url, FIX, "apify-google-maps")
    refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 3.2, 1210)]))  # December: held
    hid = review.list_holds(db_url)[0]["id"]
    later = rec(ROOFTOP, 4.4, 1230)
    later["scrapedAt"] = "2027-01-28T10:00:00Z"
    rep = refresh.run(db_url, refresh_file(tmp_path, [later]))  # January: a normal value
    assert rep.counts["ratings_written"] == 1 and rep.counts["holds_superseded"] == 1
    assert review.list_holds(db_url) == []
    import pytest

    with pytest.raises(SystemExit):
        review.settle_hold(db_url, hid, accept=True)
    assert one(db, "select rating::float, as_of::text from place_ratings_external") == (4.4, "2027-01-28")


def test_refresh_and_reviews_honour_an_opt_out(db, db_url, tmp_path):
    importer.run(db_url, FIX, "apify-google-maps")
    db.execute("insert into source_optouts (pattern, scope) values ('rooftop-social.example', 'domain')")
    rep = refresh.run(db_url, refresh_file(tmp_path, [rec(ROOFTOP, 4.4, 1250)]))
    assert rep.counts["skipped_opted_out"] == 1 and rep.counts["opted_out_cleared"] == 1
    assert one(db, "select count(*) from place_ratings_external")[0] == 0
    # The vendor knew it alone: nothing left, so the listing is hidden.
    assert one(db, "select listing_status from places")[0] == "hidden"


def test_a_published_vendor_match_gets_its_id_credit_and_rating(db, db_url):
    open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")
    out = decide(db, "publish")  # B21 publishes the vendor's place
    new_id = out["record"]["id"]
    rep = review.apply_decisions(db_url)
    assert rep.counts["attached"] == 1
    assert one(db, "select source_ids from places where id = %s", new_id)[0] == {"vendor.apify": ROOFTOP}
    assert one(db, "select count(*) from place_ratings_external where place_id = %s", new_id)[0] == 1
    assert one(db, "select count(*) from place_sources where place_id = %s and source = 'vendor.apify'", new_id)[0] == 1
    # One place only, and the next file matches it by its ID (no duplicate, no new queue item).
    assert one(db, "select count(*) from places where name = 'Sample Rooftop Social'")[0] == 1
    again = importer.run(db_url, FIX, "apify-google-maps")
    assert again.counts["matched_by_vendor_id"] == 1 and again.counts.get("queued_for_a_person", 0) == 0
    assert review.apply_decisions(db_url).counts["candidates_closed"] == 0


def test_a_merged_vendor_match_attaches_to_the_chosen_place(db, db_url):
    near = open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")
    decide(db, "merge", merge_into=near)
    rep = review.apply_decisions(db_url)
    assert rep.counts["attached"] == 1
    assert one(db, "select source_ids ? 'vendor.apify' from places where id = %s", near)[0]
    assert one(db, "select count(*) from places")[0] == 1


def test_a_rejected_vendor_match_is_only_closed(db, db_url):
    open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")
    decide(db, "reject", reason="not the same venue")
    rep = review.apply_decisions(db_url)
    assert rep.counts["decided_reject"] == 1 and rep.counts.get("attached", 0) == 0
    assert one(db, "select count(*) from places where source_ids ? 'vendor.apify'")[0] == 0
