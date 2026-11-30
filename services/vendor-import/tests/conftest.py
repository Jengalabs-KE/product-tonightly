from __future__ import annotations

import os

import pytest


def pytest_collection_modifyitems(config, items):
    for item in items:
        if "db" in item.fixturenames or "db_url" in item.fixturenames:
            item.add_marker(pytest.mark.db)


@pytest.fixture(scope="session")
def db_url() -> str:
    """The test database (tonightly_b27). Database tests skip themselves when it is not there."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("VENDOR_TEST_DB_URL") or os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("no test database (run bin/test-db.sh, then bin/run.sh --pytest)")
    if not url.rstrip("/").rsplit("/", 1)[-1].startswith("tonightly_b27"):
        pytest.skip("database tests run only against tonightly_b27*, never the shared database")
    try:
        psycopg.connect(url, connect_timeout=3).close()
    except psycopg.OperationalError as exc:
        pytest.skip(f"test database not reachable: {exc}")
    return url


CLEAN_SQL = """
delete from public.app_config where key = 'vendor_sources' and scope <> 'global';
delete from public.vendor_rating_holds;
delete from public.vendor_import_runs;
delete from public.purge_runs;
delete from public.vendor_excerpt_blocks;
delete from public.verification_queue;
delete from public.candidates;
do $$ declare r record; begin
  -- venue_changes is append-only except for its own source's purge (B08): clear it that way.
  for r in select distinct source_id from public.venue_changes where source_id is not null loop
    perform set_config('tonightly.purging_source', r.source_id::text, true);
    delete from public.venue_changes where source_id = r.source_id;
  end loop;
  perform set_config('tonightly.purging_source', '', true);
end $$;
delete from public.place_review_excerpts;
delete from public.place_ratings_external;
delete from public.place_field_values;
delete from public.place_sources;
delete from public.place_external_ids;
delete from public.places;
delete from public.places_history;
delete from public.source_optouts;
delete from public.vendor_flag_paused;
delete from public.vendor_scrubbed_places;
delete from public.merges;
delete from public.takedown_requests;
delete from public.sources where key like 'vendor.test%';
update public.sources set paused = false, opted_out = false where paused or opted_out;
update public.app_config set value = 'false' where key = 'vendor_review_text';
update public.app_config set value = 'true' where key = 'vendor_sources';
update public.app_config set value = '{"KE": [{"from": "2027-03-01", "on": true, "why": "closed beta starts"},
  {"from": "2027-04-02", "on": false, "why": "public Nairobi launch"}]}' where key = 'vendor_review_text.plan';
delete from public.app_config where key = 'vendor_review_text' and scope not in ('global', 'country:KE');
"""


@pytest.fixture()
def db(db_url):
    """A clean place store in tonightly_b27 (an autocommit connection) for one test."""
    import psycopg

    conn = psycopg.connect(db_url, autocommit=True)
    conn.execute(CLEAN_SQL)
    yield conn
    conn.close()


def open_place(
    conn, name, lat, lng, category="drinks", *, phone=None, website=None, status="open", key=None, listing_status="live"
):
    """A place from open data (Overture), as the B01 loader writes it."""
    key = key or "ov-" + name.lower().replace(" ", "-")
    with conn.transaction():
        conn.execute("select set_config('tonightly.source', 'overture', true)")
        row = conn.execute(
            """insert into public.places (name, category, location, phone, website, status, source_ids, confidence,
                                          listing_status, country)
               values (%s, %s, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography,
                       %s, %s, %s, jsonb_build_object('overture', %s::text), 0.9, %s, 'KE') returning id::text""",
            (name, category, lng, lat, phone, website, status, key, listing_status),
        ).fetchone()
        conn.execute(
            """insert into public.place_sources (place_id, source, source_id, licence) values (%s, 'overture', %s, 'CDLA-Permissive-2.0')""",
            (row[0], key),
        )
    return row[0]


def text_on(conn, market="KE", on=True):
    conn.execute(
        """insert into public.app_config (scope, key, value) values (%s, 'vendor_review_text', %s)
           on conflict (scope, key) do update set value = excluded.value""",
        (f"country:{market}", "true" if on else "false"),
    )


STAFF = "00000000-0000-4000-8000-0000000b2701"


def staff(conn):
    """A made-up curator for B21's queue functions (admin_queue_decide)."""
    conn.execute(
        "insert into auth.users (id, email) values (%s, 'b27-curator@example.test') on conflict do nothing", (STAFF,)
    )
    conn.execute(
        """insert into public.users (id, handle, first_name, city_id)
           values (%s, 'test_b27_curator', 'Test Curator', (select id from public.cities where slug = 'nairobi'))
           on conflict do nothing""",
        (STAFF,),
    )
    conn.execute(
        "insert into public.staff_roles (user_id, role) values (%s, 'curator') on conflict do nothing", (STAFF,)
    )
    return STAFF


def decide(conn, decision, *, merge_into=None, reason=None):
    """The curator decides the one open queue item, through B21's own function."""
    item = conn.execute("select id from public.verification_queue where state <> 'decided'").fetchone()[0]
    return conn.execute(
        "select private.admin_queue_decide(%s, %s, %s, null, %s, %s)",
        (staff(conn), item, decision, merge_into, reason),
    ).fetchone()[0]
