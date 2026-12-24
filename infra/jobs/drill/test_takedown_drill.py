"""The takedown drill (plan/19 item 2.13): a removed venue and event are gone from every source and cache,
and the next refresh does not bring them back.

Run it with infra/jobs/takedown-drill.sh, which builds a throwaway database from supabase/migrations and runs
this file in the ingest image (Python 3.12, psycopg, DuckDB) with the real importers on PYTHONPATH:
services/ingest (Overture, OpenStreetMap), services/vendor-import (vendor places and review excerpts) and
services/discovery/src (the discovery store and its live writer).

Everything is made up: the venue is the ingest fixture "Fixture Rooftop Bar" (Overture fixture-01, OSM node/1001),
the event "Drill Night Event", the staff member "Drill Founder". No real people.

The tests run in order and share one database:
  1. seed       the importers load the venue and the event; caches are filled; every check below SERVES it
  2. takedown   a founder takes both down the way the admin console does (targets, hide, remove)
  3. gone       one assertion per source or cache: nothing serves it any more
  4. re-import  the importers run again on the same fixtures; every check still says gone
"""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

import duckdb
import psycopg
import pytest

URL = os.environ.get("DRILL_DATABASE_URL", "")
REPO = Path(os.environ.get("DRILL_REPO", Path(__file__).resolve().parents[3]))
INGEST_FIX = REPO / "services/ingest/tests/fixtures"
DISCOVERY_CONFIG = REPO / "services/discovery/tests/fixtures/config"

FOUNDER = "00000000-0000-4000-8000-0000000d0212"
EVENT_ITEM = "drill-ps212-night-event"
TICKET = "https://tickets.drill.example/night"
VENDOR_ID = "ChIJdrillps2120000001"
LAT, LNG = -1.28, 36.82

STATE: dict = {}


def _db_name(url: str) -> str:
    return urlsplit(url).path.lstrip("/")


if not URL:
    pytest.skip("DRILL_DATABASE_URL is not set: run infra/jobs/takedown-drill.sh", allow_module_level=True)
_name = _db_name(URL)
if "test" not in _name and "drill" not in _name:
    # The drill writes and removes rows: never against a database whose name does not say it is a test.
    pytest.exit(f"refusing: the database name {_name!r} says neither test nor drill", returncode=3)


@pytest.fixture(scope="module")
def db():
    conn = psycopg.connect(URL, autocommit=True)
    yield conn
    conn.close()


def one(conn, sql, *args):
    return conn.execute(sql, args).fetchone()


# ---------------------------------------------------------------------------------------------- importers


def import_open_data():
    """Overture, then OpenStreetMap joined to it: the same loaders services/ingest/run-nairobi.sh runs."""
    from tonightly_ingest import osm
    from tonightly_ingest.areas import AREAS
    from tonightly_ingest.load import load_places
    from tonightly_ingest.overture import transform

    nairobi = AREAS["nairobi"]
    src = duckdb.connect()
    src.execute(f"CREATE TABLE src AS SELECT * FROM read_json('{INGEST_FIX / 'overture_places_sample.ndjson'}', format = 'newline_delimited')")
    with psycopg.connect(URL) as conn:
        load_places(conn, transform(src, nairobi, "drill-release"), "drill-release")
        conn.commit()
        elements, version = osm.read_elements(INGEST_FIX / "osm_overpass_sample.json")
        osm.load_osm(conn, list(osm.shape(elements, nairobi, version)), nairobi, version)
        conn.commit()


