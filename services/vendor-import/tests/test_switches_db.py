"""Kill switch, review-text switch, the dated plan, purge with proof, and the drill."""

import json
from datetime import date
from pathlib import Path

import pytest

from tonightly_vendor import drill, importer, purge, refresh, switches

from .conftest import open_place, text_on

FIX = Path(__file__).parent / "fixtures" / "apify-small.json"
LAT, LNG = -1.26502, 36.80451


def one(db, sql, *args):
    return db.execute(sql, args).fetchone()


def two_places(tmp_path):
    """One place open data also knows (shared), one only the vendor knows."""
    rows = json.loads(FIX.read_text())[:1]
    rows.append(
        {
            "title": "Sample Vendor Only Grill",
            "placeId": "ChIJsample0000000009",
            "categoryName": "Restaurant",
            "location": {"lat": -1.2900, "lng": 36.8200},
            "countryCode": "KE",
            "totalScore": 4.0,
            "reviewsCount": 40,
            "reviews": [
                {
                    "name": "Made-up Reviewer Iota",
                    "text": "Big portions and quick service at lunch.",
                    "stars": 4,
                    "publishedAtDate": "2026-11-02T10:00:00Z",
                }
            ],
        }
    )
    f = tmp_path / "two.json"
    f.write_text(json.dumps(rows))
    return f


def test_off_stops_reads_at_once_and_on_needs_the_founder(db, db_url, tmp_path):
    pid = open_place(db, "Sample Rooftop Social", LAT, LNG)
    importer.run(db_url, two_places(tmp_path), "apify-google-maps")
    assert one(db, "select website from places where id = %s", pid)[0] == "https://rooftop-social.example"
    vendor_only = one(db, 'select id from places where source_ids = \'{"vendor.apify": "ChIJsample0000000009"}\'')[0]
    rep = switches.off(db_url, "vendor.apify")
    assert rep["paused"] and rep["values_still_winning"] == 0 and not rep["vendor_source_on"]
    # The place only the vendor knew is hidden at once, not left live with the vendor's name.
    assert rep["vendor_only_places_hidden"] == 1 and rep["vendor_only_places_still_live"] == 0
    assert one(db, "select listing_status from places where id = %s", vendor_only)[0] == "hidden"
    # The vendor's website was the only one: it is no longer shown. The open-data name stays.
    assert one(db, "select website, name from places where id = %s", pid) == (None, "Sample Rooftop Social")
    assert one(db, "select private.place_vendor_ratings(%s)", pid)[0] == []
    assert importer.run(db_url, two_places(tmp_path), "apify-google-maps").state == "stopped"
    with pytest.raises(SystemExit):
        switches.on(db_url, "vendor.apify", "")
    assert switches.on(db_url, "vendor.apify", "30 Nov 2026: test, founder said on")["vendor_source_on"]
    assert one(db, "select website from places where id = %s", pid)[0] == "https://rooftop-social.example"
    assert one(db, "select listing_status from places where id = %s", vendor_only)[0] == "live"


def test_the_admin_console_switch_pauses_and_brings_back_only_what_it_paused(db, db_url, tmp_path):
    importer.run(db_url, two_places(tmp_path), "apify-google-maps")
    db.execute("update sources set paused = true where key = 'partner'")  # paused for its own reasons
    db.execute("update app_config set value = 'false' where scope = 'global' and key = 'vendor_sources'")
    assert one(db, "select paused from sources where key = 'vendor.apify'")[0] is True
    assert one(db, "select private.vendor_source_on()")[0] is False
    assert one(db, "select count(*) from places where listing_status = 'live'")[0] == 0
    db.execute("update app_config set value = 'true' where scope = 'global' and key = 'vendor_sources'")
    assert one(db, "select paused from sources where key = 'vendor.apify'")[0] is False
    assert one(db, "select paused from sources where key = 'partner'")[0] is True
    assert one(db, "select count(*) from places where listing_status = 'live'")[0] == 2


