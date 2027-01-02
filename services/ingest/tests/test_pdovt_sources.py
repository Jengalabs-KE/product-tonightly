"""Weekly Overture and OpenStreetMap: due dates, unchanged releases, the kill switch, the Geofabrik
extract, polite downloads, takedowns and provenance. Saved fixtures and fakes only: no network, no
database. The database half is in test_pdovt_db.py."""

from __future__ import annotations

import hashlib
import io
import json
import urllib.error
from contextlib import nullcontext
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

import tonightly_ingest.__main__ as overture_cli
from tonightly_ingest import cli, geofabrik, going_out, load, osm, overture, polite, refresh, switch
from tonightly_ingest.areas import AREAS
from tonightly_ingest.match import Venue, match
from tonightly_ingest.refresh import Pulled, RunLog

FIXTURES = Path(__file__).parent / "fixtures"
GEOFABRIK_XML = FIXTURES / "geofabrik_sample.osm"
OVERPASS_JSON = FIXTURES / "osm_overpass_sample.json"
OVERTURE_NDJSON = FIXTURES / "overture_places_sample.ndjson"
README = Path(__file__).resolve().parent.parent / "README.md"
NAIROBI = AREAS["nairobi"]
T0 = datetime(2026, 12, 1, 6, 0, tzinfo=UTC)
KENYA = "https://download.geofabrik.de/africa/kenya-latest.osm.pbf"
GEOFABRIK_ROBOTS_8_DEC = """User-agent: *
Disallow: *.osm.pbf
Disallow: *.osm.bz2
Disallow: *.osc.gz
Disallow: *.shp.zip
Disallow: state.txt
Disallow: *.state.txt
Disallow: *updates*
Disallow: *.md5
"""


def never(*args, **kwargs):
    raise AssertionError("this must not be called: the source is stopped or unchanged")


# A fake world for the refresh job ---------------------------------------------------------------


class Clock:
    def __init__(self):
        self.now = T0

    def __call__(self):
        return self.now


class FakeConn:
    def __init__(self):
        self.commits = 0

    def commit(self):
        self.commits += 1


class World:
    def __init__(self, tmp_path: Path):
        self.data_dir = tmp_path
        self.clock = Clock()
        self.conn = FakeConn()
        self.release = "2026-11-18.0"
        self.pulls: list[tuple[str, str | None]] = []
        self.probes: list[str] = []
        self.applied: list[str] = []
        self.marked: list[str] = []
        self.stopped: set[str] = set()  # the switch, as the gate reads it
        self.flip_before_load: set[str] = set()  # the switch is flipped after the download
        self.snap = {"osm": {f"node/{i}": "a" for i in range(20)}, "overture": {f"ov/{i}": "a" for i in range(20)}}

    def gate(self, source):
        return f"the {source!r} source is paused in public.sources" if source in self.stopped else None

    def probe(self, area):
        self.probes.append(area)
        return self.release

    def puller(self, source):
        def pull(area, release=None):
            if source in self.stopped:
                raise AssertionError(f"{source} was pulled although its switch is off")
            self.pulls.append((source, release))
            version = release or (self.release if source == "overture" else "osm-v")
            return Pulled(version, dict(self.snap[source]), lambda conn: self.load(source), "2026-12-01")

        return pull

    def load(self, source):
        if source in self.flip_before_load:
            raise switch.SourceStopped(f"the {source!r} source is paused or opted out in public.sources")
        self.applied.append(source)
        return "loaded"

    def marker(self, conn, source, vanished, *, run_id, version):
        self.marked.append(source)
        return len(vanished)

    def run(self, **kw):
        kw.setdefault("connect", lambda: nullcontext(self.conn))
        return {o.source: o for o in refresh.run_due(
            area="nairobi", data_dir=self.data_dir, pullers={s: self.puller(s) for s in ("osm", "overture")},
            clock=self.clock, marker=self.marker, gate=self.gate, probes={"overture": self.probe}, **kw)}

    def records(self):
        return RunLog(self.data_dir / "refresh").records()


