"""Two rules that stop silent drift in the database (pr1b review minors 12 and 13).

Run by infra/jobs/takedown-drill.sh with the drill (it needs the migrated throwaway database).

1. Purge registry. Every table that has a `source`, `source_id`, `place_id` or `venue_id` column must be listed in
   REGISTRY with the way its rows leave when a source is purged or a place is taken down. Adding such a table
   without listing it fails this test, so a table cannot be missed without anything failing. Each entry is
   checked against the database:
     purge_source        the table is named in private.purge_source
     trigger:<name>      an after-insert trigger <name> exists on public.purge_runs (it calls the source's own forget)
     function:<name>     the function exists (private.purge_discovery_source and the like)
     place_trigger:<name>  a trigger <name> on public.places (a place moved to removed) or on public.takedown_requests
                         deletes the rows when the place is taken down (a delete cascade does not fire on removal)
     cascade             a foreign key to places or sources with ON DELETE CASCADE
     own_data            not outside source data: the person's or the venue's own rows, or a log; the note says why
2. One owner for private.recompute_place_fields. The function has been redefined by four migrations; the next job
   that copies an older body would drop fields. The newest definition must stay in OWNER, nobody may define it
   again, and a database test checks that it sets every field in private.place_field_columns().
"""

from __future__ import annotations

import os
import re
from pathlib import Path

import psycopg
import pytest

URL = os.environ.get("DRILL_DATABASE_URL", "")
REPO = Path(os.environ.get("DRILL_REPO", Path(__file__).resolve().parents[3]))
MIGRATIONS = REPO / "supabase/migrations"

if not URL:
    pytest.skip("DRILL_DATABASE_URL is not set: run infra/jobs/takedown-drill.sh", allow_module_level=True)

TAKEDOWN = "place_trigger:pr1d_places_removed+place_trigger:pr1d_takedown_sweep"
TREND = "trigger:pdig_01_purge_trends"
MUSIC = "trigger:pdmus_purge_music"
VENDOR = "trigger:b27_purge_started"
ACT = "trigger:pex20_purge_started"
DOCS = "trigger:b25_purge_started"
OWN = "trigger:a_ps209_purge_caches"
MINE = "own_data"

REGISTRY: dict[str, str] = {
    # fixed list in private.purge_source
    "public.purge_runs": "purge_source", "public.venue_changes": "purge_source", "public.deals": "purge_source",
    "public.page_cache": "purge_source", "public.place_photos": "purge_source", "public.event_sources": "purge_source",
    "public.events": "purge_source", "public.warehouse_tombstones": "purge_source",
    "public.place_ratings_external": "purge_source", "public.place_review_excerpts": "purge_source",
    "public.place_sources": "purge_source", "public.candidates": "purge_source",
    "public.place_external_ids": "purge_source", "public.place_field_values": "purge_source",
    # a trigger on purge_runs that calls the source's own forget
    "public.discovery_trend_venue_days": f"{TREND}+{TAKEDOWN}", "public.discovery_trend_tag_days": TREND,
    "public.discovery_trend_area_days": TREND, "public.discovery_trend_own_posts": TREND,
    "public.discovery_trend_runs": TREND, "public.discovery_trend_targets": TREND,
    "public.discovery_search_trends": TREND,
    "public.discovery_music_charts": MUSIC, "public.discovery_music_chart_entries": MUSIC,
    "public.discovery_music_feed_state": MUSIC,
    "public.reddit_mention_counts": "trigger:pdrdt_purge_counts",
    "ranking.youtube_counts": "trigger:pdytb_purge_youtube",
    "ranking.wikipedia_article_links": f"trigger:pdwpv_purge_wikipedia+{TAKEDOWN}",
    "ranking.wikipedia_views": f"trigger:pdwpv_purge_wikipedia+{TAKEDOWN}",
    "ranking.tiktok_trend_counts": "trigger:pdttc_purge_tiktok_trends",
    "ranking.buzz_observations": "trigger:b46_purge_buzz",
    "public.good_for_evidence": "trigger:pbp41_purge_goodfor",
    "public.activities": ACT, "public.activity_sources": ACT, "public.activity_field_values": ACT,
    "public.vendor_flag_paused": VENDOR, "public.vendor_rating_holds": VENDOR, "public.vendor_scrubbed_places": VENDOR,
    "public.vendor_switched_off_places": VENDOR, "public.vendor_excerpt_blocks": VENDOR,
    "public.vendor_import_runs": VENDOR,
    "public.own_sources": OWN, "public.own_import_blocks": OWN,
    "ranking.place_docs": DOCS, "ranking.event_docs": DOCS, "ranking.activity_docs": DOCS,
    # the purge function for the discovery store
    "public.discovery_item_sources": "function:private.purge_discovery_source",
    "public.discovery_extractions": "function:private.purge_discovery_source",
    "public.discovery_page_state": "function:private.purge_discovery_source",
    "public.discovery_runs": "function:private.purge_discovery_source",
    # rows that go when the place or the source row is deleted
    "public.collection_items": "cascade", "public.deposit_rules": "cascade", "public.hand_check_items": "cascade",
    "public.item_hides": "cascade", "public.menus": "cascade", "public.place_follows": "cascade",
    "public.place_kinds": "cascade", "public.place_stats": "cascade", "public.place_tags": "cascade",
    "public.saves": "cascade", "public.take_location_checks": "cascade", "public.venue_claims": "cascade",
    "public.venue_messaging_optins": "cascade", "public.venue_replies": "cascade", "public.venue_staff": "cascade",
    "public.visits": "cascade", "public.whatsapp_claim_codes": "cascade", "public.editorial_picks": "cascade",
    "public.takes": "cascade", "public.freed_alerts": "cascade", "public.demo_venues": "cascade", "ranking.affinity": "cascade", "ranking.item_seen": "cascade",
    "ranking.taste_neighbours": "cascade",
    # not outside source data
    "public.booking_desk_requests": MINE, "public.bookings": MINE, "public.party_details": MINE,
    "public.place_submissions": MINE, "public.pitches": MINE, "public.plan_cants": MINE, "public.reports": MINE,
    "public.taste_profiles": MINE, "public.whatsapp_consent_log": MINE, "public.source_decisions": MINE,
    "public.spot_checks": MINE, "public.mart_place_momentum": MINE, "public.mart_source_reliability": MINE,
    "public.mart_venue_reply_time": MINE, "public.events_raw": MINE, "public.gmaps_web_takedowns": MINE,
    "public.event_venue_tags": MINE,  # staff only: which removed venue an event was at, and the words shown before
    "private.take_takedown_blocks": MINE, "private.photo_takedown_blocks": MINE,
}
NOTES_OWN_DATA = (
    "own_data means: a person's or a venue's own rows (bookings, reports, submissions, pitches, consent log), a log or "
    "a block list that must outlive a purge (takedown blocks), or a derived mart rebuilt from tables that are purged. "
    "Put a table here only if no outside source's text, count or rating sits in it."
)

