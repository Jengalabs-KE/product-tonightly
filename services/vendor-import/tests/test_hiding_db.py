"""One rule for every door: a place is live only if a running source allowed in its market names it.
Regression tests for review round 2."""

import json
from pathlib import Path

from tonightly_vendor import importer, purge, switches

from .conftest import open_place, text_on

FIX = Path(__file__).parent / "fixtures" / "apify-small.json"
ROOFTOP = "ChIJsample0000000001"


def one(db, sql, *args):
    return db.execute(sql, args).fetchone()


def vendor_place(db, db_url):
    importer.run(db_url, FIX, "apify-google-maps")
    return one(db, "select id::text from places where source_ids ? 'vendor.apify'")[0]


def staff_value(db, pid, field, value):
    db.execute(
        """insert into place_field_values (place_id, field, value, source_id, licence_class)
           values (%s, %s, %s, (select id from sources where key = 'staff'), 'ours')""",
        (pid, field, json.dumps(value)),
    )
    db.execute("select private.recompute_place_fields(%s, '{}', false)", (pid,))


def as_anon(db, sql):
    with db.transaction():
        db.execute("set local role anon")
        n = db.execute(sql).fetchone()[0]
        db.execute("reset role")
    return n


def test_off_hides_a_vendor_place_that_has_a_staff_phone(db, db_url):
    pid = vendor_place(db, db_url)
    staff_value(db, pid, "phone", "+254700000111")
    switches.off(db_url, "vendor.apify")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    switches.on(db_url, "vendor.apify", "30 Nov 2026 test: founder said on")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"


def test_no_other_door_puts_it_live_while_vendor_data_is_off(db, db_url):
    pid = vendor_place(db, db_url)
    db.execute("update places set listing_status = 'hidden' where id = %s", (pid,))  # e.g. a takedown hid it
    switches.off(db_url, "vendor.apify")
    db.execute("update places set listing_status = 'live' where id = %s", (pid,))  # takedown rejected, listing switch
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    # It is noted, so switching vendor data on shows it.
    switches.on(db_url, "vendor.apify", "30 Nov 2026 test: founder said on")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"


def test_a_place_merged_away_meanwhile_stays_hidden(db, db_url):
    pid = vendor_place(db, db_url)
    other = open_place(db, "Sample Other Place", -1.30, 36.79)
    switches.off(db_url, "vendor.apify")
    db.execute("insert into merges (kind, kept_id, merged_id) values ('place', %s, %s)", (other, pid))
    switches.on(db_url, "vendor.apify", "30 Nov 2026 test: founder said on")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"


def test_purge_empties_every_row_left_without_a_name_and_it_cannot_come_back(db, db_url):
    pid = vendor_place(db, db_url)
    staff_value(db, pid, "phone", "+254700000111")
    out = purge.purge(db_url, "vendor.apify", confirm="vendor.apify")
    assert out["verify"]["passed"], out["verify"]["problems"]
    name, ls, geo = one(
        db,
        "select name, listing_status, extensions.st_astext(location::extensions.geometry) from places where id = %s",
        pid,
    )
    assert (name, ls) == ("Listing removed", "hidden") and "36.80451" not in geo
    db.execute("update places set listing_status = 'live' where id = %s", (pid,))
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"


def test_purge_empties_a_removed_vendor_row_too(db, db_url):
    pid = vendor_place(db, db_url)
    db.execute("select set_config('tonightly.admin_listing', 'on', false)")
    db.execute("update places set listing_status = 'removed' where id = %s", (pid,))
    db.execute("select set_config('tonightly.admin_listing', '', false)")
    out = purge.purge(db_url, "vendor.apify", confirm="vendor.apify")
    assert out["verify"]["passed"], out["verify"]["problems"]
    assert one(db, "select name, listing_status from places where id = %s", pid) == ("Listing removed", "removed")


def test_a_city_switch_off_stops_serving_there(db, db_url):
    text_on(db)
    pid = vendor_place(db, db_url)
    assert as_anon(db, "select count(*) from place_review_excerpts") == 5
    db.execute(
        "insert into app_config (scope, key, value, is_public) values ('city:nairobi', 'vendor_sources', 'false', true)"
    )
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    db.execute("update places set listing_status = 'live' where id = %s", (pid,))
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    assert one(db, "select private.place_vendor_ratings(%s)", pid)[0] == []
    db.execute("delete from app_config where scope = 'city:nairobi' and key = 'vendor_sources'")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"


def test_a_city_switch_off_hides_ratings_and_excerpts_of_shared_places_from_readers(db, db_url):
    text_on(db)
    pid = open_place(db, "Sample Rooftop Social", -1.26502, 36.80451)
    importer.run(db_url, FIX, "apify-google-maps")
    assert as_anon(db, "select count(*) from place_ratings_external") >= 1
    db.execute(
        "insert into app_config (scope, key, value, is_public) values ('country:KE', 'vendor_sources', 'false', true) "
        "on conflict (scope, key) do update set value = excluded.value"
    )
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"  # open data names it
    assert as_anon(db, "select count(*) from place_ratings_external") == 0
    assert as_anon(db, "select count(*) from place_review_excerpts") == 0
    db.execute("delete from app_config where scope = 'country:KE' and key = 'vendor_sources'")