@pytest.fixture()
def world(tmp_path):
    return World(tmp_path)


# Weekly Overture ----------------------------------------------------------------------------------


@pytest.mark.parametrize(("days", "seconds", "expected"), [(7, -1, "fresh"), (7, 0, "due"), (8, 0, "due"),
                                                           (8, 1, "late")])
def test_overture_is_checked_weekly_and_late_after_eight_days(days, seconds, expected):
    assert refresh.freshness("overture", T0, T0 + timedelta(days=days, seconds=seconds)) == expected
    assert refresh.SCHEDULE["overture"].interval == timedelta(days=7)


def test_an_unchanged_release_downloads_nothing_and_is_a_good_run(world):
    assert world.run()["overture"].state == "ok"  # first run: no last release to compare, so it pulls
    world.pulls.clear()
    world.applied.clear()
    world.marked.clear()
    world.snap["overture"] = {}  # if it were pulled, everything would look vanished and drift

    world.clock.now = T0 + timedelta(days=7, hours=1)
    out = world.run(sources=["overture"])
    o = out["overture"]
    assert o.state == "unchanged"
    assert world.pulls == [] and world.applied == [] and world.marked == []  # no download, load or mark
    rec = world.records()[-1]
    assert (rec.status, rec.version, rec.total, rec.drift_percent, rec.marked) == ("ok", "2026-11-18.0", 20, 0.0, 0)
    assert refresh.exit_code(out.values()) == 0
    assert "unchanged" in refresh.describe(o)

    world.clock.now = T0 + timedelta(days=8)  # the unchanged check counts: Overture is not due again yet
    assert world.run(sources=["overture"])["overture"].state == "not_due"


def test_a_new_release_is_pulled_once_with_the_probed_name(world):
    world.run()
    world.pulls.clear()
    world.probes.clear()
    world.release = "2026-12-17.0"
    world.clock.now = T0 + timedelta(days=7, hours=1)
    out = world.run(sources=["overture"])
    assert out["overture"].state == "ok"
    assert world.probes == ["nairobi"]  # the bucket listing is read once
    assert world.pulls == [("overture", "2026-12-17.0")]  # and the pull does not ask again
    assert world.records()[-1].version == "2026-12-17.0"


# The kill switch ----------------------------------------------------------------------------------


@pytest.mark.parametrize(("stopped", "running"), [("osm", "overture"), ("overture", "osm")])
def test_a_stopped_source_makes_no_request_and_no_write_and_the_other_runs(world, stopped, running):
    world.stopped = {stopped}
    if stopped == "overture":
        world.probe = never  # not even the release listing is read
    out = world.run()
    assert out[stopped].state == "skipped" and "paused" in out[stopped].message
    assert out[running].state == "ok"
    assert [s for s, _ in world.pulls] == [running]
    assert world.applied == [running] and world.marked == [running]
    assert refresh.exit_code(out.values()) == 0
    statuses = {r.source: r.status for r in world.records()}
    assert statuses == {stopped: "skipped", running: "ok"}
    assert not (world.data_dir / "refresh" / f"{stopped}-nairobi.snapshot.json").exists()
    assert "SKIPPED" in refresh.describe(out[stopped])


def test_a_skipped_run_does_not_count_for_the_timetable(world):
    world.stopped = {"osm"}
    world.run()
    world.stopped = set()
    world.clock.now = T0 + timedelta(hours=1)
    assert world.run()["osm"].state == "ok"  # still due: the skip was not a good run


@pytest.mark.parametrize("source", ["osm", "overture"])
def test_a_switch_flipped_between_download_and_load_writes_nothing(world, source):
    world.flip_before_load = {source}
    out = world.run()
    assert out[source].state == "skipped" and "stopped before the load" in out[source].message
    assert source not in world.applied and source not in world.marked
    assert not (world.data_dir / "refresh" / f"{source}-nairobi.snapshot.json").exists()
    other = "overture" if source == "osm" else "osm"
    assert out[other].state == "ok"


