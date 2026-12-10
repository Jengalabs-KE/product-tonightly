"""City pack: one command loads a city from a small city file. Everything here runs offline."""

from __future__ import annotations

import json
import re
import socket
import tomllib
import urllib.request
from pathlib import Path

import psycopg
import pytest

from tonightly_ingest import city, cli
from tonightly_ingest.areas import AREAS, BBox

HERE = Path(__file__).parent
FIXTURES = HERE / "fixtures"
CITY_FIXTURES = FIXTURES / "city"
MOMBASA_OSM = CITY_FIXTURES / "mombasa_overpass_sample.json"
MOMBASA_OVERTURE = CITY_FIXTURES / "mombasa_overture_sample.ndjson"
REPO = HERE.parents[2] if len(HERE.parents) > 2 else HERE.parent  # bin/run.sh mounts only services/ingest
needs_repo = pytest.mark.skipif(not (REPO / "supabase").is_dir(), reason="the migrations are outside services/ingest")
MIGRATION = REPO / "supabase" / "migrations" / "20261207122000_pex_25_city_pack.sql"
DISCOVERY_CITY = REPO / "services" / "discovery" / "config" / "cities" / "nairobi.toml"
DISCOVERY_FIXTURE = REPO / "services" / "discovery" / "tests" / "fixtures" / "config" / "cities" / "nairobi.toml"

COUNT_LINE = re.compile(r"^\s+(loaded|matched|new|unsure)\s+([\d,]+)$", re.M)


def counts_in(out: str) -> dict[str, int]:
    return {k: int(v.replace(",", "")) for k, v in COUNT_LINE.findall(out)}


def dry(config_dir: Path, city_id: str = "mombasa", osm=MOMBASA_OSM, overture=MOMBASA_OVERTURE) -> list[str]:
    return [
        "load", "--city", city_id, "--dry-run", "--osm-input", str(osm), "--overture-input", str(overture),
        "--config-dir", str(config_dir),
    ]


@pytest.fixture()
def offline(monkeypatch):
    """Any network or database call fails the test, and no database URL is set."""

    def refuse(*_a, **_k):
        raise AssertionError("the dry run must not touch the network or a database")

    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(psycopg, "connect", refuse)
    monkeypatch.setattr(urllib.request, "urlopen", refuse)
    monkeypatch.delenv("DATABASE_URL", raising=False)


# Dry run -----------------------------------------------------------------------------------------


def test_mombasa_dry_run(capsys, tmp_path):
    config_dir = tmp_path / "cities"
    code = city.main(dry(config_dir))
    out = capsys.readouterr().out
    assert code == 0
    # Matched: nyali bar (exact), swahili kitchen (near name, shared phone), mvita cinema (closed in both).
    # New: harbour cafe. Unsure: coast hotel (280 m apart). Outside the box and not counted: diani bar.
    assert counts_in(out) == {"loaded": 5, "matched": 3, "new": 1, "unsure": 1}
    assert re.search(r"^\s+food\s+2$", out, re.M)
    assert re.search(r"^\s+drinks\s+1$", out, re.M)
    assert re.search(r"^\s+hospitality\s+1$", out, re.M)
    assert re.search(r"^\s+culture\s+1$", out, re.M)
    assert f"Discovery config would be written to {config_dir / 'mombasa.toml'}" in out
    assert out.rstrip().endswith("Dry run: nothing written.")
    assert not config_dir.exists()  # nothing written, not even the folder


def test_dry_run_is_offline(offline, capsys, tmp_path):
    code = city.main(dry(tmp_path / "cities"))
    assert code == 0
    assert counts_in(capsys.readouterr().out)["loaded"] == 5


def test_nairobi_output_unchanged(capsys):
    code = cli.main([
        "osm", "--area", "nairobi", "--dry-run",
        "--input", str(FIXTURES / "osm_overpass_sample.json"),
        "--overture-input", str(FIXTURES / "overture_places_sample.ndjson"),
    ])
    assert code == 0
    # Recorded before the city pack existed. The existing command must print exactly this.
    assert capsys.readouterr().out == (CITY_FIXTURES / "nairobi-osm-dry-run.expected.txt").read_text()


