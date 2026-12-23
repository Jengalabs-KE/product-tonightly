"""pf18 (plan/24): one takedown request, then nothing left in any store, and the next imports bring nothing back.

Run it with infra/jobs/takedown-drill.sh, with the rest of the drill. It seeds its own made-up items, so it does
not depend on the other drill files:

  Zebrawood Terrace     a venue that is removed: every importer loads it, and every table that can hold
                        something about a venue gets a row
  Quillfeather Night    an event at another venue that is removed, with a public submission and its poster
  Marulawood Cafe       a venue that stays open, with three photos that are taken down one by one
                        (a venue upload, a linked Wikimedia Commons file, a photo on a Take)

The request names all of them. The last tests read EVERY text column of the public, ranking and private schemas
and fail on any trace that is not in KEPT below, where each entry says why it stays.
"""

from __future__ import annotations

import json
import os
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

import duckdb
import psycopg
import pytest

URL = os.environ.get("DRILL_DATABASE_URL", "")
REPO = Path(os.environ.get("DRILL_REPO", Path(__file__).resolve().parents[3]))
DISCOVERY_CONFIG = REPO / "services/discovery/tests/fixtures/config"

if not URL:
    pytest.skip("DRILL_DATABASE_URL is not set: run infra/jobs/takedown-drill.sh", allow_module_level=True)
_name = urlsplit(URL).path.lstrip("/")
if "test" not in _name and "drill" not in _name:
    pytest.exit(f"refusing: the database name {_name!r} says neither test nor drill", returncode=3)

# The made-up words that mark each item's data. Nothing else in the database contains them.
VENUE_MARK = "zebrawood"
EVENT_MARK = "quillfeather"
PHOTO_MARK = "marulashot"
MARKS = f"{VENUE_MARK}|{EVENT_MARK}|{PHOTO_MARK}"

FOUNDER = "00000000-0000-4000-8000-00000000f180"
DINER = "00000000-0000-4000-8000-00000000f181"
VENUE, VENUE_LAT, VENUE_LNG = "Zebrawood Terrace", -1.2655, 36.8051
OTHER, OTHER_LAT, OTHER_LNG = "Marulawood Cafe", -1.2702, 36.8233
EVENT = "Quillfeather Night"
CONTACT = "drill@example.test"

STATE: dict = {}


@pytest.fixture(scope="module")
def db():
    conn = psycopg.connect(URL, autocommit=True)
    yield conn
    conn.close()


def one(conn, sql, *args):
    row = conn.execute(sql, args).fetchone()
    return row[0] if row and len(row) == 1 else row


# ------------------------------------------------------------------------------------------- importers
# Each writes the files a real run reads, then calls the real loader. `again` is the second run: the same
# records plus, where a source can do it, the same venue or event under a NEW outside ID.


def overture_rows(again: bool) -> list[dict]:
    def row(rid: str, name: str, lat: float, lng: float) -> dict:
        return {
            "id": rid, "names": {"primary": name},
            "taxonomy": {"primary": "bar", "hierarchy": ["food_and_drink", "bar"], "alternates": None},
            "basic_category": "bar", "bbox": {"xmin": lng, "xmax": lng, "ymin": lat, "ymax": lat},
            "addresses": [{"freeform": f"9 {name.split()[0]} Road", "locality": "Nairobi", "postcode": None,
                           "region": None, "country": "KE"}],
            "phones": None, "websites": [f"https://{name.split()[0].lower()}.example.com"], "confidence": 0.9,
            "operating_status": None,
            "sources": [{"property": "", "dataset": "meta", "license": "CDLA-Permissive-2.0", "record_id": rid,
                         "update_time": "2026-12-01T00:00:00Z", "confidence": 0.9}],
        }

    rows = [row("pf18-overture-1", VENUE, VENUE_LAT, VENUE_LNG), row("pf18-overture-2", OTHER, OTHER_LAT, OTHER_LNG)]
    if again:
        rows.append(row("pf18-overture-9", VENUE, VENUE_LAT, VENUE_LNG))
    return rows


def import_overture(tmp: Path, again: bool):
    from tonightly_ingest.areas import AREAS
    from tonightly_ingest.load import load_places
    from tonightly_ingest.overture import transform

    f = tmp / "overture.ndjson"
    f.write_text("\n".join(json.dumps(r) for r in overture_rows(again)))
    src = duckdb.connect()
    src.execute(f"CREATE TABLE src AS SELECT * FROM read_json('{f}', format = 'newline_delimited')")
    with psycopg.connect(URL) as conn:
        load_places(conn, transform(src, AREAS["nairobi"], "pf18"), "pf18")


def import_osm(tmp: Path, again: bool):
    from tonightly_ingest import osm
    from tonightly_ingest.areas import AREAS

    def node(nid: int) -> dict:
        return {"type": "node", "id": nid, "lat": VENUE_LAT, "lon": VENUE_LNG,
                "tags": {"amenity": "bar", "name": VENUE, "opening_hours": "Mo-Su 16:00-23:00",
                         "contact:instagram": "zebrawood_terrace", "website": "https://zebrawood.example.com"}}

    doc = {"version": 0.6, "osm3s": {"timestamp_osm_base": "2026-12-01T00:00:00Z"},
           "elements": [node(9180001)] + ([node(9180009)] if again else [])}
    f = tmp / "osm.json"
    f.write_text(json.dumps(doc))
    elements, version = osm.read_elements(f)
    nairobi = AREAS["nairobi"]
    with psycopg.connect(URL) as conn:
        osm.load_osm(conn, list(osm.shape(elements, nairobi, version)), nairobi, version)