def vendor_file(tmp: Path) -> Path:
    """One made-up vendor record for the same venue, with made-up review text."""
    rec = {
        "title": "Fixture Rooftop Bar", "placeId": VENDOR_ID, "categoryName": "Bar", "categories": ["Bar"],
        "address": "1 Example Road, Nairobi", "city": "Nairobi", "countryCode": "KE",
        "location": {"lat": LAT, "lng": LNG}, "website": "https://example.com/1", "phoneUnformatted": "+254200000001",
        "totalScore": 4.3, "reviewsCount": 210, "permanentlyClosed": False, "temporarilyClosed": False,
        "scrapedAt": "2026-12-01T10:00:00.000Z",
        "url": f"https://www.google.com/maps/place/?q=place_id:{VENDOR_ID}",
        "reviews": [
            {"name": "Made-up Reviewer", "reviewerId": "drill-1", "stars": 5, "publishedAtDate": "2026-11-20T18:00:00.000Z",
             "text": "Made-up drill review: good views and a good DJ on Fridays."},
            {"name": "Made-up Reviewer Two", "reviewerId": "drill-2", "stars": 4, "publishedAtDate": "2026-11-21T18:00:00.000Z",
             "text": "Made-up drill review: busy after ten, friendly staff."},
        ],
    }
    f = tmp / "vendor-drill.json"
    f.write_text(json.dumps([rec]))
    return f


def import_vendor(tmp: Path):
    from tonightly_vendor import importer

    return importer.run(URL, vendor_file(tmp), "apify-google-maps")


def discovery_writer():
    from discovery.config import load_city
    from discovery.db import connect_postgres
    from discovery.store import Store
    from discovery.writer import LiveWriter

    store = Store(conn=connect_postgres(URL))
    city = load_city("nairobi", DISCOVERY_CONFIG)
    return store, LiveWriter(store, city)


def import_event(now: datetime):
    """Discovery finds the event (one ticketing source) and its live writer publishes it."""
    from discovery.dedupe import Cluster
    from discovery.models import Decision, Event, SourceLink, SourceType
    from discovery.optout import OptOutList
    from discovery.scoring import Verdict

    store, writer = discovery_writer()
    try:
        start = (now + timedelta(days=2)).replace(hour=17, minute=0, second=0, microsecond=0)
        ev = Event(
            id=EVENT_ITEM, title="Drill Night Event", start=start, end=start + timedelta(hours=5),
            timezone="Africa/Nairobi", category="nightlife", venue_name="Fixture Rooftop Bar", lat=LAT, lng=LNG,
            ticket_url=TICKET, organiser="Drill Organiser",
            sources=[SourceLink("luma:nairobi", SourceType.TICKETING, "https://lu.ma/drill-night", "public-ical-facts", now, "drill-1")],
            first_seen=now,
        )
        writer.ensure_sources(now)
        store.save(Cluster(ev, [ev]), Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, None)
        optout = OptOutList()
        writer.load_optouts(optout)
        return writer.sync(now, optout)
    finally:
        store.close()


# -------------------------------------------------------------------------------------------------- checks
# Each check answers: does this source or cache still SERVE the venue or the event?


def _ids():
    if "event" not in STATE:
        pytest.fail("the seed step failed, so this check cannot run (see the first failure)")
    return STATE["place"], STATE["event"]


def served_overture(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from places where source_ids ->> 'overture' = 'fixture-01'
                                      and listing_status in ('live', 'candidate'))
                     or exists (select 1 from place_sources where place_id = %s and source = 'overture')""", p)[0]


def served_osm(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from place_sources ps join places pl on pl.id = ps.place_id
                                     where ps.source = 'osm' and ps.source_id = 'node/1001'
                                       and pl.listing_status in ('live', 'candidate'))
                     or exists (select 1 from place_sources where place_id = %s and source = 'osm')""", p)[0]


