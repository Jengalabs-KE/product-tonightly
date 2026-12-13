"""Things to do from the map sample. Database tests run in a transaction that is rolled back."""

from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import activities, cli, osm, switch
from tonightly_ingest.areas import AREAS
from tonightly_ingest.categories import (
    ACTIVITY_KINDS,
    ACTIVITY_SPORT_BASES,
    ACTIVITY_SPORT_TAGS,
    ACTIVITY_TAGS,
)
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import PlaceRow

NAIROBI = AREAS["nairobi"]
FIXTURE = Path(__file__).parent / "fixtures" / "osm_activities_sample.json"
VERSION = "2026-12-01T00:00:00Z"
LATER = "2026-12-08T00:00:00Z"
CREDIT = "© OpenStreetMap contributors (ODbL 1.0)"
REACHED = {
    "outdoors", "wildlife", "sights_and_culture", "active_and_sport", "games_and_fun", "wellness",
    "family_and_kids", "shows_and_screens", "classes_and_making", "views_and_sundowners",
}


def sample():
    elements, version = osm.read_elements(FIXTURE)
    return list(osm.shape(elements, NAIROBI, version, table=activities.DOWNLOAD_TAGS))


def one(osm_id):
    return [p for p in sample() if p.osm_id == osm_id]


def load(conn, places=None, version=VERSION):
    return activities.load_activities(conn, sample() if places is None else places, NAIROBI, version)


def row(cur, title):
    cur.execute(
        "SELECT kind, day_parts, place_id::text, open_rule, listing_status, review_reason "
        "FROM activities WHERE title = %s", (title,))
    return cur.fetchone()


def count(cur, title):
    cur.execute("SELECT count(*) FROM activities WHERE title = %s", (title,))
    return cur.fetchone()[0]


# The tag map -------------------------------------------------------------------------------------

TABLE = [
    ("leisure=park", "outdoors"),
    ("leisure=garden", "outdoors"),
    ("leisure=nature_reserve", "outdoors"),
    ("tourism=zoo", "wildlife"),
    ("tourism=aquarium", "wildlife"),
    ("tourism=museum", "sights_and_culture"),
    ("tourism=gallery", "sights_and_culture"),
    ("tourism=attraction", "sights_and_culture"),
    ("amenity=arts_centre", "sights_and_culture"),
    ("amenity=marketplace", "sights_and_culture"),
    ("leisure=sports_centre", "active_and_sport"),
    ("leisure=fitness_centre", "active_and_sport"),
    ("leisure=golf_course", "active_and_sport"),
    ("leisure=ice_rink", "active_and_sport"),
    ("leisure=amusement_arcade", "games_and_fun"),
    ("leisure=bowling_alley", "games_and_fun"),
    ("leisure=escape_game", "games_and_fun"),
    ("leisure=miniature_golf", "games_and_fun"),
    ("leisure=dance", "games_and_fun"),
    ("amenity=karaoke_box", "games_and_fun"),
    ("leisure=spa", "wellness"),
    ("leisure=sauna", "wellness"),
    ("leisure=playground", "family_and_kids"),
    ("leisure=water_park", "family_and_kids"),
    ("leisure=trampoline_park", "family_and_kids"),
    ("tourism=theme_park", "family_and_kids"),
    ("amenity=cinema", "shows_and_screens"),
    ("amenity=theatre", "shows_and_screens"),
    ("amenity=music_venue", "shows_and_screens"),
    ("amenity=dancing_school", "classes_and_making"),
    ("amenity=cooking_school", "classes_and_making"),
    ("tourism=viewpoint", "views_and_sundowners"),
]
SPORT_TABLE = [
    ("sport=yoga", "wellness"),
    ("sport=10pin", "games_and_fun"),
    ("sport=billiards", "games_and_fun"),
    ("sport=paintball", "games_and_fun"),
    ("sport=laser_tag", "games_and_fun"),
    ("sport=swimming", "active_and_sport"),
    ("sport=climbing", "active_and_sport"),
    ("sport=karting", "active_and_sport"),
    ("sport=equestrian", "active_and_sport"),
]