def test_the_databases_own_refusal_counts_as_stopped():
    class Refused(Exception):
        sqlstate = "55000"

    assert switch.is_stopped_error(Refused()) and switch.is_stopped_error(switch.SourceStopped())
    assert not switch.is_stopped_error(ValueError())


class SwitchCursor:
    def __init__(self, db):
        self.db = db

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def execute(self, sql, params=None):
        self.db.statements.append(sql)
        self.sql, self.params = sql, params

    def fetchone(self):
        key = self.params[0] if self.params else "wikidata"  # Wikidata's own switch read takes no parameter
        return ("src-" + key, "odbl" if key == "osm" else "permissive", key in self.db.paused, False)

    def fetchall(self):
        return []


class SwitchDb:
    """Answers the switch read; any other statement is recorded so a test can see nothing was written."""

    def __init__(self, paused=()):
        self.paused = set(paused)
        self.statements: list[str] = []

    def cursor(self):
        return SwitchCursor(self)

    def rollback(self):
        pass

    def commit(self):
        raise AssertionError("nothing may be committed")

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_both_loaders_refuse_a_stopped_source_before_any_write():
    db = SwitchDb(paused={"osm", "overture"})
    with pytest.raises(switch.SourceStopped):
        load.load_overture(db, [], "r")
    with pytest.raises(switch.SourceStopped, match="paused or opted out"):
        osm.load_osm(db, [], NAIROBI, "v")
    assert len(db.statements) == 2 and all(s.startswith("SELECT id, licence_class, paused") for s in db.statements)
    assert all(s.endswith("FOR SHARE") for s in db.statements)  # a pause waits for a running load


def test_the_gate_without_a_database_lets_only_saved_files_run():
    gate = switch.make_gate(None, lambda s: s == "osm")
    assert gate("osm") is None
    assert "no database" in gate("overture")
    db = SwitchDb(paused={"overture"})
    gate = switch.make_gate(lambda: db)
    assert gate("osm") is None and "paused" in gate("overture")


def stop_network(monkeypatch):
    monkeypatch.setattr(overture, "latest_release", never)
    monkeypatch.setattr(overture, "extract_area", never)
    monkeypatch.setattr(osm, "fetch_overpass", never)
    monkeypatch.setattr(geofabrik, "download", never)
    monkeypatch.setattr(polite, "fetch", never)


@pytest.mark.parametrize("command", [
    ["overture", "--area", "nairobi"],
    ["overture", "--area", "nairobi", "--dry-run"],
])
def test_the_overture_command_stops_before_any_request(monkeypatch, capsys, command):
    stop_network(monkeypatch)
    db = SwitchDb(paused={"overture"})
    monkeypatch.setattr(overture_cli.psycopg, "connect", lambda *a, **k: db)
    assert overture_cli.main([*command, "--db-url", "postgresql://fake"]) == 0
    assert "Overture skipped" in capsys.readouterr().out


@pytest.mark.parametrize("fetch", ["geofabrik", "overpass"])
def test_the_osm_command_stops_before_any_request(monkeypatch, capsys, tmp_path, fetch):
    stop_network(monkeypatch)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    db = SwitchDb(paused={"osm"})
    monkeypatch.setattr(cli.psycopg, "connect", lambda *a, **k: db)
    assert cli.main(["osm", "--fetch", fetch, "--db-url", "postgresql://fake"]) == 0
    assert "OpenStreetMap skipped" in capsys.readouterr().out
    assert not list(tmp_path.iterdir())


def test_the_refresh_command_skips_every_stopped_source_without_a_request(monkeypatch, capsys, tmp_path):
    stop_network(monkeypatch)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    db = SwitchDb(paused={"osm", "overture", "wikidata"})
    monkeypatch.setattr(cli.psycopg, "connect", lambda *a, **k: db)
    assert cli.main(["refresh", "--db-url", "postgresql://fake"]) == 0
    out = capsys.readouterr().out
    assert "osm       SKIPPED" in out and "overture  SKIPPED" in out
    assert "wikidata  skipped: the 'wikidata' source is paused" in out


