"""The import against a real database (tonightly_b27)."""

import json
from pathlib import Path

import pytest

from tonightly_vendor import importer

from .conftest import decide, open_place, text_on

FIX = Path(__file__).parent / "fixtures" / "apify-small.json"
ROOFTOP = "ChIJsample0000000001"
LAT, LNG = -1.26502, 36.80451


def run(db_url, file=FIX, **kw):
    return importer.run(db_url, file, kw.pop("fmt", "apify-google-maps"), **kw)


def one(db, sql, *args):
    return db.execute(sql, args).fetchone()


def test_new_vendor_places_carry_vendor_provenance(db, db_url):
    rep = run(db_url)
    assert rep.state == "done", rep.message
    c = rep.counts
    assert c["new_places"] == 1 and c["skipped_closed_not_added"] == 1 and c["skipped_broken"] == 3
    pid, status, ls, srcids = one(db, "select id::text, status, listing_status, source_ids from places")
    assert (status, ls) == ("open", "live") and srcids == {"vendor.apify": ROOFTOP}
    lic = db.execute(
        "select distinct v.licence_class, s.key from place_field_values v join sources s on s.id = v.source_id"
    ).fetchall()
    assert lic == [("vendor", "vendor.apify")]
    # Every vendor value carries when the vendor collected it, not when we loaded it.
    assert one(db, "select array_agg(distinct fetched_at::text) from place_field_values")[0] == ["2026-11-28 10:00:00+00"]
    assert one(db, "select system, external_id from place_external_ids") == ("vendor.apify", ROOFTOP)
    facts = one(db, "select raw_facts from place_sources where source = 'vendor.apify'")[0]
    assert facts["name"] == "Sample Rooftop Social" and "reviews" not in json.dumps(facts)
    assert one(db, "select rating::float, rating_count from place_ratings_external") == (4.4, 1210)
    # Kenya's review-text switch is off until the closed beta: no excerpt is stored at all.
    assert one(db, "select count(*) from place_review_excerpts")[0] == 0
    assert c["excerpts_withheld_text_off"] > 0
    # Hours are in the shape ranking reads.
    assert one(db, "select ranking.week_ranges(hours) is not null from places")[0]


def test_text_switch_on_stores_at_most_five_short_excerpts_and_no_reviewer(db, db_url):
    text_on(db)
    rep = run(db_url)
    assert rep.counts["excerpts_written"] == 5
    rows = db.execute("select body, market from place_review_excerpts").fetchall()
    assert all(len(b) <= 300 and m == "KE" for b, m in rows)
    dump = json.dumps([r[0] for r in rows])
    for tbl in (
        "places",
        "place_sources",
        "place_field_values",
        "candidates",
        "place_review_excerpts",
        "place_ratings_external",
        "place_external_ids",
        "vendor_import_runs",
    ):
        dump += json.dumps(db.execute(f"select to_jsonb(t) from public.{tbl} t").fetchall(), default=str)
    for banned in ("Made-up Reviewer", "999000001", "example.invalid", "Thanks Alpha", "0712 345 678", "kamau@"):
        assert banned not in dump, banned


def test_a_matched_place_keeps_its_open_data_values_and_gains_the_gaps(db, db_url):
    pid = open_place(db, "Sample Rooftop Social", LAT, LNG + 0.0002, phone="+254700000999")
    rep = run(db_url)
    assert rep.counts["matched_auto"] == 1 and rep.counts["new_places"] == 0
    assert one(db, "select count(*) from places")[0] == 1
    name, phone, website, srcids = one(db, "select name, phone, website, source_ids from places where id = %s", pid)
    assert phone == "+254700000999"  # open data beats the vendor
    assert website == "https://rooftop-social.example"  # the vendor fills a gap
    assert srcids == {"overture": "ov-sample-rooftop-social", "vendor.apify": ROOFTOP}
    winners = dict(
        db.execute(
            "select v.field, v.licence_class from place_field_values v where v.place_id = %s and v.is_current", (pid,)
        ).fetchall()
    )
    assert winners["phone"] == "open" and winners["website"] == "vendor" and winners["name"] == "open"


def test_reimport_writes_nothing_new(db, db_url):
    run(db_url)
    before = one(db, "select count(*) from place_field_values")[0]
    rep = run(db_url)
    assert rep.counts["matched_by_vendor_id"] == 1 and rep.counts["new_places"] == 0
    assert rep.counts["field_values_written"] == 0
    assert one(db, "select count(*) from place_field_values")[0] == before
    assert one(db, "select count(*) from places")[0] == 1