COLUMNS = ("place_id", "source", "source_id", "venue_id")


@pytest.fixture(scope="module")
def db():
    conn = psycopg.connect(URL, autocommit=True)
    yield conn
    conn.close()


def _tables(db) -> set[str]:
    rows = db.execute(
        """select n.nspname || '.' || c.relname
             from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where c.relkind in ('r', 'p') and not c.relispartition and n.nspname in ('public', 'private', 'ranking')
              and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = any(%s) and not a.attisdropped)""",
        (list(COLUMNS),)).fetchall()
    return {r[0] for r in rows}


def test_every_table_with_source_or_place_columns_is_in_the_registry(db):
    missing = sorted(_tables(db) - set(REGISTRY))
    assert not missing, (
        f"These tables have a place_id, source, source_id or venue_id column and no purge path in REGISTRY "
        f"(infra/jobs/drill/test_registry.py): {missing}. Add the table to REGISTRY with the way its rows leave on a purge "
        f"or a takedown. {NOTES_OWN_DATA}")


def test_the_registry_has_no_stale_entry(db):
    stale = sorted(set(REGISTRY) - _tables(db))
    assert not stale, f"REGISTRY lists tables that no longer have those columns: {stale}"


@pytest.mark.parametrize("table", sorted(REGISTRY))
def test_the_named_purge_path_exists(db, table):
    schema, name = table.split(".")
    for how in REGISTRY[table].split("+"):
        _check_path(db, table, schema, name, how)


