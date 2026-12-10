"""Wikidata venues: query, shaping, matching, the kill switch, robots.txt, back-off and the loader's
takedown rule. Saved replies and fake HTTP only: no network, no database. Made-up items (Q9000000xx).
The database form is in test_wikidata_db.py."""

import json
import re
from contextlib import nullcontext
from pathlib import Path

import pytest

from tonightly_ingest import cli, refresh, wikidata
from tonightly_ingest.areas import AREAS
from tonightly_ingest.match import Venue
from tonightly_ingest.refresh import RunLog, RunRecord
from tonightly_ingest.wikidata import Response

FIXTURE = Path(__file__).parent / "fixtures" / "wikidata_reply_sample.json"
HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2] if len(HERE.parents) > 2 else Path("/")  # in bin/run.sh: /supabase/migrations
MIGRATION = REPO / "supabase" / "migrations" / "20261209112100_pdwkd_wikidata_source.sql"
NAIROBI = AREAS["nairobi"]
ROBOTS_TODAY = b"# robots.txt for http://query.wikidata.org/\nUser-agent: *\nDisallow: /sparql\nDisallow: /bigdata\n"
CONTACT = "https://example.org/contact"  # made up; the real one comes from INGEST_CONTACT


def shaped():
    rows, fetched_at, version = wikidata.read_reply(FIXTURE)
    return {p.qid: p for p in wikidata.shape(rows, NAIROBI, fetched_at, version)}


# The query ---------------------------------------------------------------------------------------


def test_the_query_names_only_venue_fact_properties_and_excludes_people():
    q = wikidata.sparql_query(NAIROBI)
    assert set(re.findall(r"\bP\d+\b", q)) == set(wikidata.PROPERTIES)
    for person_or_media in ("P18", "P968", "P1329", "P112", "P127", "P1037", "P169", "P488", "P170", "P84",
                            "P154", "P2002", "P2013"):
        assert person_or_media not in re.findall(r"\bP\d+\b", q)
    assert "FILTER NOT EXISTS { ?item wdt:P31 wd:Q5 . }" in q
    assert set(re.findall(r"wd:(Q\d+)", q)) == set(wikidata.CLASSES) | {"Q5"}
    assert "Point(36.65 -1.45)" in q and "Point(37.1 -1.16)" in q
    assert re.findall(r"\?(\w+)", q.split("WHERE")[0]) == list(wikidata.VARIABLES)


# Shaping -----------------------------------------------------------------------------------------


def test_a_saved_reply_shapes_into_venues_with_every_provenance_field():
    places = shaped()
    hotel = places["Q900000001"]
    assert (hotel.name, hotel.category, hotel.subcategory, hotel.wd_class) == (
        "Fixture City Hotel", "hospitality", "hotel", "Q27686")
    assert (hotel.lng, hotel.lat, hotel.website, hotel.address, hotel.status) == (
        36.8101, -1.2901, "https://example.org/wd/1", "Fixture Avenue 4", "unverified")
    assert hotel.provenance() == {
        "source": "wikidata", "item_id": "Q900000001", "url": "https://www.wikidata.org/wiki/Q900000001",
        "licence": "CC0-1.0", "credit": "Wikidata", "fetched_at": "2026-12-08T10:00:00Z",
        "extract_version": "wikidata-venues/1",
    }
    assert hotel.version == "wikidata-venues/1+2026-12-08T10:00:00Z"
    # Two rows for one item: one venue, named by the most specific allowed class.
    museum = places["Q900000002"]
    assert (museum.wd_class, museum.subcategory, museum.website, museum.address) == (
        "Q207694", "museum", "https://example.org/wd/2", "10 Museum Hill Road")
    assert museum.name == "Fixture Sculpture Museum" and museum.name_lang == "en"


def test_swahili_label_when_there_is_no_english_one():
    park = shaped()["Q900000008"]
    assert (park.name, park.name_lang, park.category) == ("Bustani ya Fixture", "sw", "family")


def test_people_emails_images_and_planted_values_are_never_kept():
    places = shaped()
    assert "Q900000006" not in places  # class "human": not on the allow list
    assert "Q900000009" not in places  # no label
    kept = json.dumps([[p.fields(), p.raw_facts(), p.provenance()] for p in places.values()])
    for planted in ("planted", "Planted", "Founder", "Face.jpg", "+254", "@"):
        assert planted not in kept
    park = places["Q900000008"]
    assert park.website is None and park.address is None  # a mailto and an address with an email