def test_a_maybe_match_waits_for_a_person_without_review_text(db, db_url):
    text_on(db)
    open_place(db, "Sample Rooftop Terrace Lounge", LAT, LNG + 0.0006)
    rep = run(db_url)
    assert rep.counts["queued_for_a_person"] == 1 and rep.counts["new_places"] == 0
    fields, decision, match_id = one(db, "select fields, decision, match_id from candidates")
    assert decision == "queued" and match_id and fields["signal"] == "match" and "excerpts" not in fields
    assert one(db, "select reason_codes from verification_queue")[0] == ["mid_confidence"]
    # Running again does not queue it twice.
    assert run(db_url).counts["queued_already_waiting"] == 1
    assert one(db, "select count(*) from verification_queue")[0] == 1
    assert one(db, "select kind from candidates")[0] == "place"


def test_a_vendor_closure_is_a_signal_for_a_person_not_a_change(db, db_url, tmp_path):
    pid = open_place(db, "Sample Garden Cafe", -1.29, 36.78, category="food")
    rep = run(db_url)
    assert rep.counts["closure_flags"] == 1
    assert one(db, "select status from places where id = %s", pid)[0] == "open"
    assert one(db, "select reason_codes from verification_queue")[0] == ["closure"]
    assert one(db, "select kind, fields ->> 'type' from candidates") == ("venue_change", "closure_permanent")
    # The curator confirms it in the admin console: the place closes as our own check.
    decide(db, "publish")
    assert one(db, "select status from places where id = %s", pid)[0] == "closed_permanently"
    assert one(db, "select count(*) from places where name = 'Sample Garden Cafe'")[0] == 1


def test_a_vendor_closed_never_closes_a_vendor_only_place_by_itself(db, db_url, tmp_path):
    rows = json.loads(FIX.read_text())[:1]
    f = tmp_path / "a.json"
    f.write_text(json.dumps(rows))
    run(db_url, file=f)
    rows[0]["permanentlyClosed"] = True
    f.write_text(json.dumps(rows))
    rep = run(db_url, file=f)
    assert rep.counts["closure_flags"] == 1
    assert one(db, "select status, listing_status from places") == ("open", "live")


def test_an_opt_out_on_our_place_reaches_a_vendor_record_without_a_website(db, db_url, tmp_path):
    pid = open_place(db, "Sample Rooftop Social", LAT, LNG, website="https://rooftop-social.example")
    rows = json.loads(FIX.read_text())[:1]
    rows[0].pop("website")
    f = tmp_path / "a.json"
    f.write_text(json.dumps(rows))
    assert run(db_url, file=f).counts["matched_auto"] == 1
    assert one(db, "select count(*) from place_ratings_external")[0] == 1
    db.execute("insert into source_optouts (pattern, scope) values ('rooftop-social.example', 'domain')")
    rep = run(db_url, file=f)
    assert rep.counts["skipped_opted_out"] == 1 and rep.counts["opted_out_cleared"] == 1
    # Everything the vendor held about the place is gone; open data still lists it.
    assert one(db, "select count(*) from place_ratings_external")[0] == 0
    assert (
        one(
            db,
            "select count(*) from place_field_values v join sources s on s.id = v.source_id where s.key = 'vendor.apify'",
        )[0]
        == 0
    )
    assert one(db, "select listing_status, source_ids from places where id = %s", pid) == (
        "live",
        {"overture": "ov-sample-rooftop-social"},
    )


def test_a_listing_held_by_an_open_takedown_gets_nothing(db, db_url):
    pid = open_place(db, "Sample Rooftop Social", LAT, LNG)
    db.execute(
        """insert into takedown_requests (channel, scope, targets) values ('email', 'item', jsonb_build_array(
             jsonb_build_object('table', 'places', 'id', %s::text)))""",
        (pid,),
    )
    rep = run(db_url)
    assert rep.counts["skipped_taken_down"] == 1
    assert (
        one(
            db,
            "select count(*) from place_field_values v join sources s on s.id = v.source_id where s.key = 'vendor.apify'",
        )[0]
        == 0
    )


def test_a_new_vendor_key_starts_switched_off(db, db_url):
    rep = run(db_url, source_key="vendor.testagain")
    assert rep.state == "stopped" and "paused" in rep.message
    assert one(db, "select paused from sources where key = 'vendor.testagain'")[0] is True
    assert one(db, "select count(*) from places")[0] == 0


def test_a_city_with_vendor_data_off_gets_none(db, db_url):
    db.execute("insert into app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', 'false')")
    rep = run(db_url)
    assert rep.counts["skipped_vendor_off_here"] >= 1 and rep.counts["new_places"] == 0
    db.execute("delete from app_config where scope = 'city:nairobi' and key = 'vendor_sources'")