def _check_path(db, table, schema, name, how):
    if how.startswith("place_trigger:"):
        trg = how.split(":", 1)[1]
        n = db.execute("""select count(*) from pg_trigger where tgname = %s and not tgisinternal
                             and tgrelid in ('public.places'::regclass, 'public.takedown_requests'::regclass)""", (trg,)).fetchone()[0]
        assert n == 1, f"{table}: no trigger {trg} on public.places or public.takedown_requests"
    elif how == "purge_source":
        body = db.execute("select pg_get_functiondef('private.purge_source(uuid,uuid)'::regprocedure)").fetchone()[0]
        assert re.search(rf"\b{name}\b", body), f"{table} is not named in private.purge_source"
    elif how.startswith("trigger:"):
        trg = how.split(":", 1)[1]
        n = db.execute("""select count(*) from pg_trigger where tgrelid = 'public.purge_runs'::regclass
                             and tgname = %s and not tgisinternal""", (trg,)).fetchone()[0]
        assert n == 1, f"{table}: no trigger {trg} on public.purge_runs"
    elif how.startswith("function:"):
        fn = how.split(":", 1)[1]
        sch, f = fn.split(".")
        n = db.execute("""select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                           where s.nspname = %s and p.proname = %s""", (sch, f)).fetchone()[0]
        assert n >= 1, f"{table}: function {fn} does not exist"
    elif how == "cascade":
        n = db.execute("""select count(*) from pg_constraint k where k.conrelid = %s::regclass and k.contype = 'f'
                             and k.confdeltype = 'c' and k.confrelid in ('public.places'::regclass, 'public.sources'::regclass)""",
                       (f'"{schema}"."{name}"',)).fetchone()[0]
        assert n >= 1, f"{table} has no cascading foreign key to places or sources"
    else:
        assert how == MINE, f"{table}: unknown purge path {how!r}"


# ------------------------------------------------------------------------------ recompute_place_fields

OWNER = "20261212800003_ps209_04_own_switches.sql"
DEFINE = re.compile(r"create\s+(or\s+replace\s+)?function\s+private\.recompute_place_fields\s*\(", re.I)


def test_recompute_place_fields_has_one_owner_file():
    definers = sorted(f.name for f in MIGRATIONS.glob("*.sql") if DEFINE.search(f.read_text()))
    assert definers, "no migration defines private.recompute_place_fields"
    assert definers[-1] == OWNER, (
        f"private.recompute_place_fields is redefined in {definers[-1]}, after the owner file {OWNER}. Copying the "
        f"body into a new migration drops fields. Change it from the newest body and move OWNER in this test, or "
        f"better, change the function in one place only. All definers: {definers}")


# One value per column of places that private.place_field_columns() lists; the test fails if the list grows
# and this table does not.
PROBES = {
    "name": '"Recompute Probe"', "category": '"drinks"', "subcategory": '"bar"',
    "location": '"SRID=4326;POINT(36.9 -1.3)"', "address": '"1 Probe Road"', "locality": '"Westlands"',
    "country": '"KE"', "phone": '"+254200000009"', "whatsapp": '"+254200000009"', "website": '"https://example.com/p"',
    "instagram": '"probe"', "hours": '{"mon": [["10:00", "22:00"]]}', "status": '"closed_temporarily"',
    "opens_on": '"2027-01-05"', "price_band": "3", "price_per_head_minor": "150000", "currency": '"KES"',
    "booking_method": '"call"', "group_capacity": "12", "age_limit": "18", "description": '"Made-up."',
}
NOT_NULL = {"name", "category", "location", "status"}   # status is not null and falls back to open


def test_recompute_place_fields_sets_every_field(db):
    fields = db.execute("select unnest(private.place_field_columns())").fetchall()
    fields = {r[0] for r in fields}
    assert fields == set(PROBES), f"place_field_columns() and PROBES differ: {sorted(fields ^ set(PROBES))}"
    with psycopg.connect(URL) as conn:   # one transaction, rolled back
        pid = conn.execute("""insert into places (name, category, location) values ('Probe', 'food', 'SRID=4326;POINT(36.8 -1.28)')
                              returning id""").fetchone()[0]
        src = conn.execute("select id from sources where key = 'osm'").fetchone()[0]
        for f, v in PROBES.items():
            conn.execute("""insert into place_field_values (place_id, field, value, source_id, licence_class)
                            values (%s, %s, %s::jsonb, %s, 'open')""", (pid, f, v, src))
        conn.execute("select private.recompute_place_fields(%s)", (pid,))
        cols = ", ".join(f if f != "location" else "extensions.st_astext(location::extensions.geometry)" for f in sorted(fields))
        names = sorted(fields)
        row = conn.execute(f"select {cols} from places where id = %s", (pid,)).fetchone()
        got = dict(zip(names, row))
        unset = [f for f in names if got[f] is None]
        assert not unset, f"private.recompute_place_fields did not set: {unset}"
        assert got["name"] == "Recompute Probe" and got["location"] == "POINT(36.9 -1.3)"
        # And a lost field with no value left is cleared (a required one is not).
        conn.execute("delete from place_field_values where place_id = %s and field not in ('name', 'category', 'location')", (pid,))
        conn.execute("select private.recompute_place_fields(%s, %s::text[])", (pid, sorted(fields - NOT_NULL)))
        row = conn.execute(f"select {cols} from places where id = %s", (pid,)).fetchone()
        left = [f for f, v in zip(names, row) if v is not None and f not in NOT_NULL]
        assert not left, f"a lost field was not cleared: {left}"
        conn.rollback()