def import_fsq(tmp: Path, again: bool):
    from tonightly_ingest import fsq
    from tonightly_ingest.areas import AREAS

    def row(fid: str) -> dict:
        return {"fsq_place_id": fid, "name": VENUE, "latitude": VENUE_LAT, "longitude": VENUE_LNG,
                "address": "9 Zebrawood Road", "locality": "Nairobi", "region": "Nairobi", "postcode": None,
                "country": "KE", "tel": None, "website": "https://zebrawood.example.com", "email": None,
                "instagram": "zebrawood_terrace", "fsq_category_ids": ["4bf58dd8d48988d116941735"],
                "fsq_category_labels": ["Dining and Drinking > Bar > Rooftop Bar"], "date_created": "2015-04-01",
                "date_refreshed": "2026-10-01", "date_closed": None}

    f = tmp / "fsq.ndjson"
    f.write_text("\n".join(json.dumps(r) for r in
                           [row("pf18fsq000000000000001")] + ([row("pf18fsq000000000000009")] if again else [])))
    nairobi = AREAS["nairobi"]
    places, version = fsq.read_file(f, nairobi)
    with psycopg.connect(URL) as conn:
        fsq.load_fsq(conn, places, nairobi, version)


def import_wikidata(tmp: Path, again: bool):
    from tonightly_ingest import wikidata
    from tonightly_ingest.areas import AREAS

    def binding(qid: str) -> dict:
        return {"item": {"type": "uri", "value": f"http://www.wikidata.org/entity/{qid}"},
                "labelEn": {"xml:lang": "en", "type": "literal", "value": VENUE},
                "class": {"type": "uri", "value": "http://www.wikidata.org/entity/Q187456"},
                "coord": {"type": "literal", "value": f"Point({VENUE_LNG} {VENUE_LAT})"},
                "website": {"type": "uri", "value": "https://zebrawood.example.com"}}

    rows = [binding("Q900018001")] + ([binding("Q900018009")] if again else [])
    nairobi = AREAS["nairobi"]
    places = list(wikidata.shape(rows, nairobi, "2026-12-01T00:00:00Z", "pf18"))
    with psycopg.connect(URL) as conn:
        wikidata.load_wikidata(conn, places, nairobi)


def import_vendor(tmp: Path, again: bool):
    from tonightly_vendor import importer

    def rec(vid: str) -> dict:
        return {
            "title": VENUE, "placeId": vid, "categoryName": "Bar", "categories": ["Bar"],
            "address": "9 Zebrawood Road, Nairobi", "city": "Nairobi", "countryCode": "KE",
            "location": {"lat": VENUE_LAT, "lng": VENUE_LNG}, "website": "https://zebrawood.example.com",
            "totalScore": 4.6, "reviewsCount": 80, "permanentlyClosed": False, "temporarilyClosed": False,
            "scrapedAt": "2026-12-01T10:00:00.000Z",
            "url": f"https://www.google.com/maps/place/?q=place_id:{vid}",
            "reviews": [{"name": "Made-up Reviewer", "reviewerId": "pf18-1", "stars": 5,
                         "publishedAtDate": "2026-11-20T18:00:00.000Z",
                         "text": "Made-up pf18 review: the zebrawood terrace has a good view of the city."}],
        }

    f = tmp / "vendor.json"
    f.write_text(json.dumps([rec("ChIJpf18venue00000001")] + ([rec("ChIJpf18venue00000009")] if again else [])))
    rep = importer.run(URL, f, "apify-google-maps")
    assert rep.state == "done", rep.message


def import_own(tmp: Path, again: bool):
    """The founder's own collected files (services/own-import), the real route with its switches."""
    import hashlib

    from tonightly_own import importer, ops
    from tonightly_own.pgstore import PgStore

    key = "own.web.pf18drill"
    with psycopg.connect(URL, autocommit=True) as conn:
        known = one(conn, "select exists (select 1 from sources where key = %s)", key)
    if not known:
        ops.add(URL, key, "web", ["places"], "Web drill")
        ops.switch_on(URL, key, FOUNDER, "pf18 takedown drill, made-up data")
        ops.market(URL, key, "KE", True, FOUNDER, "pf18 takedown drill, made-up data")

    def rec(eid: str) -> dict:
        return {"external_id": eid, "name": VENUE, "lat": VENUE_LAT, "lng": VENUE_LNG, "category_raw": "Bar",
                "address": "9 Zebrawood Road", "locality": "Westlands", "country": "KE",
                "website": "https://zebrawood.example.com", "status": "open", "rating": 4.2, "rating_count": 40,
                "page_url": f"https://maps.example/place/{eid}", "fetched_at": "2026-12-07T19:20:00+03:00"}

    records = [rec("pf18-own-1")] + ([rec("pf18-own-9")] if again else [])
    folder = tmp / ("own-again" if again else "own")
    folder.mkdir()
    data = "".join(json.dumps(r) + "\n" for r in records)
    (folder / "data.jsonl").write_text(data)
    (folder / "manifest.json").write_text(json.dumps({
        "source_key": key, "kind": "places", "format": "own-places-v1", "platform": "web", "market": "KE",
        "collected_from": "2026-12-07", "collected_to": "2026-12-07", "records": len(records),
        "data_sha256": hashlib.sha256(data.encode()).hexdigest(), "tool": "pf18-drill"}))
    store = PgStore(URL)
    try:
        rep = importer.run(store, folder)
    finally:
        store.close()
    assert rep.state == "done", rep.as_dict()


