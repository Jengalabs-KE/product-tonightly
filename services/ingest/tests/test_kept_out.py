"""Casinos, betting shops and strip clubs never come in, whichever source has them. Made-up rows only."""

import json
import re
from dataclasses import replace
from pathlib import Path

import duckdb

from tonightly_ingest import fsq, osm, wikidata
from tonightly_ingest.areas import AREAS
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]
ROOT = Path(__file__).resolve().parents[3]


def osm_names(*tags):
    els = [{"type": "node", "id": i, "lat": -1.27, "lon": 36.81, "tags": {"name": f"Made-up {i}", **t}}
           for i, t in enumerate(tags)]
    return [p.name for p in osm.shape(els, NAIROBI, "v")]


def test_openstreetmap():
    assert osm_names({"amenity": "casino"}, {"amenity": "stripclub"}, {"disused:amenity": "casino"},
                     {"amenity": "bar"}, {"amenity": "nightclub"}) == ["Made-up 3", "Made-up 4"]
    # A bar that is also tagged as a casino or for gambling is one.
    assert osm_names({"amenity": "bar", "leisure": "adult_gaming_centre"}, {"amenity": "pub", "shop": "bookmaker"},
                     {"amenity": "bar", "gambling": "slot_machines"}, {"tourism": "hotel", "gambling": "yes"},
                     {"amenity": "bar", "gambling": "no"}) == ["Made-up 3", "Made-up 4"]
    query = osm.overpass_query(NAIROBI)
    assert "casino" not in query and "stripclub" not in query


def fsq_names(*labels):
    rows = [{"fsq_place_id": f"f{i}", "name": f"Made-up {i}", "latitude": -1.27, "longitude": 36.81,
             "fsq_category_labels": ls} for i, ls in enumerate(labels)]
    return [p.name for p in fsq.shape(rows, NAIROBI, "v")]


def test_foursquare():
    assert fsq_names(
        ["Arts and Entertainment > Casino"], ["Nightlife Spot > Strip Club"],
        ["Dining and Drinking > Bar", "Arts and Entertainment > Casino"],
        ["Business and Professional Services > Betting Shop"],
        ["Dining and Drinking > Bar"],
        # A hotel with a casino inside is a hotel.
        ["Travel and Transportation > Lodging > Hotel", "Arts and Entertainment > Casino"],
    ) == ["Made-up 4", "Made-up 5"]


def test_wikidata():
    assert "casino" not in {sub for _, sub in wikidata.CLASSES.values()}


def overture(tmp_path, primary, hierarchy):
    """The rows our reader makes of one Overture place of this kind."""
    sample = ROOT / "services/ingest/tests/fixtures/overture_places_sample.ndjson"
    row = json.loads(sample.read_text().splitlines()[0])
    row["taxonomy"].update(primary=primary, hierarchy=hierarchy)
    row["basic_category"] = primary
    (tmp_path / "one.ndjson").write_text(json.dumps(row) + "\n")
    con = duckdb.connect()
    con.execute(f"CREATE TABLE src AS SELECT * FROM read_json('{tmp_path}/one.ndjson', format = 'newline_delimited')")
    return transform(con, NAIROBI, "r")


def test_overture(tmp_path):
    assert len(overture(tmp_path, "bar", ["food_and_drink", "bar"])) == 1
    assert overture(tmp_path, "casino", ["arts_and_entertainment", "gaming", "casino"]) == []
    # A kind under a casino is one too.
    assert overture(tmp_path, "poker_room", ["arts_and_entertainment", "casino", "poker_room"]) == []


def test_the_loader_refuses_one_whatever_shaped_it(src_con, db_conn):
    first = transform(src_con, NAIROBI, "r")[0]
    row = replace(first, overture_id="kept-out-1", category="nightlife", subcategory="casino")
    load_places(db_conn, [row], "r")
    with db_conn.cursor() as cur:
        cur.execute("SELECT listing_status FROM places WHERE source_ids ->> 'overture' = 'kept-out-1'")
        assert cur.fetchall() == []


def test_the_list_is_the_databases_list():
    from tonightly_ingest.categories import KEPT_OUT, is_kept_out

    sql = "".join(p.read_text() for p in sorted((ROOT / "supabase/migrations").glob("*_pxanyage2_*.sql")))
    body = re.search(r"function private\.is_kept_out.*?\$\$(.*?)\$\$", sql, re.S).group(1)
    listed = set(re.findall(r"'([a-z_]+)'", body.split(" in (")[1]))
    assert listed == set(KEPT_OUT)
    assert is_kept_out("Strip Club") and not is_kept_out("lounge") and not is_kept_out(None)