def test_never_the_vendor_and_a_google_places_key_together(db, db_url, monkeypatch):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", "made-up-test-key")
    # Vendor on (the tests' clean state) and a key: every command that brings vendor data in refuses.
    with pytest.raises(SystemExit, match="Google Places key"):
        importer.run(db_url, FIX, "apify-google-maps")
    with pytest.raises(SystemExit, match="Pick one"):
        switches.text_switch(db_url, "KE", True)
    assert one(db, "select count(*) from places")[0] == 0
    # Switching off still works with the key present, and then nothing conflicts.
    switches.off(db_url, "vendor.apify")
    assert switches.status(db_url, "vendor.apify")["google_key_configured"] == ["GOOGLE_PLACES_API_KEY"]
    assert importer.run(db_url, FIX, "apify-google-maps").state == "stopped"
    assert (
        one(db, "select state from vendor_import_runs where mode = 'import' order by started_at limit 1")[0] == "failed"
    )
    # Switching on with a key configured is refused before anything changes.
    with pytest.raises(SystemExit, match="Google Places key"):
        switches.on(db_url, "vendor.apify", "30 Nov 2026: test, founder said on")
    assert one(db, "select private.vendor_source_on()")[0] is False
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY")
    assert switches.on(db_url, "vendor.apify", "30 Nov 2026: test, no key now")["vendor_source_on"]


def test_text_switch_off_hides_and_deletes_every_excerpt(db, db_url):
    text_on(db)
    importer.run(db_url, FIX, "apify-google-maps")
    assert one(db, "select count(*) from place_review_excerpts")[0] == 5
    rep = switches.text_switch(db_url, "KE", False)
    assert rep["served_right_after"] == 0  # hidden at read time, before any delete
    assert rep["deleted"] == 5 and rep["stored_after_delete"] == 0 and rep["served_after_delete"] == 0
    assert one(db, "select count(*) from place_review_excerpts")[0] == 0


def test_the_dated_plan_applies_each_step_once(db, db_url):
    assert switches.apply_plan(db_url, date(2027, 2, 28))["applied"] == []
    got = switches.apply_plan(db_url, date(2027, 3, 1))["applied"]
    assert [a["review_text"] for a in got] == ["on"]
    assert one(db, "select value from app_config where scope = 'country:KE' and key = 'vendor_review_text'")[0] is True
    assert switches.apply_plan(db_url, date(2027, 3, 2))["applied"] == []
    # The founder switches it off by hand mid-beta: the plan does not switch it back on.
    switches.text_switch(db_url, "KE", False)
    assert switches.apply_plan(db_url, date(2027, 3, 10))["applied"] == []
    got = switches.apply_plan(db_url, date(2027, 4, 2))["applied"]
    assert [a["review_text"] for a in got] == ["off"]


def test_one_markets_refusal_does_not_stop_the_plan_for_others(db, db_url, monkeypatch):
    db.execute(
        """update app_config set value = '{"KE": [{"from": "2027-03-01", "on": true}], "UG": [{"from": "2027-03-01", "on": false}]}'
           where key = 'vendor_review_text.plan'"""
    )
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", "made-up-test-key")
    out = switches.apply_plan(db_url, date(2027, 3, 1))
    assert [r["market"] for r in out["refused"]] == ["KE"]
    assert [a["market"] for a in out["applied"]] == ["UG"]
    db.execute(
        """update app_config set value = '{"KE": [{"from": "2027-03-01", "on": true}, {"from": "2027-04-02", "on": false}]}'
           where key = 'vendor_review_text.plan'"""
    )


def test_purge_removes_every_vendor_row_and_no_page_breaks(db, db_url, tmp_path):
    text_on(db)
    shared = open_place(db, "Sample Rooftop Social", LAT, LNG)
    near = open_place(db, "Sample Rooftop Terrace Lounge", LAT + 0.0001, LNG + 0.0006)
    importer.run(db_url, two_places(tmp_path), "apify-google-maps")
    refresh_file = tmp_path / "r.json"
    refresh_file.write_text(
        json.dumps(
            [
                {
                    "title": "x",
                    "placeId": "ChIJsample0000000001",
                    "location": {"lat": LAT, "lng": LNG},
                    "totalScore": 2.0,
                    "reviewsCount": 5000,
                }
            ]
        )
    )
    refresh.run(db_url, refresh_file)  # leaves a hold
    assert one(db, "select count(*) from vendor_rating_holds")[0] == 1
    vendor_only = one(
        db, "select id::text from places where source_ids = jsonb_build_object('vendor.apify', 'ChIJsample0000000009')"
    )[0]
    with pytest.raises(SystemExit):
        purge.purge(db_url, "vendor.apify", confirm="yes")
    out = purge.purge(db_url, "vendor.apify", confirm="vendor.apify")
    v = out["verify"]
    assert v["passed"], v["problems"]
    # The vendor-only row is kept (links do not break) but holds none of the vendor's content.
    name, addr, geo = one(
        db,
        "select name, address, extensions.st_astext(location::extensions.geometry) from places where id = %s",
        vendor_only,
    )
    assert name == "Listing removed" and addr is None and "36.8200" not in geo
    # Switching vendor data on again does not revive a purged source.
    db.execute("update app_config set value = 'true' where scope = 'global' and key = 'vendor_sources'")
    assert one(db, "select paused from sources where key = 'vendor.apify'")[0] is True
    assert v["shared_places_kept"] >= 1 and v["vendor_only_places_hidden"] == 1
    assert one(db, "select listing_status, website from places where id = %s", shared) == ("live", None)
    assert one(db, "select listing_status from places where id = %s", near)[0] == "live"
    assert one(db, "select listing_status from places where id = %s", vendor_only)[0] == "hidden"
    assert one(db, "select count(*) from vendor_rating_holds")[0] == 0
    assert one(db, "select count(*) from verification_queue where state <> 'decided'")[0] == 0
    st = switches.status(db_url, "vendor.apify")
    assert st["paused"] and all(n == 0 for t, n in st["rows"].items() if t not in purge.RECORD_TABLES)
    assert one(db, "select state, purge_run_id is not null from vendor_import_runs where mode = 'purge'") == (
        "done",
        True,
    )