def commons_transport(url, headers, timeout):
    """Wikimedia Commons, made up: two files that name the two venues. Nothing leaves the machine."""
    from tonightly_ingest.commons_fetch import Response

    if url.endswith("/robots.txt"):
        return Response(200, {"content-type": "text/plain"}, b"User-agent: *\nAllow: /w/api.php\n")

    def page(pageid: int, title: str, lat: float, lng: float) -> dict:
        return {"pageid": pageid, "ns": 6, "title": title,
                "imageinfo": [{"width": 2000, "height": 1500, "mime": "image/jpeg",
                               "extmetadata": {"License": {"value": "cc-by-sa-4.0"},
                                               "LicenseShortName": {"value": "CC BY-SA 4.0"}}}],
                "categories": [], "coordinates": [{"lat": lat, "lon": lng, "primary": True}]}

    doc = {"batchcomplete": True, "query": {"pages": [
        page(918001, f"File:{OTHER} {PHOTO_MARK} front.jpg", OTHER_LAT, OTHER_LNG),
        page(918002, f"File:{VENUE} front.jpg", VENUE_LAT, VENUE_LNG),
    ]}}
    return Response(200, {"content-type": "application/json; charset=utf-8"}, json.dumps(doc).encode())


def import_commons():
    from tonightly_ingest import commons
    from tonightly_ingest.areas import AREAS
    from tonightly_ingest.commons_load import PgStore

    with psycopg.connect(URL) as conn:
        store = PgStore(conn)
        store.source(create=True)
        conn.execute("update public.sources set paused = false where key = 'wikimedia_commons'")
        conn.commit()
        rep = commons.run_job(store, CONTACT, AREAS["nairobi"], transport=commons_transport, log=lambda _: None,
                              client_opts={"sleep": lambda _: None})
    assert rep.state == "done", (rep.state, rep.message)


def import_discovery(now: datetime, again: bool):
    """Discovery finds the event (and, on the second run, the venue and the event under new IDs)."""
    from discovery.config import load_city
    from discovery.db import connect_postgres
    from discovery.dedupe import Cluster
    from discovery.models import Decision, Event, Place, SourceLink, SourceType
    from discovery.optout import OptOutList
    from discovery.scoring import Verdict
    from discovery.store import Store
    from discovery.writer import LiveWriter

    start = STATE["start"]

    def link(n: str, slug: str) -> SourceLink:
        return SourceLink("luma:nairobi", SourceType.TICKETING, f"https://lu.ma/{slug}", "public-ical-facts", now, n)

    def event(item_id: str, slug: str) -> Event:
        return Event(id=item_id, title=EVENT, start=start, end=start + timedelta(hours=4),
                     timezone="Africa/Nairobi", category="nightlife", venue_name=OTHER, lat=OTHER_LAT, lng=OTHER_LNG,
                     ticket_url=f"https://tickets.example.com/{EVENT_MARK}", organiser="Quillfeather Collective",
                     sources=[link(slug, slug)], first_seen=now)

    items: list = [event("pf18-evt-1", f"{EVENT_MARK}-1")]
    if again:
        items = [event("pf18-evt-9", f"{EVENT_MARK}-9"),
                 Place(id="pf18-place-9", name=VENUE, category="drinks", lat=VENUE_LAT, lng=VENUE_LNG,
                       sources=[link("pf18-z9", f"{VENUE_MARK}-9")], first_seen=now)]
    store = Store(conn=connect_postgres(URL))
    try:
        writer = LiveWriter(store, load_city("nairobi", DISCOVERY_CONFIG))
        writer.ensure_sources(now)
        for item in items:
            store.save(Cluster(item, [item]), Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, None)
        optout = OptOutList()
        writer.load_optouts(optout)
        rep = writer.sync(now, optout)
    finally:
        store.close()
    assert not rep.errors, rep.errors
    return rep


def read_the_feed_again(now: datetime) -> str:
    """The nightly read of the page the event was found on. It still lists the event, with one that stays."""
    from discovery.config import load_city
    from discovery.db import connect_postgres
    from discovery.fetch import PoliteFetcher, Response
    from discovery.models import ItemKind, RawItem, SourceType
    from discovery.normalise import normalise
    from discovery.pages import PageStates
    from discovery.store import Store

    city = load_city("nairobi", DISCOVERY_CONFIG)
    url = "https://feed.example.com/drill.ics"

    def raw(uid: str, title: str) -> RawItem:
        return RawItem("luma:nairobi", SourceType.TICKETING, url, "public-ical-facts", now, ItemKind.EVENT,
                       {"title": title, "start": STATE["start"], "venue_name": OTHER}, {}, set(), uid)

    items = [raw("gone", EVENT), raw("stays", "Drill feed event that stays")]
    body = "BEGIN:VCALENDAR\n" + "".join(f"SUMMARY:{i.fields['title']}\n" for i in items) + "END:VCALENDAR\n"

    def transport(url, headers, timeout):
        return Response(url=url, status=404 if url.endswith("robots.txt") else 200, text="" if url.endswith("robots.txt") else body,
                        final_url=url)

    store = Store(conn=connect_postgres(URL))
    try:
        fetcher = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda _: None, cache=False)
        PageStates(store).read(fetcher, "luma:nairobi", url, lambda _: items, now, city=city)
        store.db.commit()
    finally:
        store.close()
    return normalise(items[0], city).id