def test_a_switch_that_cannot_be_read_fails_the_source_and_is_not_a_drift_stop(tmp_path):
    def gate(source):
        raise OSError("database is down")

    out = refresh.run_due(area="nairobi", data_dir=tmp_path, pullers={"osm": never, "overture": never},
                          sources=["osm", "overture"], gate=gate, connect=never, marker=never)
    assert [o.state for o in out] == ["error", "error"]
    assert refresh.exit_code(out) == 3


def test_the_osm_download_is_off_by_config_and_says_why(monkeypatch, tmp_path):
    monkeypatch.setattr(geofabrik, "download", never)
    conf = geofabrik.config()["osm"]
    assert conf["automatic_download"] is False and "robots.txt" in conf["why_off"]
    with pytest.raises(geofabrik.DownloadOff, match="robots.txt"):
        refresh.osm_extract("nairobi", NAIROBI, tmp_path)


def test_a_config_off_source_is_skipped_by_the_job_not_failed(tmp_path, monkeypatch):
    monkeypatch.setattr(geofabrik, "download", never)
    pullers = refresh.make_pullers(NAIROBI, tmp_path, overture_input=str(OVERTURE_NDJSON))
    out = {o.source: o for o in refresh.run_due(area="nairobi", data_dir=tmp_path, pullers=pullers, dry_run=True)}
    assert out["osm"].state == "skipped" and out["overture"].state == "dry_run"


# The Geofabrik extract reads into the same places as Overpass ----------------------------------------


def test_the_geofabrik_extract_shapes_into_the_same_places_as_overpass():
    els, _ = geofabrik.read_elements(GEOFABRIK_XML, NAIROBI)
    from_file = {p.osm_id: p for p in osm.shape(els, NAIROBI, "v")}
    ov_els, _ = osm.read_elements(OVERPASS_JSON)
    from_overpass = {p.osm_id: p for p in osm.shape(ov_els, NAIROBI, "v")}
    assert sorted(from_file) == sorted(from_overpass)
    for key, p in from_overpass.items():
        q = from_file[key]
        assert (q.name, q.category, q.subcategory, q.lng, q.lat, q.status) == (
            p.name, p.category, p.subcategory, p.lng, p.lat, p.status)
        assert q.fields() == p.fields()
        assert q.raw_facts == p.raw_facts  # personal tags in the file are dropped, so the kept tags agree
    assert refresh.snapshot_osm(from_file.values()) == refresh.snapshot_osm(from_overpass.values())


def test_the_file_reader_keeps_type_id_point_and_tags_only():
    els, version = geofabrik.read_elements(GEOFABRIK_XML, NAIROBI)
    assert version  # a label, never empty
    assert all(set(e) <= {"type", "id", "lat", "lon", "center", "tags"} for e in els)
    assert "relation" not in {e["type"] for e in els}  # relations are not read (a known limit)
    text = json.dumps(els)
    assert "fixture-mapper" not in text and "777" not in text  # no user name or changeset


def test_the_job_reads_a_saved_geofabrik_file(tmp_path):
    pulled = refresh.pull_osm("nairobi", NAIROBI, tmp_path, str(GEOFABRIK_XML))
    assert len(pulled.snapshot) == 7 and pulled.fetched_at


# Polite downloads --------------------------------------------------------------------------------


class Res(io.BytesIO):
    def __init__(self, body: bytes, headers: dict | None = None):
        super().__init__(body)
        self.headers = headers or {}