def served_place_facts(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from place_field_values v join sources s on s.id = v.source_id
                                     where v.place_id = %s and s.key <> 'staff')""", p)[0]


def served_live_copy(c):
    # No second live record of the same venue (a re-import must not add it again as new).
    return one(c, "select exists (select 1 from places where name = 'Fixture Rooftop Bar' and listing_status in ('live', 'candidate'))")[0]


def served_vendor_place(c):
    return one(c, """select exists (select 1 from places where source_ids ->> 'vendor.apify' = %s
                                      and listing_status in ('live', 'candidate'))
                     or exists (select 1 from place_ratings_external where place_id = %s)""", VENDOR_ID, STATE["place"])[0]


def served_vendor_excerpt(c):
    return one(c, """select exists (select 1 from place_review_excerpts e join places p on p.id = e.place_id
                                     where p.id = %s or p.name = 'Fixture Rooftop Bar')""", STATE["place"])[0]


def served_event(c):
    _, e = _ids()
    return one(c, """select exists (select 1 from events where (id = %s or ticket_url = %s or title = 'Drill Night Event')
                                      and listing_status in ('live', 'candidate'))""", e, TICKET)[0]


def served_event_sightings(c):
    _, e = _ids()
    return one(c, "select exists (select 1 from event_sources where event_id = %s)", e)[0]


def served_discovery_store(c):
    # The discovery store would (re)publish it: a live item whose listing is not under a takedown.
    return one(c, """select exists (select 1 from discovery_items i where i.id = %s and i.visibility = 'live'
                                      and (i.listing_id is null or not private.discovery_listing_held(i.listing_table, i.listing_id)))""",
               EVENT_ITEM)[0]


def served_search_docs(c):
    # A removal deletes the search document (ps2013). The check looks for the outside facts it could hold:
    # the venue's OpenStreetMap hours, and the event's organiser from the discovery source.
    p, e = _ids()
    return one(c, """select exists (select 1 from ranking.place_docs where place_id = %s and week_open is not null)
                     or exists (select 1 from ranking.event_docs where event_id = %s and embed_text like '%%Drill Organiser%%')""",
               p, e)[0]


def served_search(c):
    p, e = _ids()
    rows = c.execute("select kind, id from ranking.search(null, %s::jsonb)",
                     (json.dumps({"q": "Fixture Rooftop Bar", "kinds": ["place"], "lat": LAT, "lng": LNG, "limit": 50}),)).fetchall()
    rows += c.execute("select kind, id from ranking.search(null, %s::jsonb)",
                      (json.dumps({"q": "Drill Night Event", "kinds": ["event"], "lat": LAT, "lng": LNG, "limit": 50}),)).fetchall()
    return any(str(i) in (p, e) for _, i in rows)


def served_feed_nearby(c):
    p, _ = _ids()
    rows = c.execute("select id from ranking.feed(null, 'nearby', %s::jsonb)",
                     (json.dumps({"lat": LAT, "lng": LNG, "radius_km": 1, "limit": 50}),)).fetchall()
    return any(str(r[0]) == p for r in rows)


def served_collection(c):
    p, e = _ids()
    rows = c.execute("select kind, id from ranking.feed(null, 'collections', %s::jsonb)",
                     (json.dumps({"collection_id": STATE["collection"], "lat": LAT, "lng": LNG, "limit": 50}),)).fetchall()
    return any(str(i) in (p, e) for _, i in rows)


def served_trending(c):
    p, _ = _ids()
    rows = c.execute("select id from ranking.trending_feed(%s, 'place', 50)", (STATE["city"],)).fetchall()
    return any(str(r[0]) == p for r in rows)


def served_good_for(c):
    p, _ = _ids()
    return one(c, "select exists (select 1 from good_for_levels where kind = 'place' and item_id = %s)", p)[0]


def served_answer_cache(c):
    p, e = _ids()
    return one(c, "select exists (select 1 from answer_cache where %s::uuid = any (result_ids) or %s::uuid = any (result_ids))", p, e)[0]


# ------------------------------------------------------------------ venue-keyed counts, photos and ratings (minor 11)
# One fixture row per table the takedown must reach. Written with the writers' own insert shape, after the source is
# switched on in this throwaway database; the re-import step writes the same rows again.

COUNT_SOURCES = {
    "youtube_data_api": ("YouTube Data API v3 (trend counts)", "https://www.googleapis.com/youtube/v3#youtube_data_api", "feed", "public_page"),
    "tiktok_creative_center": ("TikTok Creative Center", "https://ads.tiktok.com/business/creativecenter/#tiktok_creative_center", "feed", "public_page"),
    "wikipedia_pageviews": ("Wikipedia page views", "https://wikimedia.org/api/rest_v1/metrics/pageviews", "feed", "open"),
    "wikimedia_commons": ("Wikimedia Commons (photo links)", "https://commons.wikimedia.org#wikimedia_commons", "dataset", "open"),
}


def _source_id(c, key):
    name, url, typ, licence = COUNT_SOURCES[key]
    c.execute("""insert into sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
                 values (%s, %s, %s, %s, %s, 3, 0.5, 'drill', false) on conflict (key) do update set paused = false""",
              (key, typ, name, url, licence))
    return one(c, "select id from sources where key = %s", key)[0]


def write_youtube(place_id, source_id, today):
    """The real YouTube writer. Returns how many rows it wrote (0 when it refused the place)."""
    from tonightly_ingest.youtube import CountRow
    from tonightly_ingest.youtube_db import YoutubeDb

    now = datetime.now(UTC)
    row = CountRow(kind="place", item_id=place_id, day=today, source_id=str(source_id), video_count=3, view_total=900,
                   query="drill", api_method="search.list", fetched_at=now, expires_at=now + timedelta(days=1))
    with psycopg.connect(URL) as conn:
        n = YoutubeDb(conn, URL).save([row])
        conn.commit()
    return n


def write_counts_photos_ratings(c, place_id):
    """Every writer that keys rows by the venue. Returns the tables that refused the write (a trigger said no)."""
    refused = []
    today = datetime.now(UTC).date()
    gm = one(c, "select id from sources where key = 'google_maps_web'")[0]
    c.execute("update sources set paused = false where key = 'google_maps_web'")
    sid = {k: _source_id(c, k) for k in COUNT_SOURCES}
    refused_early = []
    link_id = None
    try:
        link = one(c, """insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
                         values ('place', %s, 'en', 'Drill Venue', 9120001, 'geo+name', 40, %s, now())
                         on conflict do nothing returning id""", place_id, sid["wikipedia_pageviews"])
        link_id = link[0] if link else one(c, "select id from ranking.wikipedia_article_links where place_id = %s", place_id)[0]
    except psycopg.Error as exc:
        refused_early.append(f"wikipedia_article_links: {str(exc).splitlines()[0]}")
    c.execute("""insert into discovery_sources (id, adapter, source_type, licence, risk_tier, onboarded)
                 values ('ig:trends', 'ig_trends', 'curated_social', 'public_page', 'high', false) on conflict (id) do nothing""")
    statements = {
        "discovery_trend_venue_days": ("""insert into discovery_trend_venue_days (source_id, venue_id, place_id, day, posts, posters, read_target,
                run_id, licence, tool, fetched_at) values ('ig:trends', 'drill-venue', %s, %s, 4, 3, 'drill', 'drill-run', 'public_page', 'drill', now())
                on conflict do nothing""", (place_id, today)),
        "wikipedia_views": ("""insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
                values (%s, %s, 120, 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Drill/daily/20260101/20260102', %s, now()) on conflict do nothing""",
                            (link_id, today, sid["wikipedia_pageviews"])),
        "tiktok_trend_counts": ("""insert into ranking.tiktok_trend_counts (kind, item_id, hashtag, country, day, posts, rank, page_url, source_id, fetched_at)
                values ('place', %s, 'drillvenue', 'KE', %s, 50, 1, 'https://ads.tiktok.com/drill', %s, now()) on conflict do nothing""",
                                (place_id, today, sid["tiktok_creative_center"])),
        "place_photos": ("""insert into place_photos (place_id, outside_url, origin, source_id, credit, licence, page_url)
                select %s, 'https://upload.wikimedia.org/drill.jpg', 'link_only', %s, 'Drill', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/drill'
                 where not exists (select 1 from place_photos where place_id = %s and outside_url = 'https://upload.wikimedia.org/drill.jpg')""",
                         (place_id, sid["wikimedia_commons"], place_id)),
        "place_ratings_external": ("""insert into place_ratings_external (place_id, source_id, rating, rating_count, as_of)
                values (%s, %s, 4.4, 120, %s) on conflict do nothing""", (place_id, gm, today)),
    }
    refused += refused_early
    if link_id is None:
        del statements["wikipedia_views"]   # no link, so no view row to write
    for table, (sql, args) in statements.items():
        try:
            c.execute(sql, args)
        except psycopg.Error as exc:
            refused.append(f"{table}: {str(exc).splitlines()[0]}")
    # YouTube goes through the job's own writer (YoutubeDb.save), not a plain insert: it must refuse a blocked item itself.
    if write_youtube(place_id, sid["youtube_data_api"], today) == 0:
        refused.append("youtube_counts: the writer wrote no row")
    return refused