def import_all(tmp: Path, now: datetime, again: bool):
    import_overture(tmp, again)
    import_osm(tmp, again)
    import_fsq(tmp, again)
    import_wikidata(tmp, again)
    import_vendor(tmp, again)
    import_own(tmp, again)
    import_commons()
    return import_discovery(now, again)


# ------------------------------------------------------------------------------------------- the sweep
TEXT_TYPES = ("text", "varchar", "bpchar", "citext", "json", "jsonb", "_text", "_varchar", "tsvector")


def traces(conn, pattern: str) -> dict[str, int]:
    """{schema.table.column: rows} for every text-like column of our schemas that matches the pattern."""
    cols = conn.execute(
        """select n.nspname, c.relname, a.attname
             from pg_class c
             join pg_namespace n on n.oid = c.relnamespace
             join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
             join pg_type t on t.oid = a.atttypid
            where n.nspname in ('public', 'ranking', 'private') and c.relkind in ('r', 'p', 'm')
              and not c.relispartition and t.typname = any(%s)
            order by 1, 2, 3""", (list(TEXT_TYPES),)).fetchall()
    tables: dict[tuple[str, str], list[str]] = {}
    for schema, table, column in cols:
        tables.setdefault((schema, table), []).append(column)
    found: dict[str, int] = {}
    for (schema, table), names in tables.items():
        counts = ", ".join(f'count(*) filter (where "{c}"::text ~* %(p)s)' for c in names)
        row = conn.execute(f'select {counts} from "{schema}"."{table}"', {"p": pattern}).fetchone()
        found.update({f"{schema}.{table}.{c}": n for c, n in zip(names, row, strict=True) if n})
    return found


# What may still hold a trace after the takedown, and why. Anything else is a leak.
KEPT = {
    # The removed listing's own bare row: its name, its point and the outside IDs stay so that no import can
    # add it again as new. No list, page or search shows a removed row (the other checks prove it).
    "public.places.name": "bare removed row",
    "public.places.search_text": "bare removed row (the name as search words; search skips removed rows)",
    "public.events.title": "bare removed row",
    "public.events.search_text": "bare removed row",
    # Records of the takedown itself and of who did what. Staff only.
    "public.source_optouts.pattern": "the opt-out that stops the next import (the Commons file page)",
    "public.discovery_optouts.value": "the same opt-out, in the list discovery reads",
    # The delete queue names each file until the worker deletes it (paths only, staff only).
    "public.storage_deletions.path": "the delete queue",
    # NOT CLEARED, open for Nilay: the table is append-only (docs/runbooks/takedown-drill.md, known gaps).
    # Delete this line when a removal clears it.
    "public.venue_changes.evidence": "open question for Nilay",
    # A person's own words and own photo, in their own Take. Not listed under a removed place (API check).
    "public.take_media.storage_path": "the author's own Take photo",
    "public.takes.body": "the author's own Take",
}


def leaks(conn) -> dict[str, int]:
    return {k: v for k, v in traces(conn, MARKS).items() if k not in KEPT}


# ------------------------------------------------------------------------------------------- 1. seed