class FakeHttp:
    """url -> list of answers (bytes, (bytes, headers) or an HTTP status code), served in order."""

    def __init__(self, routes):
        self.routes = {k: list(v) for k, v in routes.items()}
        self.calls: list[tuple[str, dict]] = []

    def __call__(self, req, timeout=None):
        url = req.full_url
        self.calls.append((url, dict(req.header_items())))
        answers = self.routes.get(url)
        if not answers:
            raise AssertionError(f"unexpected request {url}")
        answer = answers.pop(0) if len(answers) > 1 else answers[0]
        if isinstance(answer, int):
            raise urllib.error.HTTPError(url, answer, "fake", {"Retry-After": "7"} if answer == 429 else {}, None)
        body, headers = answer if isinstance(answer, tuple) else (answer, {})
        return Res(body, headers)

    def urls(self):
        return [u for u, _ in self.calls]


PBF = b"fake pbf bytes for the test"
PBF_MD5 = hashlib.md5(PBF).hexdigest()  # noqa: S324


def routes(robots="User-agent: *\nDisallow:\n", pbf=PBF, md5=PBF_MD5):
    return {
        "https://download.geofabrik.de/robots.txt": [robots.encode()],
        KENYA + ".md5": [f"{md5}  kenya-latest.osm.pbf\n".encode()],
        KENYA: [(pbf, {"Last-Modified": "Mon, 07 Dec 2026 20:00:00 GMT"})],
    }


def test_robots_refusal_stops_the_source_before_the_file_is_asked_for(tmp_path):
    http = FakeHttp(routes(robots=GEOFABRIK_ROBOTS_8_DEC))
    with pytest.raises(polite.RobotsRefused):
        geofabrik.download(KENYA, tmp_path, http=http, sleep=never)
    assert http.urls() == ["https://download.geofabrik.de/robots.txt"]
    assert not list(tmp_path.iterdir())


def test_a_download_has_a_clear_user_agent_with_no_personal_contact(tmp_path):
    http = FakeHttp(routes())
    got = geofabrik.download(KENYA, tmp_path, http=http, sleep=never, now="2026-12-08T00:00:00Z")
    assert got.downloaded and got.md5 == PBF_MD5 and got.path.read_bytes() == PBF
    agents = {h.get("User-agent") for _, h in http.calls}
    assert agents == {polite.USER_AGENT}
    assert "@" not in polite.USER_AGENT and "plansy-ingest" in polite.USER_AGENT
    assert http.urls().count(KENYA) == 1  # one download per run


def test_an_unchanged_file_is_not_downloaded_again(tmp_path):
    geofabrik.download(KENYA, tmp_path, http=FakeHttp(routes()), sleep=never)
    again = FakeHttp(routes())
    got = geofabrik.download(KENYA, tmp_path, http=again, sleep=never)
    assert not got.downloaded and KENYA not in again.urls()  # the published checksum matched our copy


def test_a_changed_checksum_asks_with_if_modified_since_and_a_304_keeps_our_copy(tmp_path):
    geofabrik.download(KENYA, tmp_path, http=FakeHttp(routes()), sleep=never)
    r = routes(md5="0" * 32)
    r[KENYA] = [304]
    http = FakeHttp(r)
    got = geofabrik.download(KENYA, tmp_path, http=http, sleep=never)
    assert not got.downloaded and got.md5 == PBF_MD5
    sent = dict(http.calls[-1][1])
    assert sent.get("If-modified-since") == "Mon, 07 Dec 2026 20:00:00 GMT"


def test_a_bad_checksum_loads_nothing_and_keeps_no_file(tmp_path):
    http = FakeHttp(routes(md5="f" * 32))
    with pytest.raises(geofabrik.ChecksumMismatch):
        geofabrik.download(KENYA, tmp_path, http=http, sleep=never)
    assert not list(tmp_path.iterdir())


def test_a_bad_checksum_ends_the_job_as_an_error_with_nothing_loaded(tmp_path, monkeypatch):
    def bad(*a, **k):
        raise geofabrik.ChecksumMismatch("checksum is not the published one")

    monkeypatch.setattr(refresh, "osm_extract", bad)
    loaded = []
    out = refresh.run_due(area="nairobi", data_dir=tmp_path, sources=["osm"], connect=lambda: nullcontext(FakeConn()),
                          pullers=refresh.make_pullers(NAIROBI, tmp_path), marker=lambda *a, **k: loaded.append(1))
    assert out[0].state == "error" and "checksum" in out[0].message and loaded == []