# Subclass links read on Wikidata's public entity pages on 8 Dec 2026: (child, parent).
# Saved here so no test needs the network.
SUBCLASS_LINKS_CHECKED_8_DEC_2026 = [
    ("Q43501", "Q22698"),  # zoo -> park
    ("Q194195", "Q570116"),  # amusement park -> tourist attraction
]


def test_no_listed_parent_class_comes_before_its_listed_child():
    order = list(wikidata.CLASSES)
    for child, parent in SUBCLASS_LINKS_CHECKED_8_DEC_2026:
        if child in order and parent in order:
            assert order.index(child) < order.index(parent), f"{parent} is listed before its subclass {child}"
    assert "Q43501" in order and "Q22698" in order  # the zoo -> park pair is really covered


def _venue_rows(qid, classes):
    point = {"datatype": "http://www.opengis.net/ont/geosparql#wktLiteral", "type": "literal",
             "value": "Point(36.8 -1.29)"}
    return [{"item": {"type": "uri", "value": f"http://www.wikidata.org/entity/{qid}"},
             "labelEn": {"xml:lang": "en", "type": "literal", "value": "Fixture Venue"},
             "class": {"type": "uri", "value": f"http://www.wikidata.org/entity/{c}"},
             "coord": point} for c in classes]


def _shape_rows(rows):
    return {p.qid: p for p in wikidata.shape(rows, NAIROBI, "2026-12-08T10:00:00Z", "v")}


def test_a_zoo_that_is_also_a_park_is_stored_as_a_zoo():
    zoo = _shape_rows(_venue_rows("Q900000020", ["Q22698", "Q43501"]))["Q900000020"]
    assert (zoo.category, zoo.subcategory, zoo.wd_class) == ("family", "zoo", "Q43501")


def test_an_amusement_park_that_is_also_a_tourist_attraction_is_stored_as_an_amusement_park():
    park = _shape_rows(_venue_rows("Q900000021", ["Q570116", "Q194195"]))["Q900000021"]
    assert (park.category, park.subcategory, park.wd_class) == ("family", "amusement_park", "Q194195")


def test_an_item_that_is_only_a_tourist_attraction_is_not_kept_and_the_query_skips_the_class():
    assert _shape_rows(_venue_rows("Q900000022", ["Q570116"])) == {}
    assert "Q570116" not in wikidata.sparql_query(NAIROBI)


def test_closed_and_outside_the_box_items():
    places = shaped()
    assert "Q900000007" not in places  # outside the Nairobi box
    gone = places["Q900000005"]
    assert (gone.status, gone.closed_on) == ("closed_permanently", "2019-05-01")
    assert places["Q900000004"].closed_on == "2024-03-01"


# Matched, new, unsure, closed ---------------------------------------------------------------------

PLACES = [
    Venue("place-hotel", "Fixture City Hotel", 36.81, -1.29, "hospitality", "open"),
    Venue("place-bar", "Fixture Rooftop Bar", 36.82, -1.28, "drinks", "open"),  # 300 m from the item
    Venue("place-grill", "Fixture Grill House", 36.8, -1.27, "food", "open"),  # open; the item says closed
]


def test_each_item_ends_as_stated():
    places = shaped()
    out = wikidata.plan(places.values(), PLACES)
    r = out.result
    assert [(p.osm.key, p.other.key) for p in r.matched] == [("Q900000001", "place-hotel")]
    assert [p.qid for p in out.new] == ["Q900000002", "Q900000008"]
    unsure = {p.osm.key: p.reason for p in r.unsure}
    assert unsure == {"Q900000003": "weak_match", "Q900000004": "status_conflict"}
    assert [p.qid for p in out.closed_not_added] == ["Q900000005"]  # closed: never a new place


def test_a_taken_down_place_is_never_revived_under_a_new_item_id():
    removed = Venue("place-gone", "Fixture City Hotel", 36.81, -1.29, "hospitality", "open", blocked=True)
    out = wikidata.plan([shaped()["Q900000001"]], [removed])
    assert out.new == [] and out.result.matched == []
    assert [(p.osm.key, p.other.key) for p in out.result.skipped] == [("Q900000001", "place-gone")]