def seed_by_hand(c, place: str, other: str, event: str):
    """What people and jobs write beside the importers: one row in every store that can hold something."""
    c.execute("""insert into auth.users (id, email) values (%s, 'pf18-diner@example.test') on conflict do nothing""", (DINER,))
    c.execute("""insert into users (id, handle, first_name, city_id)
                 values (%s, 'pf18_diner', 'Drill Diner', (select id from cities where slug = 'nairobi'))
                 on conflict do nothing""", (DINER,))

    # Menu (twice, so it has a history), tags, kind words and a deal.
    menu = one(c, """insert into menus (place_id, source, fetched_at, page_hash)
                     values (%s, 'venue_site', now(), 'zebrawood-menu-v1') returning id""", place)
    c.execute("insert into menu_items (menu_id, name, section) values (%s, 'Zebrawood Fizz', 'Drinks')", (menu,))
    c.execute("update menus set page_hash = 'zebrawood-menu-v2' where id = %s", (menu,))
    c.execute("""insert into place_tags (place_id, tag_id, origin)
                 values (%s, (select id from tags order by id limit 1), 'venue')""", (place,))
    c.execute("""insert into place_kinds (place_id, state, kind, method, source_words)
                 values (%s, 'sorted', 'bar', 'person', array['zebrawood lounge'])
                 on conflict (place_id) do update set source_words = excluded.source_words""", (place,))
    # Two deals: one from an outside source (deleted on removal) and one staff typed in (kept, marked removed).
    c.execute("""insert into deals (place_id, title, terms, source_id)
                 values (%s, 'Zebrawood happy hour', 'Made-up terms at the zebrawood bar.',
                         (select id from sources where key = 'osm'))""", (place,))
    c.execute("""insert into deals (place_id, title, terms, source_id)
                 values (%s, 'Drill staff deal', 'Made-up terms.', (select id from sources where key = 'staff'))""", (place,))

    # A dated venue change with its evidence. A removal does not clear it: see KEPT.
    c.execute("""insert into venue_changes (place_id, type, evidence)
                 values (%s, 'new_menu', '{"note": "zebrawood menu seen"}')""", (place,))

    # A public submission about each listing.
    c.execute("""insert into place_submissions (submitter_id, channel, payload, extracted, place_id, status)
                 values (%s, 'app', '{"name": "Zebrawood Terrace"}', '{"note": "zebrawood"}', %s, 'accepted')""",
              (DINER, place))
    c.execute("""insert into event_submissions (submitter_id, channel, payload, poster_path, extracted, event_id, status,
                                                event_name, organiser, venue_name, details, ticket_link)
                 values (%s, 'app', '{"title": "Quillfeather Night"}', 'pf18/quillfeather-poster.jpg',
                         '{"title": "Quillfeather Night"}', %s, 'accepted', 'Quillfeather Night', 'Quillfeather Collective',
                         'Marulawood Cafe', 'A quillfeather evening.', 'https://tickets.example.com/quillfeather')""",
              (DINER, event))

    # Takes with photos: one about the removed venue (with the place page's copy), one about the open venue.
    for where, mark in ((place, VENUE_MARK), (other, PHOTO_MARK)):
        take = one(c, """insert into takes (place_id, author_id, overall, body, visited_on, status)
                         values (%s, %s, 4, %s, current_date, 'live') returning id""",
                   where, DINER, f"Made-up drill Take about {mark}.")
        media = str(one(c, """insert into take_media (take_id, storage_path, share_consent, share_consent_at)
                              values (%s, %s, true, now()) returning id""", take, f"{DINER}/{mark}-take.jpg"))
        c.execute("update take_media set place_copy_path = %s where id = %s", (f"{where}/{media}.jpg", media))
        STATE[f"media:{mark}"] = media

    # A photo each venue uploaded itself.
    for where, mark in ((place, VENUE_MARK), (other, PHOTO_MARK)):
        STATE[f"upload:{mark}"] = str(one(c, """insert into place_photos (place_id, storage_path, origin, uploaded_by,
                credit, licence, consent_kind, consent_at, consent_by, content_type)
            values (%s, %s, 'venue', %s, %s, 'venue_permission', 'venue_upload', now(), %s, 'image/jpeg') returning id""",
            where, f"venue/{where}/{mark}.jpg", FOUNDER, f"Photo: {mark}", FOUNDER))

    # The pages discovery cached from the event's source, and what it read from them.
    page = one(c, "select url from discovery_item_sources where item_id = 'pf18-evt-1' limit 1")
    c.execute("""insert into discovery_page_state (url_hash, url, source_id, content_hash, body, items, checked_at, changed_at)
                 values ('pf18', %s, 'luma:nairobi', 'pf18', 'Quillfeather Night', '[{"title": "Quillfeather Night"}]', now(), now())""",
              (page,))
    c.execute("""insert into discovery_extractions (key, source_id, url, input, result)
                 values ('pf18', 'luma:nairobi', %s, '{"text": "Quillfeather Night"}', '{"title": "Quillfeather Night"}')""",
              (page,))

    # Lists, caches and counts. Saves and visits are the person's own rows: they stay, and show nothing.
    c.execute("insert into saves (user_id, place_id) values (%s, %s) on conflict do nothing", (DINER, place))
    c.execute("""insert into curated_collections (city_id, occasion, title, items, published)
                 values ((select id from cities where slug = 'nairobi'), 'date_night', 'pf18 drill list', %s::jsonb, true)""",
              (json.dumps([{"place_id": place}, {"event_id": event}]),))
    c.execute("insert into answer_cache (key, result_ids, expires_at) values ('pf18:tonight', %s, now() + interval '1 day')",
              ([place, event],))
    c.execute("select ranking.refresh_places(array[%s, %s]::uuid[])", (place, other))
    c.execute("select ranking.refresh_events(array[%s]::uuid[])", (event,))

    seed_derived(c, place, event)
    # A series made from the event, and an open review question about its sighting.
    series = one(c, """insert into event_series (city_id, title, organiser_name, made_by_discovery)
                       values ((select id from cities where slug = 'nairobi'), 'Quillfeather Night',
                               'Quillfeather Collective', true) returning id""")
    c.execute("update events set series_id = %s where id = %s", (series, event))
    c.execute("""insert into discovery_queue (item_id, reasons, confidence, due_by)
                 values ('pf18-evt-1', '["quillfeather: check the time"]', 0.5, now() + interval '1 day')""")


#: What later jobs keep about one listing: caches of outside counts, evidence, picks, series. None is public
#: for a removed listing; each is still a copy, so each must be empty afterwards.
DERIVED = {
    "public.good_for_evidence": "item_id::text = %s",
    "public.good_for_levels": "item_id::text = %s",
    "ranking.youtube_counts": "item_id::text = %s",
    "ranking.wikipedia_article_links": "coalesce(place_id, event_id)::text = %s",
    "public.reddit_mention_counts": "item_id in (select id from discovery_items where listing_id::text = %s)",
    "public.editorial_picks": "place_id::text = %s",
    "public.event_sessions": "event_id::text = %s",
}


def derived_rows(c, place: str, event: str) -> dict[str, int]:
    out = {}
    for table, where in DERIVED.items():
        ids = [place] if table == "public.editorial_picks" else [event] if table == "public.event_sessions" else [place, event]
        out[table] = sum(one(c, f"select count(*) from {table} where {where}", i) for i in ids)
    return out


