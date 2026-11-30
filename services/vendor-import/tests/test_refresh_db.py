"""Monthly refresh, held jumps, and a person's queue decisions, against tonightly_b27."""

import json
from pathlib import Path

from tonightly_vendor import importer, refresh, review

from .conftest import open_place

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


def test_apply_decisions_publishes_merges_and_rejects(db, db_url, tmp_path):
    near = open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")
    cid = one(db, "select id from candidates")[0]
    # The person says: it is that place.
    db.execute(
        "update verification_queue set state = 'decided', decision = 'merge', decided_at = now() where candidate_id = %s",
        (cid,),
    )
    rep = review.apply_decisions(db_url)
    assert rep.counts["merged"] == 1 and rep.counts["candidates_closed"] == 1
    assert one(db, "select source_ids ? 'vendor.apify' from places where id = %s", near)[0]
    assert one(db, "select decision from candidates where id = %s", cid)[0] == "merged"
    assert one(db, "select count(*) from place_ratings_external where place_id = %s", near)[0] == 1
    # Nothing left to do: running again changes nothing.
    assert review.apply_decisions(db_url).counts["candidates_closed"] == 0


def test_apply_decisions_publish_as_new(db, db_url):
    open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")
    db.execute("update verification_queue set state = 'decided', decision = 'publish', decided_at = now()")
    rep = review.apply_decisions(db_url)
    assert rep.counts["published"] == 1
    assert one(db, "select count(*) from places where source_ids ? 'vendor.apify'")[0] == 1