def test_back_off_on_429_and_5xx_then_success(tmp_path):
    r = routes()
    r[KENYA] = [429, 503, (PBF, {})]
    http = FakeHttp(r)
    waits: list[float] = []
    got = geofabrik.download(KENYA, tmp_path, http=http, sleep=waits.append)
    assert got.downloaded and waits == [7.0, 60.0]  # Retry-After honoured, then the growing wait


def test_back_off_gives_up_after_a_few_tries():
    http = FakeHttp({"https://example.org/x": [500]})
    waits: list[float] = []
    with pytest.raises(urllib.error.HTTPError):
        polite.fetch("https://example.org/x", http=http, sleep=waits.append)
    assert len(http.calls) == polite.TRIES and len(waits) == polite.TRIES - 1


@pytest.mark.parametrize(("path", "allowed"), [
    ("/africa/kenya-latest.osm.pbf", False), ("/africa/kenya-latest.osm.pbf.md5", False),
    ("/africa/kenya.html", True), ("/index-v1.json", True), ("/africa/kenya-updates/000.osc.gz", False),
])
def test_robots_rules_read_wildcards_as_rfc_9309_does(path, allowed):
    assert polite.robots_allows(GEOFABRIK_ROBOTS_8_DEC, "https://download.geofabrik.de" + path) is allowed


def test_robots_longest_rule_wins_and_our_own_group_beats_the_star_group():
    text = "User-agent: *\nDisallow: /\n\nUser-agent: plansy-ingest\nDisallow: /private\nAllow: /private/open$\n"
    assert polite.robots_allows(text, "https://x.org/data.pbf")
    assert not polite.robots_allows(text, "https://x.org/private/a")
    assert polite.robots_allows(text, "https://x.org/private/open")
    assert not polite.robots_allows("User-agent: *\nDisallow: /\n", "https://x.org/a")


def test_a_missing_robots_txt_allows_and_an_unreadable_one_stops():
    polite.check_robots("https://x.org/f", http=FakeHttp({"https://x.org/robots.txt": [404]}), sleep=never)
    with pytest.raises(urllib.error.HTTPError):
        polite.check_robots("https://x.org/f", http=FakeHttp({"https://x.org/robots.txt": [503]}),
                            sleep=lambda s: None)


# Takedowns ---------------------------------------------------------------------------------------


def test_a_new_id_that_is_certainly_a_removed_place_is_never_new():
    removed = Venue("place-removed", "Fixture Rooftop Bar", 36.82, -1.28, "drinks", blocked=True)
    twin = Venue("ov-new-id", "Fixture Rooftop Bar", 36.82001, -1.28001, "drinks")
    elsewhere = Venue("ov-other", "Fixture Garden Cafe", 36.86, -1.31, "food")
    result = match([twin, elsewhere], [removed])
    assert [p.osm.key for p in result.skipped] == ["ov-new-id"]
    assert [v.key for v in result.new] == ["ov-other"]


class ScriptCursor:
    """Answers the Overture loader's statements from a script; records every statement."""

    def __init__(self, db):
        self.db = db
        self.last = None

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def execute(self, sql, params=None):
        self.db.statements.append((sql, params))
        self.last = sql

    def copy(self, sql):
        db = self.db

        class Copy:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def write_row(self, row):
                db.staged.append(row[0])

        return Copy()

    def fetchone(self):
        if "FROM public.sources" in self.last:
            return ("src-overture", "permissive", False, False)
        return ("cand-1",)

    def fetchall(self):
        s = self.last
        if s == load.DROP_BLOCKED:
            return [(i,) for i in self.db.blocked_ids]
        if s == load.UNSEEN:
            return self.db.unseen
        if s == load.BLOCKED_NEAR:
            return self.db.blocked_near
        if "SELECT overture_id FROM stage_overture" in s:
            return [(i,) for i in self.db.staged if i not in self.db.blocked_ids and i not in self.db.dropped()]
        return []