def seed_derived(c, place: str, event: str):
    """The loaders that run beside the importers. Run again after the takedown: nothing may be taken in."""
    source = one(c, """insert into sources (key, name, type, licence_class)
                       select 'pf18-drill', 'Drill made-up source', type, licence_class from sources where key = 'staff'
                       on conflict (key) do update set name = excluded.name returning id""")
    tag = one(c, "select key from good_for_tags where enabled order by key limit 1")
    for kind, item, mark, name in (("place", place, VENUE_MARK, VENUE), ("event", event, EVENT_MARK, EVENT)):
        c.execute("""insert into good_for_evidence (kind, item_id, tag_key, family, direction, weight, voice_fp, source_id,
                                                    link, observed_at)
                     values (%s, %s, %s, 7, 'for', 1, repeat('a', 32), %s, %s, now()) on conflict do nothing""",
                  (kind, item, tag, source, f"https://example.com/{mark}-night-out"))
        c.execute("""insert into good_for_levels (kind, item_id, tag_key, level, state)
                     values (%s, %s, %s, 'likely', 'shown') on conflict do nothing""", (kind, item, tag))
        c.execute("""insert into ranking.youtube_counts (kind, item_id, day, source_id, video_count, view_total, query,
                                                         api_method, fetched_at, expires_at)
                     values (%s, %s, current_date, %s, 1, 10, %s, 'search.list', now(), now() + interval '1 day')
                     on conflict do nothing""", (kind, item, source, f"{name} Nairobi"))
        # The Wikipedia loader's own guard refuses out loud once the listing is removed.
        with suppress(psycopg.errors.RaiseException), c.transaction():
            c.execute("""insert into ranking.wikipedia_article_links (kind, place_id, event_id, lang, title, page_id, how,
                                                                      distance_m, source_id, fetched_at)
                         values (%s, %s, %s, 'en', %s, 1, 'geo+name', 5, %s, now()) on conflict do nothing""",
                      (kind, item if kind == "place" else None, item if kind == "event" else None, name, source))
        c.execute("""insert into reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day,
                                                        mentions, endpoint, licence_class, fetched_at)
                     select 'luma:nairobi', %s, %s, id, 'nairobi', current_date, 2, '/r/nairobi/new', 'public_page', now()
                       from discovery_items where listing_id = %s limit 1
                     on conflict do nothing""", (source, kind, item))
    c.execute("""insert into event_sessions (event_id, starts_at, title)
                 select id, starts_at, 'Quillfeather first set' from events where id = %s""", (event,))
    c.execute("""insert into editorial_picks (area_id, month, place_id, reason, position)
                 select area_id, date_trunc('month', now())::date, id, 'The zebrawood bar is worth a visit.', 7
                   from places where id = %s and listing_status = 'live' and area_id is not null
                    and not exists (select 1 from editorial_picks where place_id = places.id)""", (place,))


def searched(c, words: str, lat: float, lng: float) -> list[str]:
    rows = c.execute("select id from ranking.search(null, %s::jsonb)",
                     (json.dumps({"q": words, "lat": lat, "lng": lng, "limit": 50}),)).fetchall()
    return [str(r[0]) for r in rows]


def test_seed_one_item_in_every_store(db, tmp_path_factory):
    now = datetime.now(UTC)
    STATE["start"] = (now + timedelta(days=3)).replace(hour=17, minute=0, second=0, microsecond=0)
    db.execute("insert into auth.users (id, email) values (%s, 'pf18-founder@example.test') on conflict do nothing", (FOUNDER,))
    db.execute("""insert into users (id, handle, first_name, city_id)
                  values (%s, 'pf18_founder', 'Drill Founder', (select id from cities where slug = 'nairobi'))
                  on conflict do nothing""", (FOUNDER,))
    db.execute("insert into staff_roles (user_id, role) values (%s, 'founder') on conflict do nothing", (FOUNDER,))
    # The switches a real run needs, on in this throwaway database only.
    db.execute("update app_config set value = 'true' where key = 'vendor_sources'")
    db.execute("""insert into app_config (scope, key, value) values ('country:KE', 'vendor_review_text', 'true')
                  on conflict (scope, key) do update set value = excluded.value""")
    db.execute("update sources set paused = false where key in ('osm', 'overture', 'fsq', 'wikidata')")

    tmp = tmp_path_factory.mktemp("pf18")
    import_all(tmp, now, again=False)

    place = str(one(db, "select id from places where name = %s", VENUE))
    other = str(one(db, "select id from places where name = %s", OTHER))
    db.execute("update places set city_id = coalesce(city_id, (select id from cities where slug = 'nairobi')) where id in (%s, %s)",
               (place, other))
    event = str(one(db, "select listing_id from discovery_items where id = 'pf18-evt-1' and listing_table = 'events'"))
    STATE.update(place=place, other=other, event=event)
    seed_by_hand(db, place, other, event)
    for mark, where in ((PHOTO_MARK, other), (VENUE_MARK, place)):
        STATE[f"commons:{mark}"] = str(one(db, """select p.id from place_photos p join sources s on s.id = p.source_id
                                                  where p.place_id = %s and s.key = 'wikimedia_commons'""", where))

    # Every importer reached the venue, so "gone" later means something.
    sources = {r[0] for r in db.execute("select distinct source from place_sources where place_id = %s", (place,)).fetchall()}
    values = {r[0] for r in db.execute("""select distinct s.key from place_field_values v join sources s on s.id = v.source_id
                                           where v.place_id = %s""", (place,)).fetchall()}
    rated = {r[0] for r in db.execute("""select s.key from place_ratings_external r join sources s on s.id = r.source_id
                                          where r.place_id = %s""", (place,)).fetchall()}
    seen = sources | values | rated
    for key in ("overture", "osm", "fsq", "wikidata", "wikimedia_commons", "vendor", "own.web.pf18drill"):
        assert any(s.startswith(key) for s in seen), f"{key} did not load the venue: {sorted(seen)}"
    before = traces(db, MARKS)
    for store in ("public.place_review_excerpts.body", "public.menus.page_hash", "public.menu_items.name",
                  "public.menus_history.row_data", "public.place_kinds.source_words", "public.deals.title",
                  "public.place_submissions.payload", "public.event_submissions.payload", "public.venue_changes.evidence",
                  "public.take_media.storage_path", "public.place_photos.storage_path",
                  "public.place_photos.outside_url", "public.discovery_items.payload", "public.discovery_item_sources.url",
                  "public.discovery_page_state.url", "public.discovery_extractions.result", "ranking.place_docs.name_norm",
                  "ranking.event_docs.name_norm"):
        assert store in before, f"the seed did not reach {store}: {sorted(before)}"
    derived = derived_rows(db, place, event)
    assert all(derived.values()), f"the seed left a cache empty: {derived}"
    assert place in searched(db, VENUE, VENUE_LAT, VENUE_LNG)
    assert event in searched(db, EVENT, OTHER_LAT, OTHER_LNG)