def test_nairobi_through_city_pack(capsys, tmp_path):
    cli.main([
        "osm", "--area", "nairobi", "--dry-run",
        "--input", str(FIXTURES / "osm_overpass_sample.json"),
        "--overture-input", str(FIXTURES / "overture_places_sample.ndjson"),
    ])
    old = capsys.readouterr().out
    code = city.main(dry(tmp_path / "cities", "nairobi", FIXTURES / "osm_overpass_sample.json",
                         FIXTURES / "overture_places_sample.ndjson"))
    new = capsys.readouterr().out
    assert code == 0
    assert counts_in(new) == counts_in(old) == {"loaded": 7, "matched": 3, "new": 2, "unsure": 2}
    # Same two-column style and same per-category lines as the old command.
    old_lines = [ln for ln in old.splitlines() if re.match(r"^  \w+\s+[\d,]+$", ln)]
    assert all(ln in new.splitlines() for ln in old_lines)


def test_nairobi_pack_matches():
    pack = city.load_pack("nairobi")
    assert pack.bbox == AREAS["nairobi"]
    assert (pack.country, pack.timezone, pack.currency) == ("KE", "Africa/Nairobi", "KES")
    for path in (DISCOVERY_CITY, DISCOVERY_FIXTURE):
        if not path.exists():  # the worker image holds only services/ingest
            continue
        c = tomllib.loads(path.read_text())["city"]
        south, west, north, east = c["bbox"]
        assert pack.bbox == BBox(min_lng=west, min_lat=south, max_lng=east, max_lat=north)
        assert (pack.id, pack.name, pack.country, pack.timezone, pack.currency) == (
            c["id"], c["name"], c["country"], c["timezone"], c["currency"])


def test_mombasa_pack_is_a_draft_in_the_right_place():
    pack = city.load_pack("mombasa")
    assert (pack.id, pack.country, pack.timezone, pack.currency, pack.status) == (
        "mombasa", "KE", "Africa/Nairobi", "KES", "draft")
    assert pack.bbox == BBox(min_lng=39.58, min_lat=-4.12, max_lng=39.75, max_lat=-3.95)
    assert "Draft box. Nilay checks it on the map before any live load (decision 14)." in (
        city.CITIES_DIR / "mombasa.toml").read_text()


def test_outside_the_box(capsys, tmp_path):
    report = city.dry_run(city.load_pack("mombasa"), MOMBASA_OSM, MOMBASA_OVERTURE)
    assert (report.osm_shaped, report.overture_shaped) == (5, 4)
    assert (report.osm_outside, report.overture_outside) == (1, 1)
    # The Diani bar sits at -4.28, south of the box: it is not in the loaded numbers.
    assert report.matched + report.new + report.unsure == report.osm_shaped
    city.main(dry(tmp_path / "cities"))
    out = capsys.readouterr().out
    assert re.search(r"^\s+osm_outside\s+1$", out, re.M)
    assert re.search(r"^\s+overture_outside\s+1$", out, re.M)
    assert "Diani" not in out


def test_same_output_any_order(tmp_path):
    doc = json.loads(MOMBASA_OSM.read_text())
    doc["elements"].reverse()
    osm_reversed = tmp_path / "osm.json"
    osm_reversed.write_text(json.dumps(doc))
    overture_reversed = tmp_path / "overture.ndjson"
    overture_reversed.write_text("\n".join(reversed(MOMBASA_OVERTURE.read_text().splitlines())) + "\n")
    pack = city.load_pack("mombasa")
    assert city.dry_run(pack, osm_reversed, overture_reversed) == city.dry_run(pack, MOMBASA_OSM, MOMBASA_OVERTURE)
    assert city.render_discovery_config(pack) == city.render_discovery_config(city.load_pack("mombasa"))