class ScriptDb:
    def __init__(self):
        self.statements: list = []
        self.staged: list[str] = []
        self.blocked_ids: list[str] = []
        self.unseen: list[tuple] = []
        self.blocked_near: list[tuple] = []

    def cursor(self):
        return ScriptCursor(self)

    def dropped(self):
        return {i for sql, p in self.statements if sql.startswith("DELETE FROM stage_overture WHERE") for i in p[0]}

    def sql(self):
        return [s for s, _ in self.statements]


def row(oid, name, lng, lat):
    return overture.PlaceRow(oid, name, "drinks", "bar", lng, lat, None, None, "KE", None, None, 0.9, "open",
                             "CDLA-Permissive-2.0", overture.BASE_ATTRIBUTION, {"release": "r"})


def test_the_overture_loader_drops_removed_and_held_places_before_the_upsert():
    db = ScriptDb()
    db.blocked_ids = ["ov-removed"]
    report = load.load_overture(db, [row("ov-removed", "Gone Bar", 36.8, -1.3), row("ov-live", "Live Bar", 36.9, -1.2)],
                                "r", "2026-12-08T00:00:00Z")
    sql = db.sql()
    assert sql.index(load.DROP_BLOCKED) < sql.index(load.UPSERT_PLACES)  # dropped first, never updated
    assert "admin_takedown_hold('places', p.id)" in load.DROP_BLOCKED and "place_external_ids" in load.DROP_BLOCKED
    assert "listing_status = 'removed'" in load.DROP_BLOCKED
    assert (report.upserted, report.skipped_removed) == (1, 1)
    assert "set_config('tonightly.source', 'overture', true)" in sql[1]  # values are filed under Overture
    # The source's name is taken off again before the going-out rule looks at what was loaded.
    assert ("SELECT set_config('tonightly.source', '', true)") == sql[-3]
    assert sql[-2:] == [going_out.ONE_LOAD_SQL, going_out.PART_SQL]
    assert dict(db.statements)[load.UPSERT_SOURCES] == {"fetched_at": "2026-12-08T00:00:00Z"}


def test_the_overture_loader_pins_a_certain_twin_and_sends_an_unsure_one_to_a_person():
    db = ScriptDb()
    db.unseen = [("ov-twin", "Fixture Rooftop Bar", 36.82001, -1.28001, "drinks", "open", None, None),
                 ("ov-maybe", "Fixture Rooftop Lounge", 36.8203, -1.28, "drinks", "open", None, None),
                 ("ov-fresh", "Fixture Garden Cafe", 36.86, -1.31, "food", "open", None, None)]
    db.blocked_near = [("place-removed", "Fixture Rooftop Bar", 36.82, -1.28, "drinks", "open", None, None)]
    rows = [row("ov-twin", "Fixture Rooftop Bar", 36.82001, -1.28001),
            row("ov-maybe", "Fixture Rooftop Lounge", 36.8203, -1.28),
            row("ov-fresh", "Fixture Garden Cafe", 36.86, -1.31)]
    report = load.load_overture(db, rows, "r")
    pins = [p for s, p in db.statements if s == load.PIN_ID]
    assert pins == [{"place_id": "place-removed", "id": "ov-twin"}]
    assert "ov-twin" in db.dropped() and "ov-fresh" not in db.dropped()
    assert report.twins_pinned == 1
    held = [p for s, p in db.statements if s == load.INSERT_CANDIDATE]
    assert len(held) == report.held_for_review == 1
    assert "ov-maybe" in db.dropped()  # not added: a person decides
    for p in held:
        ev = json.loads(p["evidence"])
        assert ev["possible_place"]["removed_or_held"] is True and ev["overture_id"] in db.dropped()