# ------------------------------------------------------------------------------------------- 2. one request


def test_one_request_takes_everything_down(db):
    place, event = STATE["place"], STATE["event"]
    photos = [STATE[f"upload:{PHOTO_MARK}"], STATE[f"commons:{PHOTO_MARK}"], STATE[f"media:{PHOTO_MARK}"]]
    req = str(one(db, """insert into takedown_requests (channel, scope, targets) values ('email', 'venue', '[]'::jsonb)
                          returning id"""))
    STATE["request"] = req
    db.execute("select private.admin_takedown_targets(%s, %s, %s::jsonb)", (FOUNDER, req, json.dumps(
        [{"table": "places", "id": place}, {"table": "events", "id": event}] + [f"item:photo:{p}" for p in photos])))
    db.execute("select private.admin_takedown_act(%s, %s, 'hide')", (FOUNDER, req))
    db.execute("select private.admin_takedown_act(%s, %s, 'remove', 'made-up drill: removal asked for')", (FOUNDER, req))
    assert one(db, "select state from takedown_requests where id = %s", req) == "hidden", "photos are still to do"
    for p in photos:
        db.execute("select private.admin_takedown_item(%s, %s, 'photo', %s)", (FOUNDER, req, p))
    state, due, hidden = one(db, "select state, due_at, hidden_at from takedown_requests where id = %s", req)
    assert state == "removed" and hidden <= due, "closed inside the 24-hour clock"
    db.execute("select ranking.refresh_dirty()")   # the worker's every-minute job


def test_the_caches_and_picks_are_empty(db):
    assert not {t: n for t, n in derived_rows(db, STATE["place"], STATE["event"]).items() if n}
    assert not one(db, "select exists (select 1 from events where id = %s and series_id is not null)", STATE["event"])


def test_files_are_queued_for_deletion(db):
    queued = {r[0] for r in db.execute("select path from storage_deletions").fetchall()}
    # The Take photo at the open venue was named; the one at the removed venue keeps its Take (the author's)
    # and loses the place page's copy.
    for path in (f"{DINER}/{PHOTO_MARK}-take.jpg", f"{STATE['other']}/{STATE['media:' + PHOTO_MARK]}.jpg",
                 f"venue/{STATE['other']}/{PHOTO_MARK}.jpg", f"venue/{STATE['place']}/{VENUE_MARK}.jpg",
                 f"{STATE['place']}/{STATE['media:' + VENUE_MARK]}.jpg", "pf18/quillfeather-poster.jpg"):
        assert path in queued, f"{path} is not queued for deletion: {sorted(queued)}"


def test_nothing_is_found_after_the_takedown(db):
    found = leaks(db)
    assert not found, f"still held after the takedown: {found}"


# ------------------------------------------------------------------------------------------- 3. import again


def test_a_later_loader_takes_nothing_in(db):
    seed_derived(db, STATE["place"], STATE["event"])
    assert not {t: n for t, n in derived_rows(db, STATE["place"], STATE["event"]).items() if n}


def test_import_everything_again(db, tmp_path_factory):
    rep = import_all(tmp_path_factory.mktemp("pf18-again"), datetime.now(UTC) + timedelta(hours=2), again=True)
    refused = dict(rep.refused)
    assert "pf18-place-9" in refused, f"the venue under a new ID was not refused: {rep}"
    assert "pf18-evt-9" in refused, f"the event under a new ID was not refused: {rep}"
    db.execute("select ranking.refresh_dirty()")


def test_the_next_read_of_the_feed_keeps_nothing_of_the_event(db):
    now = datetime.now(UTC)
    # The feed's own ID for the event is one we took down (the last run found it and emptied our copy).
    item = read_the_feed_again(now)
    db.execute("delete from discovery_page_state where url = 'https://feed.example.com/drill.ics'")
    db.execute("""insert into discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen,
                                              last_checked, updated_at)
                  values (%s, 'event', '', 'nightlife', 'scheduled', 0.9, 'publish', 'taken_down', '{}', now(), now(), now())""", (item,))
    assert read_the_feed_again(now) == item
    items, body = one(db, "select items, body from discovery_page_state where url = 'https://feed.example.com/drill.ics'")
    assert [i["fields"]["title"] for i in items] == ["Drill feed event that stays"] and body is None