# Empty discovery config ------------------------------------------------------------------------


def _money_caps(table: dict) -> list:
    return [v for k, v in table.items() if re.search(r"usd|cost|cap", k)]


def test_empty_discovery_config():
    pack = city.load_pack("mombasa")
    data = tomllib.loads(city.render_discovery_config(pack))
    assert "sources" not in data
    assert data["city"] == {
        "id": "mombasa", "name": "Mombasa", "country": "KE", "timezone": "Africa/Nairobi", "currency": "KES",
        "bbox": [-4.12, 39.58, -3.95, 39.75], "vendor_review_text": False, "areas": [],
    }
    assert data["rules"]["partnership_words"] == []
    assert data["spend"] == {"zero_spend": True}
    assert data["render"] == {"browser_allow": []}
    assert data["schedule"]["budget"]["max_cost_usd"] == 0
    assert data["schedule"]["budget"]["monthly_cap_usd"] == 0
    caps = _money_caps(data["schedule"]["budget"])
    assert caps and all(v == 0 for v in caps)

    # Same keys as the discovery Nairobi files, which discovery.config.load_city reads.
    nairobi_rendered = tomllib.loads(city.render_discovery_config(city.load_pack("nairobi")))
    assert nairobi_rendered["city"]["bbox"] == [-1.45, 36.65, -1.16, 37.1]
    checked = 0
    every_table = ("city", "rules", "schedule", "spend", "render")
    for path, tables in ((DISCOVERY_FIXTURE, ("city", "rules")), (DISCOVERY_CITY, every_table)):
        if not path.exists():  # the worker image holds only services/ingest
            continue
        theirs = tomllib.loads(path.read_text())
        for table in tables:
            assert set(data[table]) == set(theirs[table]), f"{table} keys differ from {path.name}"
            checked += 1
        if "schedule" in tables:
            for sub in ("budget", "top_recheck"):
                assert set(data["schedule"][sub]) == set(theirs["schedule"][sub])
        # The rule defaults are the same as Nairobi's, except the partnership words.
        assert {k: v for k, v in data["rules"].items() if k != "partnership_words"} == {
            k: v for k, v in theirs["rules"].items() if k != "partnership_words"}
    assert checked or not DISCOVERY_FIXTURE.exists()


# Writing and refusing --------------------------------------------------------------------------