def test_the_osm_loader_rule_for_taken_down_places_is_kept():
    # Linked records of a removed or held place are skipped; removed and held places are targets, so a
    # new OSM ID cannot come back as a new place (osm.PLACES_SQL).
    assert "private.admin_takedown_hold('places', p.id) IS NOT NULL" in osm.PLACES_SQL
    assert "b.blocked OR" in osm.PLACES_SQL


# Provenance and personal data ------------------------------------------------------------------------


def test_every_osm_record_carries_provenance_and_no_personal_tag():
    els, _ = geofabrik.read_elements(GEOFABRIK_XML, NAIROBI)
    places = list(osm.shape(els, NAIROBI, "2026-12-07T20:00:00Z"))
    for p in places:
        assert p.osm_id and p.licence == "ODbL-1.0" and "OpenStreetMap contributors" in p.attribution
        assert p.raw_facts["version"] == "2026-12-07T20:00:00Z" and p.raw_facts["url"].endswith(p.osm_id)
        tags = p.raw_facts["tags"]
        assert not {"note", "fixme", "contact:person", "user", "uid", "changeset"} & set(tags)
    params = osm._params(places[0], place_id="x", version="v", fetched_at="2026-12-08T00:00:00Z")
    assert {"osm_id", "licence", "attribution", "version", "fetched_at", "raw"} <= set(params)
    assert "fetched_at" in osm.UPSERT_SOURCE and "'osm'" in osm.UPSERT_SOURCE


@pytest.mark.parametrize("key", ["note", "fixme", "FIXME", "contact:person", "contact:name", "owner", "operator:person",
                                 "note:en", "created_by", "user", "changeset"])
def test_personal_and_mapper_tags_are_dropped(key):
    assert key not in osm.venue_tags({key: "x", "name": "Fixture Bar", "amenity": "bar"})


@pytest.mark.parametrize("key", ["name", "amenity", "opening_hours", "contact:phone", "website", "operator:type",
                                 "addr:street", "brand", "contact:instagram"])
def test_venue_tags_are_kept(key):
    assert key in osm.venue_tags({key: "x"})


def test_every_overture_record_carries_provenance(src_con):
    rows = overture.transform(src_con, NAIROBI, "2026-11-18.0")
    for r in rows:
        values = dict(zip(load.STAGE_COLUMNS, load._stage_values(r, "2026-11-18.0"), strict=True))
        assert values["overture_id"] and values["licence"] and values["release"] == "2026-11-18.0"
        assert values["attribution"].startswith("Overture Maps Foundation, overturemaps.org")
        assert json.loads(values["raw_facts"])["release"] == "2026-11-18.0"
    grill = next(r for r in rows if r.overture_id == "fixture-02")
    assert "opensource.foursquare.com/places-notice-txt" in grill.attribution
    for col in ("'overture'", "s.overture_id", "s.licence", "s.attribution", "fetched_at", "s.release"):
        assert col in load.UPSERT_SOURCES


# The README's weekly command ---------------------------------------------------------------------------


def test_the_readme_names_the_weekly_command_the_switch_and_the_takedown_path():
    text = README.read_text()
    assert "python -m tonightly_ingest.cli refresh --area nairobi" in text
    assert "UPDATE public.sources SET paused = true WHERE key = 'overture'" in text
    assert "UPDATE public.sources SET paused = false WHERE key = 'osm'" in text
    assert "admin_takedown_act" in text and "admin_remove_listing" in text


def test_the_weekly_command_runs_as_a_dry_run_on_saved_inputs(capsys, tmp_path, monkeypatch):
    stop_network(monkeypatch)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    code = cli.main(["refresh", "--area", "nairobi", "--dry-run", "--osm-input", str(GEOFABRIK_XML),
                     "--overture-input", str(OVERTURE_NDJSON)])
    out = capsys.readouterr().out
    assert code == 0, out
    assert "osm       7 places" in out and "overture" in out and "dry run" in out
    assert "Overture Maps Foundation, overturemaps.org" in out
    assert not (tmp_path / "refresh").exists()  # a dry run writes nothing