# Fetching: contact, robots.txt, back-off, partial replies ------------------------------------------


class FakeHttp:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls: list[tuple[str, dict]] = []

    def __call__(self, url, headers, timeout):
        self.calls.append((url, headers))
        return self.replies.pop(0)


def never(*_args, **_kwargs):
    raise AssertionError("no request may be sent")


ROBOTS_OK = Response(200, {}, b"User-agent: *\nDisallow: /bigdata\n")
GOOD = Response(200, {}, FIXTURE.read_bytes())


def test_a_missing_or_odd_contact_sends_nothing(tmp_path):
    for contact in (None, "", "  ", "Jane Doe", "a b@example.org"):
        with pytest.raises(wikidata.SourceSkipped):
            wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=contact, http=never)


def test_robots_txt_as_it_is_today_refuses_and_the_query_is_never_sent(tmp_path):
    http = FakeHttp([Response(200, {}, ROBOTS_TODAY)])
    with pytest.raises(wikidata.RobotsRefused):
        wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http)
    assert [u for u, _ in http.calls] == [wikidata.ROBOTS_URL]
    assert http.calls[0][1]["User-Agent"] == f"PlansyIngest/0.1 ({CONTACT}) python-urllib"
    assert not (tmp_path / "r.json").exists()


def test_a_429_waits_for_retry_after_then_the_reply_is_cached(tmp_path):
    http = FakeHttp([ROBOTS_OK, Response(429, {"retry-after": "7"}, b""), GOOD])
    waits: list[float] = []
    out = wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http, sleep=waits.append,
                         clock=lambda: 1_800_000_000.0)
    assert waits == [7.0]
    assert len(http.calls) == 3 and http.calls[1][0].startswith(wikidata.SPARQL_URL + "?query=")
    assert json.loads(out.read_text())["plansy"]["extract_version"] == "wikidata-venues/1"


def test_5xx_backs_off_and_gives_up_after_the_allowed_tries(tmp_path):
    http = FakeHttp([ROBOTS_OK] + [Response(503, {}, b"")] * wikidata.MAX_TRIES)
    waits: list[float] = []
    with pytest.raises(wikidata.FetchFailed):
        wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http, sleep=waits.append)
    assert waits == [10.0, 20.0, 40.0]


def test_a_long_retry_after_or_a_400_ends_the_run_without_hammering(tmp_path):
    http = FakeHttp([ROBOTS_OK, Response(429, {"retry-after": "3600"}, b"")])
    with pytest.raises(wikidata.FetchFailed):
        wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http, sleep=never)
    http = FakeHttp([ROBOTS_OK, Response(400, {}, b"bad query")])
    with pytest.raises(wikidata.FetchFailed):
        wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http, sleep=never)
    assert len(http.calls) == 2


def test_retry_after_as_an_http_date():
    assert wikidata.retry_after("Wed, 21 Oct 2026 07:28:30 GMT", 1_792_567_700.0) == 10.0


@pytest.mark.parametrize("body", [
    FIXTURE.read_bytes()[:400],  # cut off mid-stream: a time-out still answers 200
    b'{"head": {"vars": ["item"]}}',
    b"java.util.concurrent.TimeoutException",
])
def test_a_partial_reply_raises_and_nothing_is_cached(tmp_path, body):
    http = FakeHttp([ROBOTS_OK, Response(200, {}, body)])
    with pytest.raises(wikidata.PartialReply):
        wikidata.fetch(NAIROBI, tmp_path / "r.json", contact=CONTACT, http=http)
    assert list(tmp_path.iterdir()) == []


# The run: kill switch, contact, drift --------------------------------------------------------------


class FakeConn:
    def __init__(self):
        self.commits = 0

    def commit(self):
        self.commits += 1


def run(tmp_path, *, connect=never, **pull_kwargs):
    pullers = {"wikidata": lambda area: refresh.pull_wikidata(area, NAIROBI, tmp_path, **pull_kwargs)}
    return refresh.run_due(area="nairobi", data_dir=tmp_path, pullers=pullers, sources=["wikidata"], force=True,
                           connect=connect, marker=never)[0]


