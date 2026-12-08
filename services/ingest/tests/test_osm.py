"""OpenStreetMap reader: the fixture shapes into the place shape, with attribution. No network."""

import io
import json
from pathlib import Path

from tonightly_ingest import osm
from tonightly_ingest.areas import AREAS

NAIROBI = AREAS["nairobi"]
FIXTURE = Path(__file__).parent / "fixtures" / "osm_overpass_sample.json"


def shaped() -> dict[str, osm.OsmPlace]:
    elements, version = osm.read_elements(FIXTURE)
    return {p.osm_id: p for p in osm.shape(elements, NAIROBI, version)}


def test_osm_fixture_loads_into_place_shape_with_attribution():
    by_id = shaped()
    # Unnamed (1007), not a going-out venue (1008), outside the box (1009), no point (2011): dropped.
    assert sorted(by_id) == ["node/1001", "node/1003", "node/1004", "node/1005", "node/1006", "node/1010", "way/2002"]

    bar = by_id["node/1001"]
    assert (bar.name, bar.category, bar.subcategory) == ("Fixture Rooftop Bar", "drinks", "bar")
    assert (bar.lng, bar.lat) == (36.82, -1.28)
    assert bar.licence == "ODbL-1.0"
    assert bar.attribution == "© OpenStreetMap contributors (ODbL 1.0)"
    assert bar.raw_facts["url"] == "https://www.openstreetmap.org/node/1001"
    assert bar.raw_facts["version"] == "2026-12-01T00:00:00Z"
    assert bar.raw_facts["tags"]["amenity"] == "bar"
    assert bar.phone == "+254 20 000 0001"
    assert bar.instagram == "https://www.instagram.com/fixture_rooftop"
    assert bar.hours == {"0": ["16:00-23:00"], "1": ["16:00-23:00"], "2": ["16:00-23:00"], "3": ["16:00-23:00"],
                         "4": ["16:00-02:00"], "5": ["16:00-02:00"]}
    assert bar.status == "unverified"

    grill = by_id["way/2002"]
    assert (grill.lng, grill.lat) == (36.8002, -1.2701)  # ways use their centre
    assert grill.address == "2 Example Road"
    assert grill.locality == "Nairobi"
    assert grill.category == "food"

    # fields() is what the loader writes per field: no empty values.
    assert "website" not in bar.fields()
    assert by_id["node/1010"].fields()["website"] == "https://example.com/garden"


def test_closed_venues_are_kept_as_closed():
    by_id = shaped()
    cinema = by_id["node/1005"]
    assert cinema.status == "closed_permanently"
    assert (cinema.category, cinema.subcategory) == ("culture", "movie_theater")
    assert cinema.raw_facts["matched_tag"] == "disused:amenity=cinema"
    assert by_id["node/1006"].status == "closed_permanently"
    # A live tag wins over a lifecycle tag.
    assert osm.classify_tags({"amenity": "bar", "was:amenity": "restaurant"})[1:] == ("bar", "amenity=bar", False)
    assert osm.classify_tags({"shop": "hardware"}) is None


def test_opening_hours_parser():
    assert osm.parse_hours("24/7") == {str(d): ["00:00-24:00"] for d in range(7)}
    assert osm.parse_hours("Mo-Fr 08:00-12:00,14:00-18:00") == {
        str(d): ["08:00-12:00", "14:00-18:00"] for d in range(5)
    }
    assert osm.parse_hours("Sa-Mo 10:00-22:00") == {"0": ["10:00-22:00"], "5": ["10:00-22:00"], "6": ["10:00-22:00"]}
    assert osm.parse_hours("Mo-Su 09:00-17:00; Su off") == {str(d): ["09:00-17:00"] for d in range(6)}
    # Forms we do not read return None (raw text stays in raw_facts), never a guess.
    for spec in (None, "", "sunrise-sunset", "Mo-Fr 08:00-17:00; PH off", "Jan-Mar Mo 10:00-12:00", "Mo 8am-5pm"):
        assert osm.parse_hours(spec) is None


def test_overpass_query_covers_box_and_tags():
    q = osm.overpass_query(NAIROBI)
    assert "(-1.45,36.65,-1.16,37.1)" in q
    assert '["amenity"~"^(' in q and '["tourism"~"^(' in q and '["leisure"~"^(' in q
    assert '["disused:amenity"~"^(' in q
    assert q.strip().endswith("out center tags;")