def test_the_launch_off_step_reaches_readers_the_importer_and_the_deletion_job(db, db_url):
    text_on(db)
    vendor_place(db, db_url)
    db.execute(
        """update app_config set value = jsonb_build_object('KE', jsonb_build_array(
             jsonb_build_object('from', (now() at time zone 'Africa/Nairobi')::date - 1, 'on', false)))
           where key = 'vendor_review_text.plan'"""
    )
    db.execute("alter table public.app_config disable trigger app_config_touch")
    try:
        db.execute(
            "update app_config set updated_at = now() - interval '3 days' where scope = 'country:KE' and key = 'vendor_review_text'"
        )
    finally:
        db.execute("alter table public.app_config enable trigger app_config_touch")
    assert as_anon(db, "select count(*) from place_review_excerpts") == 0
    assert one(db, "select private.delete_switched_off_excerpts()")[0] == 5
    rep = importer.run(db_url, FIX, "apify-google-maps")
    assert rep.counts.get("excerpts_written", 0) == 0 and rep.counts["excerpts_withheld_text_off"] > 0


def test_a_venue_opt_out_by_name(db, db_url):
    db.execute("insert into source_optouts (pattern, scope) values ('Sample Rooftop Social', 'venue')")
    rep = importer.run(db_url, FIX, "apify-google-maps")
    assert rep.counts["skipped_opted_out"] == 1 and rep.counts["new_places"] == 0


# Round 3 ------------------------------------------------------------------------------------------


def test_a_vendor_place_published_where_vendor_data_is_off_is_not_left_live(db, db_url):
    from .conftest import decide

    open_place(db, "Sample Rooftop Terrace Lounge", -1.26502, 36.80451 + 0.0006)
    importer.run(db_url, FIX, "apify-google-maps")  # a maybe-match waits in the queue
    db.execute("insert into app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', 'false')")
    out = decide(db, "publish")  # B21 inserts the place live, then its vendor values
    pid = out["record"]["id"]
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    db.execute("delete from app_config where scope = 'city:nairobi' and key = 'vendor_sources'")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"


def test_overlapping_switches_never_strand_a_place(db, db_url):
    pid = vendor_place(db, db_url)
    for first, second in (("global", "city"), ("city", "global")):
        flips = {
            "global": ("update app_config set value = %s where scope = 'global' and key = 'vendor_sources'",),
            "city": (
                "insert into app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', %s) "
                "on conflict (scope, key) do update set value = excluded.value",
            ),
        }
        db.execute(flips[first][0], ("false",))
        db.execute(flips[second][0], ("false",))
        assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
        db.execute(flips[first][0], ("true",))
        assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
        db.execute(flips[second][0], ("true",))
        assert one(db, "select listing_status from places where id = %s", pid)[0] == "live", (first, second)


def test_a_city_override_on_brings_back_what_the_country_switch_hid(db, db_url):
    pid = vendor_place(db, db_url)
    db.execute("insert into app_config (scope, key, value) values ('country:KE', 'vendor_sources', 'false')")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    db.execute("insert into app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', 'true')")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"
    db.execute("delete from app_config where key = 'vendor_sources' and scope <> 'global'")


def test_a_place_the_guard_kept_hidden_comes_back_when_allowed(db, db_url):
    pid = vendor_place(db, db_url)
    db.execute("update places set listing_status = 'hidden' where id = %s", (pid,))
    db.execute("insert into app_config (scope, key, value) values ('city:nairobi', 'vendor_sources', 'false')")
    db.execute("update places set listing_status = 'live' where id = %s", (pid,))  # a takedown rejected meanwhile
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "hidden"
    db.execute("delete from app_config where scope = 'city:nairobi' and key = 'vendor_sources'")
    assert one(db, "select listing_status from places where id = %s", pid)[0] == "live"


def test_purge_empties_a_listing_b21_removed_earlier(db, db_url):
    pid = vendor_place(db, db_url)
    db.execute("select private.admin_remove_listing('places', %s, 'takedown')", (pid,))
    assert one(db, "select listing_status, name from places where id = %s", pid) == ("removed", "Sample Rooftop Social")
    out = purge.purge(db_url, "vendor.apify", confirm="vendor.apify")
    assert out["verify"]["passed"], out["verify"]["problems"]
    name, geo = one(
        db, "select name, extensions.st_astext(location::extensions.geometry) from places where id = %s", pid
    )
    assert name == "Listing removed" and "36.80451" not in geo
    assert one(db, "select count(*) from places_history where row_id = %s", pid)[0] == 0


def test_purging_one_vendor_while_another_is_paused_leaves_neither_name_behind(db, db_url, tmp_path):
    pid = vendor_place(db, db_url)
    db.execute(
        "insert into sources (key, type, name, url_or_handle, licence_class) values "
        "('vendor.testb', 'vendor', 'Test vendor B', 'vendor.testb.example', 'vendor')"
    )
    db.execute(
        """insert into place_field_values (place_id, field, value, source_id, licence_class)
           values (%s, 'name', '"Name From B"', (select id from sources where key = 'vendor.testb'), 'vendor')""",
        (pid,),
    )
    db.execute("update sources set paused = true where key = 'vendor.testb'")
    purge.purge(db_url, "vendor.apify", confirm="vendor.apify")
    assert one(db, "select name from places where id = %s", pid)[0] == "Listing removed"
    # B comes back: its own name is shown again by B08's recompute.
    db.execute("update sources set paused = false where key = 'vendor.testb'")
    assert one(db, "select name from places where id = %s", pid)[0] == "Name From B"


def test_a_vendor_switch_row_is_always_readable_by_the_policies(db):
    db.execute(
        "insert into app_config (scope, key, value, is_public) values ('country:KE', 'vendor_sources', 'false', false)"
    )
    assert one(db, "select is_public from app_config where scope = 'country:KE' and key = 'vendor_sources'")[0] is True
    db.execute("delete from app_config where scope = 'country:KE' and key = 'vendor_sources'")