def test_a_purged_source_never_writes_back_on_a_plain_on(db, db_url, tmp_path):
    importer.run(db_url, two_places(tmp_path), "apify-google-maps")
    takedown = one(
        db, "insert into takedown_requests (channel, scope) values ('legal', 'source') returning id::text"
    )[0]
    assert purge.purge(db_url, "vendor.apify", confirm="vendor.apify", takedown=takedown)["verify"]["passed"]
    # The everyday "on" (default source) refuses and changes nothing: the purged data stays out.
    with pytest.raises(SystemExit, match="purged"):
        switches.on(db_url, "vendor.apify", "1 Feb 2027: switching vendor data back on")
    assert one(db, "select paused from sources where key = 'vendor.apify'")[0] is True
    assert importer.run(db_url, two_places(tmp_path), "apify-google-maps").state == "stopped"
    assert one(db, "select count(*) from place_field_values v join sources s on s.id = v.source_id "
                   "where s.key = 'vendor.apify'")[0] == 0
    # Only the founder's explicit reopen brings the source back; after that a plain "on" works again.
    assert switches.on(db_url, "vendor.apify", "1 Feb 2027: founder reopens", reopen_purged=True)["vendor_source_on"]
    switches.off(db_url, "vendor.apify")
    assert switches.on(db_url, "vendor.apify", "2 Feb 2027: back on after a pause")["vendor_source_on"]


def test_one_taken_down_excerpt_is_gone_and_never_comes_back(db, db_url):
    text_on(db)
    importer.run(db_url, FIX, "apify-google-maps")
    pid = one(db, "select place_id::text from place_review_excerpts limit 1")[0]
    listed = purge.list_excerpts(db_url, pid)
    assert len(listed) == 5
    victim = listed[0]
    out = purge.takedown_excerpt(db_url, victim["id"])
    assert out["removed"] == 1 and out["stored_after"] == 0
    assert one(db, "select count(*) from place_review_excerpts where body = %s", victim["text"])[0] == 0
    # The same file again (or any later one) cannot bring that review back; the others return.
    importer.run(db_url, FIX, "apify-google-maps")
    assert one(db, "select count(*) from place_review_excerpts where body = %s", victim["text"])[0] == 0
    assert one(db, "select count(*) from place_review_excerpts where place_id = %s", pid)[0] == 4
    served = one(db, "select private.place_vendor_ratings(%s)", pid)[0][0]["excerpts"]
    assert victim["text"] not in [e["text"] for e in served]
    # The block keeps no text, and outlives a purge.
    assert one(db, "select count(*) from vendor_excerpt_blocks where place_id = %s", pid)[0] == 1
    assert "body" not in one(db, "select to_jsonb(b) from vendor_excerpt_blocks b")[0]
    assert one(db, "select state from vendor_import_runs where mode = 'takedown'")[0] == "done"


def test_the_drill_needs_a_copy_and_passes(db, db_url, tmp_path):
    open_place(db, "Sample Rooftop Social", LAT, LNG)
    with pytest.raises(SystemExit):
        drill.run(db_url, two_places(tmp_path))
    with pytest.raises(SystemExit):
        drill.run(db_url.rsplit("/", 1)[0] + "/postgres", two_places(tmp_path), on_a_copy=True)
    out = drill.run(db_url, two_places(tmp_path), on_a_copy=True)
    assert out["passed"], json.dumps(out, default=str)[:2000]
    assert out["served_before_switch"]["excerpts"] > 0
    assert out["text_switch_off"]["excerpts_served_by_api_after"] == 0