def test_listings_removed_before_the_migration_are_cleared_once(db):
    """What an older removal left behind: put back with the triggers off, then the migration's one-time pass."""
    place, event = STATE["place"], STATE["event"]
    with db.transaction():
        db.execute("set local session_replication_role = replica")
        menu = one(db, """insert into menus (place_id, source, fetched_at, page_hash)
                           values (%s, 'venue_site', now(), 'zebrawood-menu-old') returning id""", place)
        db.execute("insert into menu_items (menu_id, name, section) values (%s, 'Zebrawood Fizz', 'Drinks')", (menu,))
        db.execute("""insert into place_kinds (place_id, state, kind, method, source_words)
                      values (%s, 'sorted', 'bar', 'person', array['zebrawood lounge'])""", (place,))
        db.execute("update place_submissions set payload = '{\"name\": \"Zebrawood Terrace\"}' where place_id = %s", (place,))
        series = one(db, """insert into event_series (city_id, title, organiser_name, made_by_discovery)
                             values ((select id from cities where slug = 'nairobi'), 'Quillfeather Night', 'Quillfeather', true)
                             returning id""")
        db.execute("update events set series_id = %s where id = %s", (series, event))
        db.execute("update event_submissions set details = 'A quillfeather evening.' where event_id = %s", (event,))
        db.execute("""insert into discovery_page_state (url_hash, url, source_id, content_hash, etag, body, items, parser_version,
                                                         checked_at, changed_at)
                      values ('pf18-old', 'https://old.example.com/feed', 'luma:nairobi', 'x', 'x', 'Quillfeather Night',
                              '[{"fields": {"title": "Quillfeather Night"}}]', 'refused', now(), now())""")
        db.execute("""insert into discovery_extractions (key, source_id, url, input, result)
                      values ('pf18-old', 'luma:nairobi', 'https://old.example.com/page', '{"text": "x"}',
                              '{"events": [{"title": "Quillfeather Night"}]}')""")
        seed_derived(db, place, event)
    left = leaks(db)
    for store in ("public.menus.page_hash", "public.menu_items.name", "public.place_kinds.source_words",
                  "public.place_submissions.payload", "public.event_series.title", "public.event_submissions.details",
                  "public.event_sessions.title", "public.discovery_page_state.items", "public.discovery_extractions.result"):
        assert store in left, f"the old leftovers do not reach {store}: {sorted(left)}"
    others = one(db, "select count(*) from menus where place_id <> %s", place)
    assert one(db, "select private.pf18_clear_removed()") >= 2
    assert not leaks(db)
    assert not {t: n for t, n in derived_rows(db, place, event).items() if n and t != "public.editorial_picks"}
    assert one(db, "select count(*) from menus where place_id <> %s", place) == others
    # A site that refused us stays refused: its row is emptied, not deleted.
    assert one(db, "select parser_version from discovery_page_state where url_hash = 'pf18-old'") == "refused"


def test_nothing_is_found_after_the_import(db):
    found = leaks(db)
    assert not found, f"the import brought back: {found}"


def test_the_removed_rows_are_bare_and_no_new_one_exists(db):
    assert [r[0:2] for r in db.execute("select id::text, listing_status from places where name ~* %s", (VENUE_MARK,)).fetchall()] \
        == [(STATE["place"], "removed")]
    assert db.execute("select id::text, listing_status from events where title ~* %s", (EVENT_MARK,)).fetchall() \
        == [(STATE["event"], "removed")]
    assert one(db, """select num_nonnulls(address, phone, website, instagram, hours, description) = 0
                        from places where id = %s""", STATE["place"])
    # Title, time and venue stay: they are what the next import is matched against.
    assert one(db, """select num_nonnulls(description, ticket_url, organiser_name, affiliate_tag, price_from_minor) = 0
                        from events where id = %s""", STATE["event"])


def test_no_search_and_no_feed_shows_them(db):
    assert STATE["place"] not in searched(db, VENUE, VENUE_LAT, VENUE_LNG)
    assert STATE["event"] not in searched(db, EVENT, OTHER_LAT, OTHER_LNG)
    assert STATE["other"] in searched(db, OTHER, OTHER_LAT, OTHER_LNG), "the venue that stays open is still found"
    assert not one(db, "select exists (select 1 from answer_cache where key = 'pf18:tonight')")


def test_the_staff_deal_is_marked_removed(db):
    assert [tuple(r) for r in db.execute("select title, listing_status from deals where place_id = %s",
                                         (STATE["place"],)).fetchall()] == [("Drill staff deal", "removed")]


def test_every_kept_entry_is_still_needed(db):
    # A KEPT line that matches nothing would hide a later leak in that column.
    unused = sorted(set(KEPT) - set(traces(db, MARKS)))
    assert not unused, f"remove these from KEPT: {unused}"


def test_the_three_photos_stay_down(db):
    assert not one(db, """select exists (select 1 from place_photos where place_id = %s and removed_at is null)""",
                   STATE["other"])
    assert not one(db, "select exists (select 1 from take_media where id = %s)", STATE[f"media:{PHOTO_MARK}"])
    assert one(db, "select count(*) from private.photo_takedown_blocks where takedown_request_id = %s",
               STATE["request"]) == 3
    assert one(db, "select state from takedown_requests where id = %s", STATE["request"]) == "removed"