@pytest.fixture()
def live(monkeypatch):
    """A live run with the database calls replaced. Records what was called."""
    calls: dict[str, list] = {"register": [], "places": []}

    def register(db_url, pack):
        calls["register"].append((db_url, pack.id))
        return "00000000-0000-0000-0000-000000000000", True

    def places(db_url, pack, osm_input, overture_input):
        calls["places"].append((pack.id, Path(osm_input).name, Path(overture_input).name))
        return {"overture_loaded": 4, "loaded": 5}

    monkeypatch.setattr(city, "_register", register)
    monkeypatch.setattr(city, "_load_places", places)
    monkeypatch.setattr(psycopg, "connect", lambda *a, **k: pytest.fail("no real database in tests"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    return calls


def test_config_never_overwritten(live, capsys, tmp_path):
    config_dir = tmp_path / "cities"
    path = config_dir / "mombasa.toml"

    # First live run writes the empty config and registers the city.
    assert city.main(["load", "--city", "mombasa", "--config-dir", str(config_dir), "--db-url", "postgres://x"]) == 0
    first = capsys.readouterr().out
    assert path.read_text() == city.render_discovery_config(city.load_pack("mombasa"))
    assert "Wrote empty discovery config" in first
    assert "No places loaded: pass --osm-input and --overture-input, or run the import steps with a box." in first
    assert live["register"] == [("postgres://x", "mombasa")] and live["places"] == []

    # A hand-edited file stays exactly as it is.
    path.write_bytes(b"# edited by hand\n[city]\nid = \"mombasa\"\n")
    before = path.read_bytes()
    assert city.main(["load", "--city", "mombasa", "--config-dir", str(config_dir), "--db-url", "postgres://x"]) == 0
    assert path.read_bytes() == before
    assert "already exists, left as it is" in capsys.readouterr().out

    # A dry run never writes, even where there is no file.
    other = tmp_path / "other"
    assert city.main(dry(other)) == 0
    assert not other.exists()
    assert path.read_bytes() == before


def test_refused_box_gives_one_error_line_and_writes_nothing(live, monkeypatch, capsys, tmp_path):
    def refuse(db_url, pack):
        raise psycopg.errors.ExclusionViolation("city box for mombasa overlaps or touches the box of city other")

    monkeypatch.setattr(city, "_register", refuse)
    config_dir = tmp_path / "cities"
    args = ["load", "--city", "mombasa", "--config-dir", str(config_dir), "--db-url", "postgres://x"]
    assert city.main(args) == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert len(captured.err.strip().splitlines()) == 1
    assert "overlaps or touches the box of city other" in captured.err
    assert not config_dir.exists()
    assert live["places"] == []


def test_refused_box_with_empty_message_still_gives_one_line(live, monkeypatch, capsys, tmp_path):
    def refuse(db_url, pack):
        raise psycopg.errors.ExclusionViolation("")

    monkeypatch.setattr(city, "_register", refuse)
    args = ["load", "--city", "mombasa", "--config-dir", str(tmp_path / "cities"), "--db-url", "postgres://x"]
    assert city.main(args) == 2
    assert len(capsys.readouterr().err.strip().splitlines()) == 1


def test_database_error_gives_one_error_line_and_writes_nothing(live, monkeypatch, capsys, tmp_path):
    def down(db_url, pack):
        raise psycopg.OperationalError("connection refused\nis the server running?")

    monkeypatch.setattr(city, "_register", down)
    config_dir = tmp_path / "cities"
    args = ["load", "--city", "mombasa", "--config-dir", str(config_dir), "--db-url", "postgres://x"]
    assert city.main(args) == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert len(captured.err.strip().splitlines()) == 1
    assert "connection refused" in captured.err
    assert not config_dir.exists()


@pytest.mark.parametrize("name", ["Evil\nid = \"hijack\"", "Tab\there", "Nul\x00l", "Bidi‮Name"])
def test_city_name_with_control_characters_is_refused(name):
    data = {"id": "x", "name": name, "country": "KE", "timezone": "Africa/Nairobi", "currency": "KES",
            "bbox": [-1.1, 36.0, -1.0, 37.0], "status": "draft"}
    with pytest.raises(ValueError, match="key 'name'"):
        city.parse_pack(data)


def test_no_database_url(live, capsys, tmp_path):
    config_dir = tmp_path / "cities"
    assert city.main(["load", "--city", "mombasa", "--config-dir", str(config_dir)]) == 2
    captured = capsys.readouterr()
    assert "DATABASE_URL is not set." in captured.err
    assert not config_dir.exists()
    assert live["register"] == []


def test_dry_run_needs_inputs(offline, capsys, tmp_path):
    config_dir = str(tmp_path / "cities")
    base = ["load", "--city", "mombasa", "--dry-run", "--config-dir", config_dir]
    assert city.main(base) == 2
    assert "pass both --osm-input and --overture-input" in capsys.readouterr().err
    assert city.main([*base, "--osm-input", str(MOMBASA_OSM)]) == 2
    assert "pass both" in capsys.readouterr().err
    missing = str(tmp_path / "missing.ndjson")
    assert city.main([*base, "--osm-input", str(MOMBASA_OSM), "--overture-input", missing]) == 2
    assert "Input file not found" in capsys.readouterr().err
    assert not Path(config_dir).exists()


def test_live_load_with_inputs_calls_the_place_loaders(live, capsys, tmp_path):
    pack_file = tmp_path / "mombasa-live.toml"
    pack_file.write_text((city.CITIES_DIR / "mombasa.toml").read_text().replace('"draft"', '"live"'))
    code = city.main(["load", "--city", str(pack_file), "--osm-input", str(MOMBASA_OSM),
                      "--overture-input", str(MOMBASA_OVERTURE), "--config-dir", str(tmp_path / "c"),
                      "--db-url", "postgres://x"])
    assert code == 0
    assert live["places"] == [("mombasa", MOMBASA_OSM.name, MOMBASA_OVERTURE.name)]
    assert "Places loaded (mombasa)" in capsys.readouterr().out


def test_draft_city_loads_no_places(live, capsys, tmp_path):
    config_dir = tmp_path / "c"
    code = city.main(["load", "--city", "mombasa", "--osm-input", str(MOMBASA_OSM),
                      "--overture-input", str(MOMBASA_OVERTURE), "--config-dir", str(config_dir),
                      "--db-url", "postgres://x"])
    assert code == 2
    assert "still a draft" in capsys.readouterr().err
    assert live == {"register": [], "places": []}
    assert not config_dir.exists()


GOOD = {
    "id": "testville", "name": "Testville", "country": "KE", "timezone": "Africa/Nairobi", "currency": "KES",
    "bbox": [-4.12, 39.58, -3.95, 39.75], "status": "draft",
}


@pytest.mark.parametrize(
    ("key", "value", "words"),
    [
        ("bbox", [-3.95, 39.58, -4.12, 39.75], "south below north"),
        ("bbox", [-4.12, 39.75, -3.95, 39.58], "west below east"),
        ("bbox", [-4.12, 39.58, 95.0, 39.75], "outside the world"),
        ("bbox", [-4.12, 39.58, -3.95], "four numbers"),
        ("country", "KEN", "two capital letters"),
        ("country", "ke", "two capital letters"),
        ("timezone", "Africa/Nowhere", "time zone"),
        ("id", "Mombasa", "lower-case"),
        ("id", "mom basa", "lower-case"),
        ("currency", "ksh1", "three capital letters"),
        ("status", "maybe", "one of"),
    ],
)
def test_bad_pack(key, value, words):
    with pytest.raises(ValueError, match=re.escape(f"key '{key}'")) as err:
        city.parse_pack({**GOOD, key: value}, "bad.toml")
    assert words in str(err.value)


def test_bad_pack_missing_key_and_unknown_key():
    missing = {k: v for k, v in GOOD.items() if k != "currency"}
    with pytest.raises(ValueError, match="key 'currency' is missing"):
        city.parse_pack(missing)
    with pytest.raises(ValueError, match="key 'colour' is not a known key"):
        city.parse_pack({**GOOD, "colour": "red"})
    assert city.parse_pack(GOOD).bbox == BBox(min_lng=39.58, min_lat=-4.12, max_lng=39.75, max_lat=-3.95)


def test_bad_pack_file_is_refused_and_nothing_is_written(live, capsys, tmp_path):
    config_dir = tmp_path / "cities"
    bad = tmp_path / "bad.toml"
    bad.write_text((city.CITIES_DIR / "mombasa.toml").read_text().replace('country = "KE"', 'country = "Kenya"'))
    for args in (["--dry-run", "--osm-input", str(MOMBASA_OSM), "--overture-input", str(MOMBASA_OVERTURE)],
                 ["--db-url", "postgres://x"]):
        assert city.main(["load", "--city", str(bad), "--config-dir", str(config_dir), *args]) == 2
        err = capsys.readouterr().err
        assert "key 'country'" in err and err.count("\n") == 1  # one clear message
    assert not config_dir.exists()
    assert live["register"] == []
    # Not a city file at all, and an id that is not in config/cities.
    assert city.main(["load", "--city", "atlantis", "--dry-run"]) == 2
    assert "no city file" in capsys.readouterr().err
    assert city.main(["load", "--city", "Mombasa", "--dry-run"]) == 2
    assert "lower-case" in capsys.readouterr().err


def test_city_id_must_match_its_file(monkeypatch, tmp_path):
    (tmp_path / "foo.toml").write_text((city.CITIES_DIR / "mombasa.toml").read_text())
    monkeypatch.setattr(city, "CITIES_DIR", tmp_path)
    with pytest.raises(ValueError, match="key 'id'"):
        city.load_pack("foo")  # by id, the file's own id must be the same
    assert city.load_pack(tmp_path / "foo.toml").id == "mombasa"  # a path may hold any valid pack


# Made-up data and the migration ----------------------------------------------------------------


def test_fixtures_are_made_up():
    files = [MOMBASA_OSM, MOMBASA_OVERTURE, *sorted(city.CITIES_DIR.glob("*.toml"))]
    for path in files:
        text = path.read_text()
        for url in re.findall(r"https?://[^\s\"',]+", text):
            assert "example.com" in url, f"{path.name}: {url}"
    for path in (MOMBASA_OSM, MOMBASA_OVERTURE):
        text = path.read_text()
        phones = re.findall(r"(?:contact:phone|phone)\"?: ?\"([^\"]+)\"", text)
        phones += re.findall(r"\"phones\": \[\"([^\"]+)\"", text)
        assert phones, f"{path.name}: the fixture should hold at least one made-up phone"
        assert all("000" in p for p in phones)
    names = re.findall(r"\"name\": \"([^\"]+)\"", MOMBASA_OSM.read_text())
    names += re.findall(r"\"names\": \{\"primary\": \"([^\"]+)\"", MOMBASA_OVERTURE.read_text())
    assert names and all(n.startswith(("Fixture ", "The Fixture ")) for n in names)
    # The empty config holds no link, phone or person.
    assert "http" not in city.render_discovery_config(city.load_pack("mombasa"))


@needs_repo
def test_migration_refuses_overlap_and_orders_the_place_choice():
    sql = MIGRATION.read_text()
    assert "create or replace function private.city_bbox_no_overlap()" in sql
    assert "before insert or update of bbox on public.cities" in sql
    assert "extensions.st_intersects(c.bbox, new.bbox)" in sql
    assert "pg_advisory_xact_lock" in sql
    assert "errcode = '23P01'" in sql
    assert "revoke execute on function private.city_bbox_no_overlap() from public, anon, authenticated;" in sql
    place_fn = sql.split("create or replace function private.place_set_city_area()", 1)[1].split("end $$;", 1)[0]
    assert "order by c.slug limit 1" in place_fn
    assert "order by a.priority limit 1" in place_fn


@needs_repo
def test_migration_shape():
    sql = MIGRATION.read_text()
    assert "create or replace function private.city_pack_register(" in sql
    assert "returns table (city_id uuid, created boolean)" in sql
    assert "security definer set search_path = ''" in sql
    assert "on conflict (slug) do nothing" in sql
    assert "insert into public.cities (slug, name, country, time_zone, currency, bbox, centre, launched)" in sql
    assert "false)" in sql and "launched" in sql
    assert "revoke execute on function private.city_pack_register(" in sql
    assert "from public, anon, authenticated;" in sql
    assert "grant execute on function private.city_pack_register(" in sql
    assert "to service_role;" in sql
    assert "extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326)" in sql
    assert "update public.cities" not in sql.lower()
    assert "delete from" not in sql.lower()
    assert "alter table" not in sql.lower()
    # Only columns of public.cities (20261130100100_b08_02_reference_and_people.sql).
    ref = (REPO / "supabase" / "migrations" / "20261130100100_b08_02_reference_and_people.sql").read_text()
    table = ref.split("create table public.cities (", 1)[1].split(");", 1)[0]
    for column in ("slug", "name", "country", "time_zone", "currency", "bbox", "centre", "launched"):
        assert re.search(rf"^\s+{column}\s", table, re.M), column