def test_a_stopped_source_makes_no_request_and_no_write(tmp_path):
    out = run(tmp_path, contact=CONTACT, source_check=lambda: "the 'wikidata' source is paused", http=never)
    assert out.state == "skipped" and "paused" in out.message
    assert RunLog(tmp_path / "refresh").records() == []  # stays due; no record, no snapshot
    assert list(tmp_path.iterdir()) == []
    assert refresh.exit_code([out]) == 0
    assert "skipped" in refresh.describe(out)


def test_a_missing_contact_makes_no_request_and_no_write(tmp_path):
    out = run(tmp_path, contact=None, source_check=lambda: None, http=never)
    assert out.state == "skipped" and "INGEST_CONTACT" in out.message
    assert refresh.exit_code([out]) == 0 and list(tmp_path.iterdir()) == []


def test_no_way_to_read_the_switch_fetches_nothing(tmp_path):
    out = run(tmp_path, contact=CONTACT, source_check=None, http=never)
    assert out.state == "skipped" and "source switch" in out.message


def test_robots_refusal_in_a_run_is_an_error_and_nothing_is_loaded(tmp_path):
    out = run(tmp_path, contact=CONTACT, source_check=lambda: None, http=FakeHttp([Response(200, {}, ROBOTS_TODAY)]))
    assert out.state == "error" and "robots.txt" in out.message
    assert refresh.exit_code([out]) == 3
    assert not RunLog(tmp_path / "refresh").snapshot_path("wikidata", "nairobi").exists()


def test_a_partial_reply_in_a_run_is_an_error_and_nothing_is_loaded(tmp_path):
    out = run(tmp_path, contact=CONTACT, source_check=lambda: None,
              http=FakeHttp([ROBOTS_OK, Response(200, {}, FIXTURE.read_bytes()[:300])]))
    assert out.state == "error" and "PartialReply" in out.message


def test_a_saved_reply_loads_monthly_with_the_drift_stop(tmp_path):
    applied = []
    conn = FakeConn()
    pullers = {"wikidata": lambda area: refresh.Pulled("v", refresh.pull_wikidata(
        area, NAIROBI, tmp_path, str(FIXTURE), source_check=lambda: None).snapshot, lambda c: applied.append(c))}
    first = refresh.run_due(area="nairobi", data_dir=tmp_path, pullers=pullers, connect=lambda: nullcontext(conn),
                            marker=lambda *a, **k: 0)
    wd = {o.source: o for o in first}["wikidata"]
    assert (wd.state, wd.total) == ("ok", 6)  # person, no-label and outside-the-box items dropped
    assert applied == [conn]
    assert refresh.SCHEDULE["wikidata"].interval.days == 30


def test_drift_stops_a_wikidata_run(tmp_path):
    seed = RunRecord("seed", "wikidata", "nairobi", "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00",
                     "ok", "seed", 100)
    RunLog(tmp_path / "refresh").append(seed)
    out = run(tmp_path, input_path=str(FIXTURE), source_check=lambda: None)
    assert out.state == "drift" and refresh.exit_code([out]) == 1


# The command line ----------------------------------------------------------------------------------


def test_cli_wikidata_dry_run_on_a_saved_reply(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["wikidata", "--dry-run", "--input", str(FIXTURE)]) == 0
    out = capsys.readouterr().out
    assert "Shaped 6 venues from Wikidata" in out and "Dry run" in out and "Wikidata (CC0)" in out