def test_taken_down_and_opted_out_listings_never_come_back(db, db_url):
    open_place(db, "Sample Rooftop Social", LAT, LNG, listing_status="removed")
    db.execute("insert into source_optouts (pattern, scope) values ('garden-cafe-never', 'domain')")
    rep = run(db_url)
    assert rep.counts["skipped_taken_down"] == 1
    assert one(db, "select count(*) from places where listing_status = 'live'")[0] == 0
    db.execute("delete from places")
    db.execute("insert into source_optouts (pattern, scope) values ('rooftop-social.example', 'domain')")
    assert run(db_url).counts["skipped_opted_out"] == 1
    assert one(db, "select count(*) from places")[0] == 0


def test_a_stopped_source_imports_nothing(db, db_url):
    db.execute("update sources set paused = true where key = 'vendor.apify'")
    rep = run(db_url)
    assert rep.state == "stopped" and "paused" in rep.message
    assert one(db, "select count(*) from places")[0] == 0
    db.execute("update sources set paused = false where key = 'vendor.apify'")
    db.execute("update app_config set value = 'false' where key = 'vendor_sources'")
    assert run(db_url).state == "stopped"
    assert one(db, "select state from vendor_import_runs order by started_at desc limit 1")[0] == "stopped"


def test_dry_run_keeps_nothing(db, db_url):
    rep = run(db_url, dry_run=True)
    assert rep.counts["new_places"] == 1
    assert one(db, "select count(*) from places")[0] == 0
    assert one(db, "select dry_run from vendor_import_runs order by started_at desc limit 1")[0] is True


def test_reviews_file_replaces_excerpts_for_known_places_only(db, db_url, tmp_path):
    text_on(db)
    run(db_url)
    f = tmp_path / "reviews.json"
    f.write_text(
        json.dumps(
            [
                {
                    "placeId": ROOFTOP,
                    "name": "Made-up Person",
                    "text": "A brand new review about the rooftop terrace.",
                    "stars": 4,
                    "publishedAtDate": "2026-11-29T10:00:00Z",
                },
                {"placeId": "ChIJunknown", "text": "Someone else's place entirely, not ours.", "stars": 2},
            ]
        )
    )
    rep = run(db_url, file=f, fmt="apify-google-maps-reviews")
    assert rep.counts["unknown_places"] == 1 and rep.counts["excerpts_written"] == 1
    assert one(db, "select body from place_review_excerpts")[0].startswith("A brand new review")


def test_a_due_off_step_hides_excerpts_even_before_the_job_runs(db, db_url):
    text_on(db)
    run(db_url)
    pid = one(db, "select id from places")[0]
    assert len(one(db, "select private.place_vendor_ratings(%s)", pid)[0][0]["excerpts"]) == 5
    # Public launch has come (an "off" step dated yesterday) and nobody has run --apply-plan yet.
    db.execute(
        """update app_config set value = jsonb_build_object('KE', jsonb_build_array(
             jsonb_build_object('from', (now() at time zone 'Africa/Nairobi')::date - 30, 'on', true),
             jsonb_build_object('from', (now() at time zone 'Africa/Nairobi')::date - 1, 'on', false)))
           where key = 'vendor_review_text.plan'"""
    )
    # The switch was last changed before the step (the touch trigger would stamp now()).
    db.execute("alter table public.app_config disable trigger app_config_touch")
    try:
        db.execute(
            "update app_config set updated_at = now() - interval '3 days' where scope = 'country:KE' and key = 'vendor_review_text'"
        )
    finally:
        db.execute("alter table public.app_config enable trigger app_config_touch")
    assert one(db, "select private.place_vendor_ratings(%s)", pid)[0][0]["excerpts"] == []
    # The founder switches it on again by hand after that date: respected.
    db.execute("update app_config set value = 'true' where scope = 'country:KE' and key = 'vendor_review_text'")
    assert len(one(db, "select private.place_vendor_ratings(%s)", pid)[0][0]["excerpts"]) == 5
    db.execute(
        """update app_config set value = '{"KE": [{"from": "2027-03-01", "on": true}, {"from": "2027-04-02", "on": false}]}'
           where key = 'vendor_review_text.plan'"""
    )


@pytest.mark.parametrize("text", [False, True])
def test_the_api_read_applies_every_switch(db, db_url, text):
    if text:
        text_on(db)
    run(db_url)
    pid = one(db, "select id from places")[0]
    got = one(db, "select private.place_vendor_ratings(%s)", pid)[0]
    assert len(got) == 1
    g = got[0]
    assert g["line"].startswith("Google rating 4.4 (1,210), via third-party data, checked ")
    assert g["moreUrl"].endswith(ROOFTOP)
    assert (len(g["excerpts"]) == 5) is text and (len(g["excerpts"]) == 0) is (not text)
    assert all(e["author"] == "A Google Maps reviewer" for e in g["excerpts"])
    db.execute("update sources set paused = true where key = 'vendor.apify'")
    assert one(db, "select private.place_vendor_ratings(%s)", pid)[0] == []