def served_trend_venue_days(c):
    p, _ = _ids()
    return one(c, "select exists (select 1 from discovery_trend_venue_days where place_id = %s)", p)[0]


def served_youtube(c):
    p, _ = _ids()
    return one(c, "select exists (select 1 from ranking.youtube_counts where kind = 'place' and item_id = %s)", p)[0]


def served_wikipedia_views(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from ranking.wikipedia_views v join ranking.wikipedia_article_links l on l.id = v.link_id
                                     where l.place_id = %s)""", p)[0]


def served_tiktok(c):
    p, _ = _ids()
    return one(c, "select exists (select 1 from ranking.tiktok_trend_counts where kind = 'place' and item_id = %s)", p)[0]


def served_commons_photo(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from place_photos ph join sources s on s.id = ph.source_id
                                     where ph.place_id = %s and s.key = 'wikimedia_commons' and ph.removed_at is null)""", p)[0]


def served_gmaps_rating(c):
    p, _ = _ids()
    return one(c, """select exists (select 1 from place_ratings_external r join sources s on s.id = r.source_id
                                     where r.place_id = %s and s.key = 'google_maps_web')""", p)[0]


# Gaps the drill found and later closed (pr1c found three; migration 20261214110000_pr1d closed them). Add a name here
# only for a gap that is open: the test is an expected failure while the gap is open and fails as soon as the gap
# is closed, so the name must then be removed.
KNOWN_GAPS_AFTER_TAKEDOWN: set[str] = set()
KNOWN_GAPS_AFTER_REIMPORT: set[str] = set(KNOWN_GAPS_AFTER_TAKEDOWN)