def test_cli_wikidata_dry_run_without_input_or_database_fetches_nothing(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(wikidata, "urllib_get", never)
    assert cli.main(["wikidata", "--dry-run"]) == 0
    assert "skipped" in capsys.readouterr().out


def test_cli_refresh_dry_run_with_a_saved_wikidata_reply(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    code = cli.main(["refresh", "--dry-run", "--source", "wikidata", "--wikidata-input", str(FIXTURE)])
    out = capsys.readouterr().out
    assert code == 0 and "wikidata  6 places" in out and "first run" in out


def test_cli_refresh_skip_does_not_change_the_exit_code(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("INGEST_CONTACT", raising=False)
    assert cli.main(["refresh", "--dry-run", "--source", "wikidata"]) == 0
    assert "wikidata  skipped" in capsys.readouterr().out


# The never-override and takedown rules -------------------------------------------------------------


def test_the_migration_ships_the_source_off_and_ranks_it_after_other_open_sources():
    sql = MIGRATION.read_text()
    row = re.search(r"insert into public.sources.*?on conflict", sql, re.S).group(0)
    assert "'wikidata'" in row and "'open'" in row and "true, true)" in row  # paused, fills_gaps_only
    assert re.search(r"order by private\.licence_rank\(pv\.licence_class\), s\.fills_gaps_only,\s+"
                     r"pv\.confidence desc nulls last, pv\.fetched_at desc", sql)


class ScriptedCursor:
    """Answers the loader's reads from a script and records every statement."""

    def __init__(self, answers):
        self.answers, self.sql, self.last = answers, [], None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.sql.append((sql, params))
        self.last = next((rows for key, rows in self.answers.items() if key in sql), [("new-id",)])

    def fetchone(self):
        return self.last[0] if self.last else None

    def fetchall(self):
        return self.last


class ScriptedConn:
    def __init__(self, answers):
        self.cur = ScriptedCursor(answers)

    def cursor(self):
        return self.cur


def writes(cur):
    return [s for s, _ in cur.sql if s.lstrip().split()[0] in ("INSERT", "UPDATE", "DELETE")]


def test_a_linked_taken_down_place_is_never_touched():
    hotel = shaped()["Q900000001"]
    conn = ScriptedConn({
        "FROM public.sources WHERE key = 'wikidata'": [("src", "open", False, False)],
        "e.system = 'wikidata'": [("Q900000001", "place-x", "removed", {"overture": "fixture-04"}, "open")],
        "evidence ->> 'wikidata_id'": [],
        "FROM public.places p": [],
    })
    report = wikidata.load_wikidata(conn, [hotel], NAIROBI)
    assert report.skipped_removed == 1 and report.refreshed == 0
    assert writes(conn.cur) == []


def test_a_stopped_source_writes_nothing_in_the_loader():
    conn = ScriptedConn({"FROM public.sources WHERE key = 'wikidata'": [("src", "open", True, False)]})
    with pytest.raises(wikidata.SourceSkipped):
        wikidata.load_wikidata(conn, list(shaped().values()), NAIROBI)
    assert len(conn.cur.sql) == 1


def test_closed_in_wikidata_on_a_linked_open_place_goes_to_review_and_files_no_status():
    grill = shaped()["Q900000004"]
    conn = ScriptedConn({
        "FROM public.sources WHERE key = 'wikidata'": [("src", "open", False, False)],
        "e.system = 'wikidata'": [("Q900000004", "place-g", "live", {"overture": "fixture-02"}, "open")],
        "evidence ->> 'wikidata_id'": [],
        "FROM public.places p": [],
        "INSERT INTO public.candidates": [("cand-1",)],
    })
    wikidata.load_wikidata(conn, [grill], NAIROBI)
    added = [p for s, p in conn.cur.sql if "INSERT INTO public.place_field_values" in s]
    assert added and "status" not in json.loads(added[0]["fields"])
    queued = [p for s, p in conn.cur.sql if "INSERT INTO public.verification_queue" in s]
    assert queued and "closure" in queued[0]["reasons"]


def test_new_places_carry_provenance_in_place_sources():
    museum = shaped()["Q900000002"]
    conn = ScriptedConn({
        "FROM public.sources WHERE key = 'wikidata'": [("src", "open", False, False)],
        "e.system = 'wikidata'": [],
        "evidence ->> 'wikidata_id'": [],
        "FROM public.places p": [],
    })
    report = wikidata.load_wikidata(conn, [museum], NAIROBI)
    assert report.new == 1
    src = [p for s, p in conn.cur.sql if "INSERT INTO public.place_sources" in s][0]
    assert (src["qid"], src["licence"], src["attribution"], src["fetched_at"], src["version"]) == (
        "Q900000002", "CC0-1.0", "Wikidata", "2026-12-08T10:00:00Z", "wikidata-venues/1+2026-12-08T10:00:00Z")
    raw = json.loads(src["raw"])
    assert raw["url"] == "https://www.wikidata.org/wiki/Q900000002" and raw["extract_version"] == "wikidata-venues/1"
    insert = [s for s, _ in conn.cur.sql if "INSERT INTO public.places" in s][0]
    assert "jsonb_build_object('wikidata'" in insert  # place_external_ids follows source_ids (trigger)