def test_the_table_covers_the_whole_tag_map():
    assert {t for t, _ in TABLE} == set(ACTIVITY_TAGS)
    assert {t for t, _ in SPORT_TABLE} == set(ACTIVITY_SPORT_TAGS)


@pytest.mark.parametrize(("tag", "kind"), TABLE, ids=[t for t, _ in TABLE])
def test_each_tag_maps_to_one_kind(tag, kind):
    key, value = tag.split("=")
    assert value in activities.DOWNLOAD_TAGS[key]  # the download asks for it
    assert f'["{key}"~' in osm.overpass_query(NAIROBI, table=activities.DOWNLOAD_TAGS)
    hit = activities.classify({key: value})
    assert (hit.tag, hit.kind, hit.closed) == (tag, kind, False)
    assert kind in ACTIVITY_KINDS


@pytest.mark.parametrize(("tag", "kind"), SPORT_TABLE, ids=[t for t, _ in SPORT_TABLE])
def test_a_sport_tag_refines_a_sports_centre_or_gym_only(tag, kind):
    sport = tag.split("=")[1]
    for base in ACTIVITY_SPORT_BASES:
        key, value = base.split("=")
        hit = activities.classify({key: value, "sport": f"unknown_game;{sport}"})
        assert (hit.tag, hit.kind) == (tag, kind)
    assert activities.classify({"leisure": "park", "sport": sport}).kind == "outdoors"
    assert activities.classify({"sport": sport}) is None


@pytest.mark.parametrize(("tags", "name"), [
    ({"leisure": "playground", "amenity": "school"}, "Fixture Hope Centre"),
    ({"leisure": "playground", "education:type": "primary"}, "Fixture Hope Centre"),
    ({"leisure": "playground"}, "Fixture Primary School"),
    ({"amenity": "cinema"}, "Fixture Video Show"),
    ({"amenity": "cinema", "shop": "video"}, "Fixture Corner"),
    ({"amenity": "theatre"}, "Fixture Lecture Theatre 1"),
    ({"amenity": "theatre"}, "Fixture Photo Studio"),
    ({"leisure": "park"}, "Fixture Lion"),
    ({"leisure": "park"}, "Fixture Car Park"),
    ({"leisure": "garden"}, "Fixture Vegetable Garden"),
    ({"leisure": "garden", "watsan:urban_agriculture": "yes"}, "Fixture Green Garden"),
    ({"leisure": "garden"}, "Fixture's Garden"),
    ({"amenity": "marketplace"}, "Fixture Light Pole"),
])
def test_a_tagged_record_that_is_not_a_thing_to_do_is_left_out(tags, name):
    hit = activities.classify(tags)
    assert hit is not None and activities.not_for_the_public(tags, name, hit)


@pytest.mark.parametrize(("tags", "name"), [
    ({"leisure": "playground"}, "Fixture Playground"),
    ({"amenity": "cinema"}, "Fixture Cinemas"),
    ({"amenity": "theatre"}, "Fixture National Theatre"),
    ({"leisure": "park"}, "Fixture City Park"),
    ({"leisure": "park", "wikidata": "Q1"}, "Fixture Hill"),
    ({"leisure": "garden"}, "Fixture Botanic Gardens"),
    ({"amenity": "marketplace"}, "Fixture Soko"),
    ({"amenity": "dancing_school"}, "Fixture Dance School"),
])
def test_a_real_thing_to_do_passes_the_name_rules(tags, name):
    assert not activities.not_for_the_public(tags, name, activities.classify(tags))


def test_places_to_eat_or_stay_are_not_things_to_do():
    for tags in ({"amenity": "restaurant"}, {"amenity": "bar"}, {"amenity": "nightclub"}, {"tourism": "hotel"},
                 {"shop": "hardware"}):
        assert activities.classify(tags) is None
    # A live tag that is not an activity does not hide an activity tag on the same record.
    assert activities.classify({"amenity": "cafe", "tourism": "museum"}).kind == "sights_and_culture"
    assert activities.classify({"disused:leisure": "bowling_alley"}).closed is True