def _expect_gone(name, known, db, when):
    served = CHECKS[name](db)
    if name in known:
        if served:
            pytest.xfail(f"known gap: {name} is still served {when} (needs a migration; see KNOWN_GAPS in this file)")
        pytest.fail(f"{name} is gone {when} now: remove it from the known gaps")
    assert not served, f"{name} serves the taken-down item {when}"

CHECKS = {
    "Overture row": served_overture,
    "OpenStreetMap row": served_osm,
    "outside field values": served_place_facts,
    "no second live copy of the venue": served_live_copy,
    "vendor place and rating": served_vendor_place,
    "vendor review excerpt": served_vendor_excerpt,
    "event listing": served_event,
    "event sightings": served_event_sightings,
    "discovery store": served_discovery_store,
    "search docs (outside facts)": served_search_docs,
    "search": served_search,
    "nearby feed": served_feed_nearby,
    "collection": served_collection,
    "trending": served_trending,
    "good-for": served_good_for,
    "answer cache": served_answer_cache,
    "Instagram venue days": served_trend_venue_days,
    "YouTube counts": served_youtube,
    "Wikipedia views": served_wikipedia_views,
    "TikTok counts": served_tiktok,
    "Commons photo": served_commons_photo,
    "Google Maps rating": served_gmaps_rating,
}


# ------------------------------------------------------------------------------------------------- 1. seed