def test_fetch_is_one_polite_request_and_cached(tmp_path, monkeypatch):
    calls = []

    class Res(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_urlopen(req, timeout):
        calls.append(req)
        return Res(FIXTURE.read_bytes())

    monkeypatch.setattr(osm.urllib.request, "urlopen", fake_urlopen)
    out = osm.fetch_overpass(NAIROBI, tmp_path / "osm-nairobi.json")
    assert len(calls) == 1
    assert calls[0].get_header("User-agent") == osm.USER_AGENT
    assert calls[0].full_url == osm.OVERPASS_URL
    doc = json.loads(out.read_text())
    assert len(doc["elements"]) == 11
    assert "fetched_at" in doc["plansy"]


# Geofabrik .osm.pbf (ps201) ----------------------------------------------------------------------
# osm_sample.osm.pbf holds the same made-up venues as the Overpass fixture (written once with
# pyosmium; ways have four corner nodes whose bounding-box centre is the Overpass centre).

PBF = Path(__file__).parent / "fixtures" / "osm_sample.osm.pbf"


def spatial_or_skip():
    import duckdb
    import pytest

    try:
        osm._spatial(duckdb.connect())
    except Exception as exc:  # the extension cannot be installed here (no network)
        pytest.skip(f"DuckDB spatial extension not available: {exc}")


def test_pbf_and_overpass_json_shape_to_the_same_places():
    spatial_or_skip()
    elements, version = osm.read_pbf_elements(PBF)
    from_pbf = {p.osm_id: p for p in osm.shape(elements, NAIROBI, version)}
    from_json = shaped()
    assert sorted(from_pbf) == sorted(from_json)
    for osm_id, p in from_json.items():
        q = from_pbf[osm_id]
        assert (q.name, q.category, q.subcategory, q.lng, q.lat, q.status) == (
            p.name, p.category, p.subcategory, p.lng, p.lat, p.status), osm_id
        assert q.fields() == p.fields(), osm_id
        assert q.raw_facts["tags"] == p.raw_facts["tags"]
    assert version == "2026-12-01T00:00:00Z"  # from the PBF header, like Overpass's timestamp


def test_pbf_reads_only_named_going_out_elements_and_can_cut_to_the_box():
    spatial_or_skip()
    elements, _ = osm.read_pbf_elements(PBF)
    ids = {f"{e['type']}/{e['id']}" for e in elements}
    assert "node/1007" not in ids and "node/1008" not in ids  # no name; not a going-out venue
    assert "node/900001" not in ids  # a way's corner node
    assert "way/2011" in ids and "center" not in next(e for e in elements if e["id"] == 2011)
    boxed, _ = osm.read_pbf_elements(PBF, NAIROBI)
    assert "node/1009" not in {f"{e['type']}/{e['id']}" for e in boxed}  # Mombasa


def test_pbf_header_timestamp_without_duckdb():
    assert osm.pbf_timestamp(PBF) == "2026-12-01T00:00:00Z"
    assert osm.pbf_timestamp(FIXTURE) is None  # not a PBF


def test_read_any_picks_the_reader_by_name():
    assert osm.is_pbf(PBF) and not osm.is_pbf(FIXTURE)
    elements, version = osm.read_any(FIXTURE)
    assert version == "2026-12-01T00:00:00Z" and len(elements) == 11


class FakeDownload(io.BytesIO):
    def __init__(self, body: bytes, modified: str | None = None):
        super().__init__(body)
        self.headers = {"Content-Length": str(len(body))}
        if modified:
            self.headers["Last-Modified"] = modified

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_geofabrik_download_replaces_the_old_copy(tmp_path, monkeypatch):
    calls = []
    old = tmp_path / "kenya-latest.osm.pbf"
    old.write_bytes(b"old")

    def fake_urlopen(req, timeout):
        calls.append(req)
        return FakeDownload(PBF.read_bytes(), "Tue, 01 Dec 2026 00:00:00 GMT")

    monkeypatch.setattr(osm.urllib.request, "urlopen", fake_urlopen)
    out = osm.fetch_geofabrik("nairobi", tmp_path)
    assert out == old and out.read_bytes() == PBF.read_bytes()
    assert sorted(p.name for p in tmp_path.iterdir()) == ["kenya-latest.osm.pbf"]  # one copy, no .part
    assert calls[0].full_url == osm.GEOFABRIK["nairobi"]
    assert calls[0].get_header("If-modified-since")  # asks whether the old copy is still current
    assert calls[0].get_header("User-agent") == osm.USER_AGENT


def test_geofabrik_not_modified_keeps_the_old_copy(tmp_path, monkeypatch):
    old = tmp_path / "kenya-latest.osm.pbf"
    old.write_bytes(b"current")

    def fake_urlopen(req, timeout):
        raise osm.urllib.error.HTTPError(req.full_url, 304, "Not Modified", {}, None)

    monkeypatch.setattr(osm.urllib.request, "urlopen", fake_urlopen)
    assert osm.fetch_geofabrik("nairobi", tmp_path).read_bytes() == b"current"


def test_geofabrik_download_refused_past_the_disk_limit(tmp_path, monkeypatch):
    import pytest

    monkeypatch.setattr(osm.urllib.request, "urlopen", lambda req, timeout: FakeDownload(b"x" * 1000))
    with pytest.raises(osm.DiskFull):
        osm.fetch_geofabrik("nairobi", tmp_path, limit=0.0)
    assert list(tmp_path.iterdir()) == []  # nothing written