def test_select_leaves_out_private_places_and_counts_a_venue_drawn_twice_once():
    found = activities.select(sample())
    assert "Fixture Private Garden" not in {a.title for a in found}
    kept, dropped = activities.drop_twins(found, set())
    parks = [a.place.osm_id for a in kept if a.title == "Fixture Central Park"]
    assert (parks, dropped) == (["way/5001"], 1)  # the one with opening hours
    # The one already in the database stays the one.
    node = activities.activity_id("node/5002")
    kept, _ = activities.drop_twins(found, {node})
    assert [a.place.osm_id for a in kept if a.title == "Fixture Central Park"] == ["node/5002"]


def test_a_closed_record_is_not_the_twin_of_an_open_one():
    [park] = one("node/5002")
    shut = replace(park, osm_id="node/5000", raw_facts={**park.raw_facts, "tags": {"disused:leisure": "park"}})
    kept, dropped = activities.drop_twins(activities.select([shut, park]), set())
    assert ([a.place.osm_id for a in kept], dropped) == (["node/5000", "node/5002"], 0)


def test_the_kinds_are_the_database_ten(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("SELECT value FROM app_config WHERE key = 'activities.kinds'")
        assert tuple(cur.fetchone()[0]) == ACTIVITY_KINDS


# Loading -----------------------------------------------------------------------------------------


def test_sample_gives_every_kind_the_download_reaches_with_the_openstreetmap_credit(db_conn):
    assert set(ACTIVITY_TAGS.values()) == REACHED
    report = load(db_conn)
    assert (report.read, report.created, report.twins, report.closed, report.no_area) == (17, 14, 1, 1, 1)
    with db_conn.cursor() as cur:
        cur.execute("SELECT DISTINCT kind FROM activities WHERE listing_status = 'live'")
        assert {r[0] for r in cur.fetchall()} == REACHED

        # Every row has its credit: a link to its map page under the "osm" source, and no value
        # from anywhere else.
        cur.execute(
            "SELECT count(*) FROM activities a WHERE NOT EXISTS (SELECT 1 FROM activity_sources l "
            "JOIN sources s ON s.id = l.source_id AND s.key = 'osm' "
            "WHERE l.activity_id = a.id AND l.url ~ '^https://www.openstreetmap.org/(node|way|relation)/[0-9]+$')")
        assert cur.fetchone()[0] == 0
        cur.execute(
            "SELECT DISTINCT s.key, v.licence_class, v.is_current FROM activity_field_values v "
            "JOIN sources s ON s.id = v.source_id")
        assert cur.fetchall() == [("osm", "open", True)]
        cur.execute(
            "SELECT count(*) FROM activities a, unnest(ARRAY['title','kind','area_id','point','day_parts']) f "
            "WHERE NOT EXISTS (SELECT 1 FROM activity_field_values v WHERE v.activity_id = a.id AND v.field = f)")
        assert cur.fetchone()[0] == 0
        # The search document is built for what the public sees.
        cur.execute("SELECT count(*) FROM ranking.activity_docs")
        assert cur.fetchone()[0] == 12
        assert count(cur, "Fixture Old Cinema") == 0
        assert count(cur, "Fixture Far Museum") == 0


def test_the_command_prints_the_credit_and_writes_nothing_on_a_dry_run(capsys):
    assert cli.main(["activities", "--input", str(FIXTURE), "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert "16 open activity records" in out and "shows_and_screens" in out and "Dry run" in out


class NoCommit:
    """The test's connection, handed to the command without letting it commit or close."""

    def __init__(self, conn):
        self.conn = conn

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return self.conn.cursor()

    def commit(self):
        pass


def test_the_command_loads_and_names_the_credit(db_conn, capsys, monkeypatch):
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: NoCommit(db_conn))
    assert cli.main(["activities", "--input", str(FIXTURE), "--db-url", "postgresql://unused"]) == 0
    out = capsys.readouterr().out
    assert "created" in out and CREDIT in out


def snapshot(cur):
    out = {}
    for table in ("activities", "activity_field_values", "activity_sources"):
        cur.execute(f"SELECT id::text, xmin::text, to_jsonb(t)::text FROM {table} t ORDER BY 1")  # noqa: S608
        out[table] = cur.fetchall()
    return out


def test_a_second_run_changes_nothing(db_conn):
    load(db_conn)
    with db_conn.cursor() as cur:
        before = snapshot(cur)
    # A savepoint gives the second run its own transaction ID, so any rewritten row shows in xmin.
    with db_conn.transaction():
        again = load(db_conn)
    assert (again.created, again.updated, again.unchanged) == (0, 0, 14)
    with db_conn.cursor() as cur:
        assert snapshot(cur) == before


def test_day_parts_come_from_hours_only_and_a_row_without_them_stays_hidden(db_conn):
    report = load(db_conn)
    assert (report.hidden_title, report.hidden_no_day_parts) == (1, 1)
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture Picture House")[1] == ["sundowner", "evening"]  # 18:00-23:00
        # Open all hours, but a museum is never "late" (the database's type rules).
        assert row(cur, "Fixture History Museum")[1] == ["morning", "afternoon", "sundowner", "evening"]
        assert row(cur, "Fixture Playhouse")[1] == []  # no hours: nothing is made up from the type
        assert row(cur, "Fixture Playhouse")[4:] == ("hidden", None)
        assert row(cur, "Fixture Craft Market")[4:] == ("hidden", None)  # a market with no entry
        assert row(cur, "Fixture Yoga Room")[0] == "wellness"


@pytest.mark.parametrize(("tags", "name"), [
    ({"leisure": "sports_centre"}, "Fixture Person"),
    ({"tourism": "attraction"}, "Fixture Seat"),
    ({"amenity": "theatre"}, "Fixture Film Department"),
    ({"amenity": "theatre"}, "fixture baptised church"),
    ({"amenity": "marketplace"}, "Fixture Supermarket"),
    ({"amenity": "marketplace"}, "Mama Fixture market"),
    ({"amenity": "marketplace"}, "Fixture's market"),
    ({"leisure": "spa"}, "Fixture barber & spa"),
    ({"leisure": "spa"}, "Fixture salon and spa"),
    ({"tourism": "attraction"}, "Fixture self help group office"),
    ({"tourism": "attraction", "wikidata": "Q1"}, "Fixture Museum Office"),
    ({"leisure": "fitness_centre"}, "Fixture's Gym"),
    ({"leisure": "spa"}, "Fixture Space"),
])
def test_an_unclear_title_is_held(tags, name):
    assert not activities.clear_title(tags, name, activities.classify(tags))


@pytest.mark.parametrize(("tags", "name"), [
    ({"tourism": "museum"}, "Fixture Museum"),
    ({"amenity": "marketplace", "wikidata": "Q1"}, "Fixture Market"),
    ({"tourism": "attraction", "wikipedia": "en:Fixture"}, "Fixture Hill"),
    ({"leisure": "fitness_centre"}, "Fixture Gym"),
    ({"leisure": "spa"}, "Fixture Day Spa"),
])
def test_a_title_with_a_strong_signal_may_go_live(tags, name):
    assert activities.clear_title(tags, name, activities.classify(tags))


def test_a_hidden_row_is_shown_when_its_hours_arrive_and_hidden_when_they_go(db_conn):
    [spa] = one("node/5008")
    bare = replace(spa, hours=None)
    load(db_conn, [bare])
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture Quiet Spa")[4] == "hidden"
        load(db_conn, [spa], LATER)
        assert row(cur, "Fixture Quiet Spa")[4] == "live"
        load(db_conn, [bare], LATER)
        assert row(cur, "Fixture Quiet Spa")[1::3] == ([], "hidden")


def test_a_rename_to_an_unclear_title_hides_the_row(db_conn):
    [spa] = one("node/5008")
    load(db_conn, [spa])
    load(db_conn, [replace(spa, name="Fixture Person")], LATER)
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture Person")[4] == "hidden"


def test_a_held_row_a_person_published_stays_published(db_conn):
    [spa] = one("node/5008")
    held = replace(spa, name="Fixture Person")
    load(db_conn, [held])
    with db_conn.cursor() as cur:
        cur.execute("UPDATE activities SET listing_status = 'live' WHERE title = 'Fixture Person'")
        assert load(db_conn, [replace(held, hours={"0": ["09:00-13:00"]})], LATER).updated == 1
        assert row(cur, "Fixture Person")[4] == "live"


def test_an_activity_is_joined_to_its_place_and_kept_with_none_otherwise(db_conn):
    places = sample()
    osm.load_osm(db_conn, [p for p in places if p.osm_id == "node/5004"], NAIROBI, VERSION)  # the loader's link
    load_places(db_conn, [PlaceRow(  # a place the place loader has not joined to the map record
        "fixture-act-1", "Fixture Lanes", "family", "bowling_alley", 36.7911, -1.2905, None, None, "KE",
        None, None, 0.9, "open", "CDLA-Permissive-2.0", "Overture Maps Foundation", {})], "fixture")

    report = load(db_conn, places)

    assert report.with_place == 2
    with db_conn.cursor() as cur:
        cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'osm' AND external_id = 'node/5004'")
        museum = cur.fetchone()[0]
        assert row(cur, "Fixture History Museum")[2:4] == (museum, "place_hours")
        cur.execute("SELECT id::text FROM places WHERE source_ids ->> 'overture' = 'fixture-act-1'")
        lanes = cur.fetchone()[0]
        assert row(cur, "Fixture Lanes")[2:4] == (lanes, None)  # that place has no hours
        assert row(cur, "Fixture Quiet Spa")[2:4] == (None, None)
        assert row(cur, "Fixture Quiet Spa")[4] == "live"


def linked_place(cur, osm_id):
    cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'osm' AND external_id = %s", (osm_id,))
    return cur.fetchone()[0]


def two_museum_places(conn):
    """The museum and another place the loader linked to its own map record, so a merge of the museum
    into it leaves the museum's link behind on the hidden record."""
    [museum] = one("node/5004")
    other = replace(museum, osm_id="node/9100", name="Fixture National Archive", lng=36.8300)
    osm.load_osm(conn, [museum, other], NAIROBI, VERSION)
    with conn.cursor() as cur:
        hidden, kept = linked_place(cur, "node/5004"), linked_place(cur, "node/9100")
        cur.execute("SELECT private.auto_merge_places(%s::uuid, %s::uuid, 0.99)", (kept, hidden))
        assert linked_place(cur, "node/5004") == hidden
    return museum, hidden, kept


def test_a_link_to_a_merged_place_is_followed_to_the_one_people_see(db_conn):
    museum, _, kept = two_museum_places(db_conn)
    report = load(db_conn, [museum])
    assert (report.created, report.with_place, report.held) == (1, 1, 0)
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture History Museum")[2] == kept


def test_a_removal_anywhere_on_a_merge_chain_holds_the_thing_to_do(db_conn):
    museum, hidden, _ = two_museum_places(db_conn)
    with db_conn.cursor() as cur:
        cur.execute("UPDATE places SET listing_status = 'removed' WHERE id = %s", (hidden,))
    report = load(db_conn, [museum])
    assert (report.created, report.held) == (0, 1)


def overture_place(overture_id, name, lng, lat):
    return PlaceRow(overture_id, name, "family", "bowling_alley", lng, lat, None, None, "KE",
                    None, None, 0.9, "open", "CDLA-Permissive-2.0", "Overture Maps Foundation", {})


@pytest.mark.parametrize(("name", "lng"), [
    ("Fixture Hardware Depot", 36.7911),  # another business on the spot
    ("Fixture Lanes", 36.8010),  # the same name over a kilometre away
])
def test_an_unlinked_record_is_not_joined_to_a_place_that_is_not_the_venue(db_conn, name, lng):
    load_places(db_conn, [overture_place("fixture-act-2", name, lng, -1.2905)], "fixture")
    report = load(db_conn, one("node/5006"))
    assert (report.created, report.with_place) == (1, 0)


def test_an_unlinked_record_between_two_branches_is_joined_to_neither(db_conn):
    load_places(db_conn, [overture_place("fixture-act-3", "Fixture Lanes", 36.7911, -1.2905),
                          overture_place("fixture-act-4", "Fixture Lanes", 36.7909, -1.2905)], "fixture")
    report = load(db_conn, one("node/5006"))
    assert (report.created, report.with_place) == (1, 0)


def test_a_changed_record_updates_its_row_and_a_closed_one_is_hidden(db_conn):
    load(db_conn)
    [spa] = one("node/5008")
    renamed = replace(spa, name="Fixture Calm Spa", hours={"0": ["09:00-13:00"]})
    report = load(db_conn, [renamed], LATER)
    assert (report.created, report.updated) == (0, 1)
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture Calm Spa")[1] == ["morning", "afternoon"]
        assert count(cur, "Fixture Quiet Spa") == 0
        cur.execute("SELECT last_checked = %s::timestamptz FROM activities WHERE title = 'Fixture Calm Spa'", (LATER,))
        assert cur.fetchone()[0] is True

    [club] = one("node/5007")
    tags = {"disused:amenity": "karaoke_box", "name": club.name}
    closed = replace(club, status="closed_permanently", raw_facts={**club.raw_facts, "tags": tags})
    assert load(db_conn, [closed], LATER).closed == 1
    with db_conn.cursor() as cur:
        assert row(cur, "Fixture Karaoke Floor")[4:] == ("hidden", "not_found")


def test_a_removed_thing_to_do_does_not_come_back_even_under_a_new_map_id(db_conn):
    load(db_conn)
    removed = activities.activity_id("node/5008")
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.activity_takedown('item', %s)", (removed,))

    report = load(db_conn, one("node/5008"), LATER)
    redrawn = [replace(one("node/5008")[0], osm_id="way/9008")]
    again = load(db_conn, redrawn, LATER)

    assert (report.held, report.created, again.held, again.created) == (1, 0, 1, 0)
    with db_conn.cursor() as cur:
        assert count(cur, "Fixture Quiet Spa") == 1
        assert row(cur, "Fixture Quiet Spa")[4] == "removed"
        cur.execute("SELECT count(*) FROM activity_sources WHERE activity_id = %s", (removed,))
        assert cur.fetchone()[0] == 0


def test_a_thing_to_do_under_an_open_takedown_is_left_alone(db_conn):
    load(db_conn)
    held = activities.activity_id("node/5008")
    with db_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO takedown_requests (channel, scope, targets, due_at) VALUES "
            "('email', 'item', jsonb_build_array(jsonb_build_object('table', 'activities', 'id', %s::text)), "
            "now() + interval '24 hours')", (held,))
    report = load(db_conn, [replace(one("node/5008")[0], name="Fixture Renamed Spa")], LATER)
    assert (report.held, report.updated) == (1, 0)


def test_a_removed_venue_gets_no_thing_to_do(db_conn):
    [museum] = one("node/5004")
    osm.load_osm(db_conn, [museum], NAIROBI, VERSION)
    with db_conn.cursor() as cur:
        cur.execute("SELECT place_id::text FROM place_external_ids WHERE system = 'osm' AND external_id = 'node/5004'")
        place_id = cur.fetchone()[0]
        cur.execute("SELECT private.admin_remove_listing('places', %s::uuid, 'test_takedown')", (place_id,))

    report = load(db_conn, [museum])
    redrawn = load(db_conn, [replace(museum, osm_id="way/9004")])  # not linked: the matcher finds it

    assert (report.held, report.created, redrawn.held, redrawn.created) == (1, 0, 1, 0)


def test_a_paused_osm_source_stops_the_load(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = true WHERE key = 'osm'")
    with pytest.raises(switch.SourceStopped, match="paused"):
        load(db_conn)