def test_seed_every_source_serves_the_venue_and_the_event(db, tmp_path_factory):
    now = datetime.now(UTC)
    db.execute("insert into auth.users (id, email) values (%s, 'drill-founder@example.test') on conflict do nothing", (FOUNDER,))
    STATE["city"] = str(one(db, "select id from cities where slug = 'nairobi'")[0])
    db.execute("""insert into users (id, handle, first_name, city_id) values (%s, 'drill_founder', 'Drill Founder', %s)
                  on conflict do nothing""", (FOUNDER, STATE["city"]))
    db.execute("insert into staff_roles (user_id, role) values (%s, 'founder') on conflict do nothing", (FOUNDER,))
    # Vendor sources on, and Kenya's review-text switch on for the drill (so an excerpt exists to take down).
    db.execute("update app_config set value = 'true' where key = 'vendor_sources'")
    db.execute("""insert into app_config (scope, key, value) values ('country:KE', 'vendor_review_text', 'true')
                  on conflict (scope, key) do update set value = excluded.value""")

    import_open_data()
    STATE["place"] = str(one(db, "select place_id from place_sources where source = 'osm' and source_id = 'node/1001'")[0])
    rep = import_vendor(tmp_path_factory.mktemp("vendor"))
    assert rep.state == "done", rep.message
    sync = import_event(now)
    assert not sync.errors, sync.errors
    row = one(db, "select listing_table, listing_id::text from discovery_items where id = %s", EVENT_ITEM)
    assert row and row[0] == "events", f"the writer did not publish the drill event: {row} {sync}"
    STATE["event"] = row[1]
    # Before the takedown the discovery store holds the event's text (so the later "emptied" check means something).
    live_vis, live_payload = one(db, "select visibility, payload::text from discovery_items where id = %s", EVENT_ITEM)
    assert live_vis == "live" and "Drill Night Event" in live_payload
    assert one(db, "select count(*) from discovery_item_sources where item_id = %s", EVENT_ITEM)[0] > 0

    p, e = _ids()
    refused = write_counts_photos_ratings(db, p)
    assert not refused, f"the fixture writes were refused before the takedown: {refused}"
    db.execute("update places set city_id = coalesce(city_id, %s) where id = %s", (STATE["city"], p))
    # Caches the app reads from, filled the way their jobs fill them.
    STATE["collection"] = str(one(db, """insert into curated_collections (city_id, occasion, title, items, published)
        values (%s, 'date_night', 'Drill collection', %s::jsonb, true) returning id""",
        STATE["city"], json.dumps([{"place_id": p}, {"event_id": e}]))[0])
    hour = one(db, "select date_trunc('hour', now())")[0]
    db.execute("""insert into ranking.trending_lists (kind, id, city_id, rank, score, reasons, total, last24h, is_new, hour)
                  values ('place', %s, %s, 1, 0.9, '[]'::jsonb, 10, 5, true, %s)""", (p, STATE["city"], hour))
    db.execute("""insert into ranking.trending_entries (kind, item_id, city_id, rank, score, why, reason_text, reasons, status, hour, published_at)
                  values ('place', %s, %s, 1, 0.9, 'entered', 'Drill: busy tonight', '[]'::jsonb, 'published', %s, now())""",
               (p, STATE["city"], hour))
    db.execute("""insert into good_for_levels (kind, item_id, tag_key, level, confidence, state)
                  values ('place', %s, (select key from good_for_tags order by key limit 1), 'strong', 0.9, 'shown')""", (p,))
    db.execute("insert into answer_cache (key, result_ids, expires_at) values ('drill:tonight', %s, now() + interval '1 day')",
               ([p, e],))
    db.execute("select ranking.refresh_places(array[%s]::uuid[])", (p,))
    db.execute("select ranking.refresh_events(array[%s]::uuid[])", (e,))

    not_served = [name for name, fn in CHECKS.items() if name != "no second live copy of the venue" and not fn(db)]
    assert not not_served, f"the seed did not reach: {not_served}"


# --------------------------------------------------------------------------------------------- 2. takedown


def test_takedown_the_way_admin_does(db):
    p, e = _ids()
    req = str(one(db, """insert into takedown_requests (channel, scope, targets) values ('email', 'venue', '[]'::jsonb)
                          returning id""")[0])
    STATE["request"] = req
    db.execute("select private.admin_takedown_targets(%s, %s, %s::jsonb)",
               (FOUNDER, req, json.dumps([{"table": "places", "id": p}, {"table": "events", "id": e}])))
    db.execute("select private.admin_takedown_act(%s, %s, 'hide')", (FOUNDER, req))
    db.execute("select private.admin_takedown_act(%s, %s, 'remove', 'made-up drill: removal asked for')", (FOUNDER, req))
    state, due, hidden = one(db, "select state, due_at, hidden_at from takedown_requests where id = %s", req)
    assert state == "removed"
    assert hidden <= due, "acted on within the 24-hour clock"
    assert one(db, "select listing_status from places where id = %s", p)[0] == "removed"
    assert one(db, "select listing_status from events where id = %s", e)[0] == "removed"


def test_the_worker_refreshes_the_search_docs_within_a_minute(db):
    # The removal queues the search documents (ranking.dirty) instead of rebuilding them. The worker's
    # every-minute schedule row ranking_refresh_dirty (ps212) runs ranking.refresh_dirty(); the drill runs the
    # same statement the handler runs. Before ps212 nothing ran it and the outside facts stayed in the docs.
    every, enabled = one(db, "select every, enabled from job_schedules where name = 'ranking_refresh_dirty' and kind = 'ranking.refresh_dirty'")
    assert enabled and every == timedelta(minutes=1)
    p, e = _ids()
    queued = one(db, "select exists (select 1 from ranking.dirty where id in (%s, %s))", p, e)[0]
    assert queued or not served_search_docs(db), "outside facts are in the search docs and nothing queued their rebuild"
    db.execute("select ranking.refresh_dirty()")


# ------------------------------------------------------------------------------------------------- 3. gone


@pytest.mark.parametrize("name", list(CHECKS))
def test_gone_after_takedown(db, name):
    _expect_gone(name, KNOWN_GAPS_AFTER_TAKEDOWN, db, "after the takedown")


def test_discovery_store_copy_is_emptied(db):
    # Plan/19 2.13: removed from every source and cache. The discovery store holds its own copy of the event
    # (item payload, sightings, history, merge winners); it must be emptied like a source purge empties it,
    # keeping only the id and the link to the listing (so the hold still works on a re-import).
    vis, payload, title, venue, parts, reasons, table, lid = one(
        db, """select visibility, payload::text, title, venue_name, score_parts::text, reasons::text,
                      listing_table, listing_id::text from discovery_items where id = %s""", EVENT_ITEM)
    assert vis != "live" and vis == "taken_down", f"the discovery item is still {vis}"
    assert payload == "{}", f"the discovery item still holds its payload: {payload[:80]}"
    assert parts == "{}" and reasons == "[]" and not venue and not title
    assert (table, lid) == ("events", STATE["event"]), "the item lost the link the hold needs"
    assert one(db, "select count(*) from discovery_item_sources where item_id = %s", EVENT_ITEM)[0] == 0, \
        "sightings keep the source's text"
    assert one(db, "select count(*) from discovery_history where item_id = %s", EVENT_ITEM)[0] == 0, \
        "history keeps the item's text"
    winners = one(db, "select count(*) from discovery_merges where canonical_id = %s and field_winners <> '{}'::jsonb",
                  EVENT_ITEM)[0]
    assert winners == 0, "merge field winners keep outside values"
    assert one(db, "select private.discovery_listing_held('events', %s::uuid)", STATE["event"])[0], \
        "the hold no longer finds the takedown"


# -------------------------------------------------------------------------------------------- 4. re-import


def test_reimport_on_the_same_fixtures(db, tmp_path_factory):
    import_open_data()
    rep = import_vendor(tmp_path_factory.mktemp("vendor2"))
    assert rep.state == "done", rep.message
    sync = import_event(datetime.now(UTC) + timedelta(hours=1))
    assert not sync.errors, sync.errors
    # Every venue-keyed writer runs again; a refusal by the database is fine, a row served again is not.
    write_counts_photos_ratings(db, STATE["place"])
    # The search docs refresh the way the worker does.
    db.execute("select ranking.refresh_dirty()")


@pytest.mark.parametrize("name", list(CHECKS))
def test_still_gone_after_reimport(db, name):
    _expect_gone(name, KNOWN_GAPS_AFTER_REIMPORT, db, "after the re-import")


def test_the_request_stays_removed_and_on_time(db):
    state, due = one(db, "select state, due_at from takedown_requests where id = %s", STATE["request"])
    assert state == "removed" and due > datetime.now(UTC) - timedelta(minutes=5)
    assert one(db, "select private.admin_takedown_hold('places', %s)", STATE["place"])[0] == "removed"


# ------------------------------------------------------------------------------------- the trends schedule


def test_trends_stay_hourly_on_the_worker_schedule(db):
    enabled, every, kind = one(db, "select enabled, every, kind from job_schedules where name = 'trending_hourly'")
    assert enabled and every == timedelta(hours=1) and kind == "ranking.trending_hourly"
