"""The open data timetable: counts, due dates, run record, drift exit codes and the "may have closed"
mark. No network and no database: saved extracts, a fixed clock and a recording stand-in for the
database. The database form of the mark is in test_refresh_db.py."""

import json
from contextlib import nullcontext
from datetime import UTC, datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from tonightly_ingest import cli, osm, overture, refresh
from tonightly_ingest.areas import AREAS
from tonightly_ingest.refresh import Pulled, RunLog, RunRecord

FIXTURES = Path(__file__).parent / "fixtures"
OSM_OLD = FIXTURES / "osm_overpass_sample.json"
OSM_NEW = FIXTURES / "osm_overpass_new.json"
OVERTURE_OLD = FIXTURES / "overture_places_sample.ndjson"
NAIROBI = AREAS["nairobi"]

T0 = datetime(2026, 12, 1, 6, 0, tzinfo=UTC)


def osm_snapshot(path: Path) -> dict[str, str]:
    elements, version = osm.read_elements(path)
    return refresh.snapshot_osm(osm.shape(elements, NAIROBI, version))


def overture_snapshot(path: Path) -> dict[str, str]:
    con = duckdb.connect()
    con.execute(f"CREATE TABLE src AS SELECT * FROM read_json('{path}', format = 'newline_delimited')")
    return refresh.snapshot_overture(overture.transform(con, NAIROBI, "fixture"))


# Added, changed and vanished -----------------------------------------------------------------------


def test_added_changed_vanished_counts_on_saved_osm_extracts():
    diff = refresh.diff_snapshots(osm_snapshot(OSM_OLD), osm_snapshot(OSM_NEW))
    # New extract: two venues have new facts (rooftop bar hours, grill house website), two are gone
    # (dance club, hills resort), three are new (corner cafe, lantern pub, pocket park).
    assert diff.counts() == {"added": 3, "changed": 2, "vanished": 2}
    assert diff.added == ("node/1012", "node/1013", "way/2014")
    assert diff.changed == ("node/1001", "way/2002")
    assert diff.vanished == ("node/1003", "node/1006")


def test_added_changed_vanished_counts_on_saved_overture_extracts(tmp_path):
    lines = [json.loads(x) for x in OVERTURE_OLD.read_text().splitlines() if x.strip()]
    new_lines = [row for row in lines if row["id"] != "fixture-02"]  # gone
    for row in new_lines:
        if row["id"] == "fixture-01":
            row["names"]["primary"] = "Fixture Rooftop Bar and Grill"  # changed
    added = json.loads(json.dumps(next(row for row in lines if row["id"] == "fixture-03")))
    added["id"], added["names"]["primary"] = "fixture-new", "Fixture Brand New Lounge"  # added
    new_path = tmp_path / "new.ndjson"
    new_path.write_text("\n".join(json.dumps(row) for row in [*new_lines, added]) + "\n")

    diff = refresh.diff_snapshots(overture_snapshot(OVERTURE_OLD), overture_snapshot(new_path))
    assert diff.added == ("fixture-new",)
    assert diff.changed == ("fixture-01",)
    assert diff.vanished == ("fixture-02",)


def test_same_extract_twice_has_no_changes():
    snap = osm_snapshot(OSM_OLD)
    assert refresh.diff_snapshots(snap, osm_snapshot(OSM_OLD)).counts() == {"added": 0, "changed": 0, "vanished": 0}


def test_extract_version_alone_is_not_a_change():
    elements, _ = osm.read_elements(OSM_OLD)
    a = refresh.snapshot_osm(osm.shape(elements, NAIROBI, "2026-12-01T00:00:00Z"))
    b = refresh.snapshot_osm(osm.shape(elements, NAIROBI, "2026-12-08T00:00:00Z"))
    assert refresh.diff_snapshots(a, b).counts() == {"added": 0, "changed": 0, "vanished": 0}


# Due dates ----------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("source", "days", "seconds", "expected"),
    [
        ("osm", 7, -1, "fresh"),  # one second short of a week
        ("osm", 7, 0, "due"),  # a week to the second
        ("osm", 8, 0, "due"),  # at the 8 day limit it is not yet late
        ("osm", 8, 1, "late"),  # one second past the limit
        ("overture", 7, -1, "fresh"),  # Overture is checked weekly too (pdovt)
        ("overture", 7, 0, "due"),
        ("overture", 8, 0, "due"),
        ("overture", 8, 1, "late"),
        ("wikidata", 30, -1, "fresh"),
        ("wikidata", 30, 0, "due"),
        ("wikidata", 35, 0, "due"),
        ("wikidata", 35, 1, "late"),
    ],
)
def test_due_dates_either_side_of_each_limit(source, days, seconds, expected):
    last = T0
    now = last + timedelta(days=days, seconds=seconds)
    assert refresh.freshness(source, last, now) == expected
    assert refresh.is_due(source, last, now) is (expected != "fresh")


def test_never_run_is_due():
    assert refresh.freshness("osm", None, T0) == "never"
    assert refresh.is_due("overture", None, T0)


# Drift ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("last", "now", "state"),
    [
        (1000, 1050, "ok"),  # exactly 5% up passes
        (1000, 1051, "drift"),  # more than 5% up
        (1000, 950, "ok"),  # exactly 5% down passes
        (1000, 949, "drift"),  # more than 5% down
        (1000, 1000, "ok"),
        (None, 1000, "first_run"),  # no last count
        (0, 0, "ok"),
        (0, 5, "drift"),  # nothing to compare with: a person looks
    ],
)
def test_drift_check_around_five_percent(last, now, state):
    assert refresh.check_drift(last, now).state == state


# Running what is due ------------------------------------------------------------------------------


class Clock:
    def __init__(self, start: datetime):
        self.now = start

    def __call__(self) -> datetime:
        return self.now


class FakeConn:
    def __init__(self):
        self.commits = 0

    def commit(self):
        self.commits += 1


class World:
    """Fake sources and a fake database; remembers what was loaded and what was sent to a person."""

    def __init__(self, tmp_path: Path):
        self.data_dir = tmp_path
        self.snapshots: dict[str, dict[str, str]] = {"osm": {}, "overture": {}}
        self.applied: list[str] = []
        self.marked: list[tuple[str, tuple[str, ...]]] = []
        self.conn = FakeConn()
        self.clock = Clock(T0)
        self.fail: set[str] = set()

    def puller(self, source: str):
        def pull(area: str) -> Pulled:
            if source in self.fail:
                raise OSError("the server is busy")
            return Pulled("v-" + source, dict(self.snapshots[source]), lambda conn: self.load(source))

        return pull

    def load(self, source: str) -> str:
        self.applied.append(source)
        return "loaded"

    def marker(self, conn, source, vanished, *, run_id, version):
        self.marked.append((source, tuple(vanished)))
        return len(vanished)

    def run(self, **kwargs):
        kwargs.setdefault("connect", lambda: nullcontext(self.conn))
        return refresh.run_due(
            area="nairobi", data_dir=self.data_dir, pullers={s: self.puller(s) for s in self.snapshots},
            clock=self.clock, marker=self.marker, **kwargs,
        )


def places(prefix: str, n: int, tag: str = "a") -> dict[str, str]:
    return {f"{prefix}/{i}": f"{tag}{i}" for i in range(n)}


@pytest.fixture()
def world(tmp_path):
    return World(tmp_path)


def by_source(outcomes):
    return {o.source: o for o in outcomes}


def test_first_run_writes_a_run_record_and_a_baseline(world):
    world.snapshots["osm"] = places("node", 8)
    world.snapshots["overture"] = places("ov", 20)
    out = by_source(world.run())

    assert out["osm"].state == out["overture"].state == "ok"
    records = RunLog(world.data_dir / "refresh").records()
    assert [r.source for r in records] == ["overture", "osm"]  # Overture first, so OSM can join it
    osm_rec = records[1]
    assert (osm_rec.status, osm_rec.area, osm_rec.version) == ("ok", "nairobi", "v-osm")
    assert (osm_rec.total, osm_rec.added, osm_rec.changed, osm_rec.vanished, osm_rec.marked) == (8, 8, 0, 0, 0)
    assert osm_rec.last_total is None
    assert osm_rec.started_at == T0.isoformat() and osm_rec.run_id
    assert world.applied == ["overture", "osm"]
    assert world.conn.commits == 2
    assert refresh.exit_code(out.values()) == 0


def test_run_record_after_a_change_has_the_counts_and_the_mark(world):
    world.snapshots["osm"] = places("node", 100)
    world.run(sources=["osm"])
    world.clock.now = T0 + timedelta(days=7)
    new = places("node", 100)
    new["node/3"] = "b3"  # changed
    del new["node/5"], new["node/6"]  # vanished
    new.update(places("new", 4))  # added: 100 - 2 + 4 = 102 places, 2% up
    world.snapshots["osm"] = new
    out = by_source(world.run(sources=["osm"]))

    rec = RunLog(world.data_dir / "refresh").records()[-1]
    assert (rec.total, rec.added, rec.changed, rec.vanished, rec.marked) == (102, 4, 1, 2, 2)
    assert (rec.last_total, rec.drift_percent, rec.status) == (100, 2.0, "ok")
    assert world.marked[-1] == ("osm", ("node/5", "node/6"))
    assert "vanished 2" in refresh.describe(out["osm"]) and "may-have-closed 2" in refresh.describe(out["osm"])


def test_runs_only_what_is_due(world):
    world.snapshots["osm"] = places("node", 10)
    world.snapshots["overture"] = places("ov", 10)
    world.run(sources=["osm"])
    world.clock.now = T0 + timedelta(days=3)
    world.run(sources=["overture"])  # Overture's last run is three days after OSM's
    world.applied.clear()

    world.clock.now = T0 + timedelta(days=7, hours=1)  # OSM is due, Overture is not
    out = by_source(world.run())
    assert (out["osm"].state, out["overture"].state) == ("ok", "not_due")
    assert world.applied == ["osm"]

    world.clock.now = T0 + timedelta(days=10, hours=1)  # Overture is due now
    out = by_source(world.run())
    assert (out["osm"].state, out["overture"].state) == ("not_due", "ok")


def test_nothing_runs_when_nothing_is_due(world):
    world.snapshots["osm"] = places("node", 10)
    world.snapshots["overture"] = places("ov", 10)
    world.run()
    world.applied.clear()
    world.clock.now = T0 + timedelta(days=1)
    assert {o.state for o in world.run()} == {"not_due", "no_importer"}  # no Wikidata puller in this world
    assert world.applied == []
    assert len(RunLog(world.data_dir / "refresh").records()) == 2


def test_wikidata_has_an_importer_now():
    assert refresh.SCHEDULE["wikidata"].has_importer
    assert "wikidata" in refresh.make_pullers(NAIROBI, Path("."))


def test_a_source_with_no_puller_is_reported_as_no_importer_never_as_done(world):
    out = by_source(world.run(sources=["wikidata"]))
    assert out["wikidata"].state == "no_importer"
    assert "no importer given" in refresh.describe(out["wikidata"])
    assert RunLog(world.data_dir / "refresh").records() == []  # no record: it stays due
    assert refresh.exit_code(out.values()) == 0


def test_a_count_more_than_five_percent_off_stops_the_run_and_exits_non_zero(world):
    world.snapshots["osm"] = places("node", 1000)
    world.run(sources=["osm"])
    world.applied.clear()
    world.clock.now = T0 + timedelta(days=8)
    world.snapshots["osm"] = places("node", 900)  # 10% down: 100 places "vanished"
    out = world.run(sources=["osm"])

    assert out[0].state == "drift" and refresh.exit_code(out) != 0
    assert world.applied == [] and len(world.marked) == 1  # nothing loaded, nothing marked (the first run's empty one)
    assert world.marked[0][1] == ()
    rec = RunLog(world.data_dir / "refresh").records()[-1]
    assert (rec.status, rec.total, rec.last_total, rec.drift_percent) == ("drift", 900, 1000, 10.0)
    # The bad run is not the new baseline: the same short extract still fails next time.
    world.clock.now = T0 + timedelta(days=16)
    assert refresh.exit_code(world.run(sources=["osm"])) == 1


@pytest.mark.parametrize(("new_total", "code"), [(1049, 0), (1050, 0), (1051, 1), (951, 0), (950, 0), (949, 1)])
def test_exit_code_either_side_of_five_percent(world, new_total, code):
    world.snapshots["osm"] = places("node", 1000)
    world.run(sources=["osm"])
    world.clock.now = T0 + timedelta(days=8)
    world.snapshots["osm"] = places("node", new_total)
    assert refresh.exit_code(world.run(sources=["osm"])) == code


def test_first_run_with_no_last_count_exits_zero(world):
    world.snapshots["osm"] = places("node", 3)
    out = world.run(sources=["osm"])
    assert out[0].drift.state == "first_run" and refresh.exit_code(out) == 0
    assert "first run" in refresh.describe(out[0])


def stopped_at(world, count: int) -> None:
    """A first run of 1000 places, then a run that drifts to `count` and is stopped (a drift record)."""
    world.snapshots["osm"] = places("node", 1000)
    world.run(sources=["osm"])
    world.clock.now = T0 + timedelta(days=8)
    world.snapshots["osm"] = places("node", count)
    assert world.run(sources=["osm"])[0].state == "drift"
    world.applied.clear()
    world.marked.clear()
    world.conn.commits = 0
    world.clock.now = T0 + timedelta(days=9)


def test_accept_drift_without_one_source_is_refused_and_nothing_runs(world):
    stopped_at(world, 900)
    for sources in (None, [], ["osm", "overture"]):
        with pytest.raises(ValueError, match="exactly one --source"):
            world.run(sources=sources, accept_drift=True)
    assert world.applied == [] and world.marked == [] and world.conn.commits == 0


def test_the_command_refuses_accept_drift_without_exactly_one_source(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    for extra in ([], ["--source", "osm", "--source", "overture"]):
        code = cli.main(["refresh", "--dry-run", "--accept-drift", "--osm-input", str(OSM_OLD), *extra])
        assert code == 2 and "exactly one --source" in capsys.readouterr().err
    assert not (tmp_path / "refresh").exists()


def test_accept_drift_with_no_drift_record_is_refused(world):
    world.snapshots["osm"] = places("node", 1000)
    world.run(sources=["osm"])
    world.clock.now = T0 + timedelta(days=8)
    world.snapshots["osm"] = places("node", 900)  # drifts, but nobody has seen it stop yet
    world.applied.clear()
    out = world.run(sources=["osm"], accept_drift=True)
    assert out[0].state == "drift" and refresh.exit_code(out) == 1 and "drift record" in out[0].message
    assert world.applied == [] and world.marked[1:] == []


@pytest.mark.parametrize(("count", "accepted"), [
    (900, True),  # the very count the drift record named
    (945, True),  # 5% above 900 (945 = 900 + 45)
    (946, False),  # one past 5% above
    (855, True),  # 5% below 900
    (854, False),  # one past 5% below
    (400, False),  # a very different count
])
def test_accept_drift_takes_only_the_count_the_drift_record_named(world, count, accepted):
    stopped_at(world, 900)
    world.snapshots["osm"] = places("node", count)
    out = world.run(sources=["osm"], accept_drift=True)
    if accepted:
        assert out[0].state == "accepted" and refresh.exit_code(out) == 0 and world.applied == ["osm"]
    else:
        assert out[0].state == "drift" and refresh.exit_code(out) == 1
        assert world.applied == [] and world.marked == [] and world.conn.commits == 0


def test_accept_drift_loads_it_and_makes_it_the_baseline(world):
    stopped_at(world, 900)
    out = world.run(sources=["osm"], accept_drift=True)
    assert out[0].state == "accepted" and refresh.exit_code(out) == 0
    assert world.marked[-1] == ("osm", tuple(f"node/{i}" for i in range(900, 1000)))
    world.clock.now = T0 + timedelta(days=16)
    assert refresh.exit_code(world.run(sources=["osm"])) == 0  # 900 against 900


def test_a_failing_source_is_recorded_and_the_others_still_run(world):
    world.snapshots["overture"] = places("ov", 10)
    world.snapshots["osm"] = places("node", 10)
    world.fail = {"overture"}
    out = by_source(world.run())
    assert (out["overture"].state, out["osm"].state) == ("error", "ok")
    assert refresh.exit_code(out.values()) == 3
    rec = RunLog(world.data_dir / "refresh").records()[0]
    assert rec.status == "error" and "server is busy" in rec.note
    # A failed run does not count as having run: Overture is still due.
    assert by_source(world.run(sources=["overture"]))["overture"].state == "error"


def test_dry_run_writes_nothing_and_needs_no_database(world):
    world.snapshots["osm"] = places("node", 5)
    out = world.run(sources=["osm"], dry_run=True, connect=None)
    assert out[0].state == "dry_run" and out[0].diff.counts()["added"] == 5
    assert world.applied == [] and world.marked == []
    assert not (world.data_dir / "refresh").exists()


def test_a_live_run_without_a_database_is_refused(world):
    with pytest.raises(ValueError, match="database"):
        refresh.run_due(area="nairobi", data_dir=world.data_dir, pullers={}, connect=None)


# A partial Overpass reply is not a full extract ------------------------------------------------------------

OSM_REMARK = FIXTURES / "osm_overpass_remark.json"


def no_timestamp_extract(tmp_path: Path) -> Path:
    doc = json.loads(OSM_OLD.read_text())
    del doc["osm3s"]["timestamp_osm_base"]
    path = tmp_path / "no-timestamp.json"
    path.write_text(json.dumps(doc))
    return path


class Recorder:
    def __init__(self):
        self.applied, self.marked, self.conn = 0, [], FakeConn()

    def marker(self, conn, source, vanished, *, run_id, version):
        self.marked.append((source, tuple(vanished)))
        return len(vanished)


def run_osm_input(tmp_path: Path, extract: Path, rec: Recorder, **kwargs):
    return refresh.run_due(
        area="nairobi", data_dir=tmp_path, sources=["osm"], force=True, marker=rec.marker,
        pullers=refresh.make_pullers(NAIROBI, tmp_path, osm_input=str(extract)),
        connect=lambda: nullcontext(rec.conn), **kwargs,
    )


@pytest.mark.parametrize("which", ["remark", "no_timestamp"])
def test_a_partial_overpass_reply_is_a_failed_pull_and_nothing_is_stored(tmp_path, which):
    extract = OSM_REMARK if which == "remark" else no_timestamp_extract(tmp_path)
    rec = Recorder()
    out = run_osm_input(tmp_path, extract, rec)
    assert out[0].state == "error" and refresh.exit_code(out) == 3
    assert "partial" in out[0].message or "remark" in out[0].message or "timestamp" in out[0].message
    assert rec.conn.commits == 0 and rec.marked == []  # nothing loaded, nothing marked
    log = RunLog(tmp_path / "refresh")
    assert [r.status for r in log.records()] == ["error"]
    assert log.last_good("osm", "nairobi") is None
    assert not log.snapshot_path("osm", "nairobi").exists()  # no snapshot to compare the next run with


def test_a_partial_reply_does_not_replace_a_good_baseline(tmp_path):
    rec = Recorder()
    good = Pulled("v1", osm_snapshot(OSM_OLD), lambda conn: "loaded")  # the database step is not under test here
    first = refresh.run_due(
        area="nairobi", data_dir=tmp_path, sources=["osm"], force=True, marker=rec.marker,
        pullers={"osm": lambda area: good}, connect=lambda: nullcontext(rec.conn),
    )
    assert first[0].state == "ok"
    log = RunLog(tmp_path / "refresh")
    snapshot_before = log.snapshot_path("osm", "nairobi").read_text()
    commits = rec.conn.commits
    out = run_osm_input(tmp_path, OSM_REMARK, rec)
    assert out[0].state == "error" and refresh.exit_code(out) == 3
    assert rec.conn.commits == commits and rec.marked == [("osm", ())]  # only the first run's empty mark
    assert log.snapshot_path("osm", "nairobi").read_text() == snapshot_before
    assert log.last_good("osm", "nairobi").status == "ok"


def test_a_partial_reply_through_the_command_exits_three(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    code = cli.main(["refresh", "--dry-run", "--source", "osm", "--osm-input", str(OSM_REMARK)])
    assert code == 3 and "FAILED" in capsys.readouterr().out


def test_a_complete_reply_still_reads():
    assert osm.read_complete_elements(OSM_OLD)[1] == "2026-12-01T00:00:00Z"


# The "may have closed" mark, against a recording stand-in for the database -------------------------------


class FakeCursor:
    def __init__(self, db):
        self.db, self.sql = db, ""

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.sql = sql
        self.db.statements.append((" ".join(sql.split()), params))

    def fetchone(self):
        if "FROM public.sources" in self.sql:
            return ("source-uuid",)
        if "INSERT INTO public.candidates" in self.sql:
            self.db.candidates += 1
            return (f"candidate-{self.db.candidates}",)
        raise AssertionError(self.sql)

    def fetchall(self):
        if "FROM public.place_sources s" in self.sql:
            return self.db.found
        if "FROM public.candidates c" in self.sql:
            return [(p,) for p in self.db.waiting]
        raise AssertionError(self.sql)


class FakeDb:
    def __init__(self, found=(), waiting=()):
        self.found, self.waiting, self.statements, self.candidates = list(found), list(waiting), [], 0

    def cursor(self):
        return FakeCursor(self)


def test_a_vanished_place_is_sent_to_a_person_as_may_have_closed_and_nothing_is_deleted():
    db = FakeDb(found=[("node/1003", "place-1", "Fixture Dance Club", ["overture"]),
                       ("node/1006", "place-2", "Fixture Hills Resort", None)])
    sent = refresh.mark_may_have_closed(db, "osm", ["node/1003", "node/1006"], run_id="r1", version="2026-12-08")
    assert sent == 2

    sql = [s for s, _ in db.statements]
    assert not any(s.upper().startswith(("DELETE", "UPDATE", "TRUNCATE", "DROP")) for s in sql)
    assert not any("public.places" in s and s.upper().startswith("INSERT") for s in sql)  # the place row is left alone
    queue = [params for s, params in db.statements if s.startswith("INSERT INTO public.verification_queue")]
    assert len(queue) == 2 and all("ARRAY['closure']" in s for s, _ in db.statements if "verification_queue (" in s)
    first = next(p for s, p in db.statements if s.startswith("INSERT INTO public.candidates"))
    evidence = json.loads(first["evidence"])
    assert evidence["kind"] == "may_have_closed" and "may have closed" in evidence["note"]
    assert (evidence["source"], evidence["source_id"], evidence["other_sources"]) == ("osm", "node/1003", ["overture"])
    assert first["place"] == "place-1"


def test_the_mark_is_a_closure_the_console_can_publish():
    """A venue_change / closure_permanent candidate: the console shows "Closed for good" with the sentence from
    evidence.text, and publishing it closes the place. It is not a `place` candidate (publishing one of those
    would fail, or make a second live copy of the place)."""
    db = FakeDb(found=[("node/1003", "place-1", "Fixture Dance Club", ["overture"])])
    refresh.mark_may_have_closed(db, "osm", ["node/1003"], run_id="r1", version="2026-12-08")
    sql, params = next((s, p) for s, p in db.statements if s.startswith("INSERT INTO public.candidates"))
    assert "'venue_change'" in sql and "'place'" not in sql
    assert json.loads(params["fields"]) == {
        "place_id": "place-1", "type": "closure_permanent", "name": "Fixture Dance Club",
    }
    evidence = json.loads(params["evidence"])
    assert evidence["text"] == "Not in the new osm extract (2026-12-08). It may have closed."
    assert params["place"] == "place-1" and params["src"] == "source-uuid"  # match_id is the place
    waiting_sql = next(s for s, _ in db.statements if s.startswith("SELECT DISTINCT c.match_id"))
    assert "c.kind = 'venue_change'" in waiting_sql and "closure_permanent" in waiting_sql


def test_a_place_waiting_as_a_closure_is_not_marked_again():
    db = FakeDb(found=[("node/1003", "place-1", "Fixture Dance Club", None)], waiting=["place-1"])
    assert refresh.mark_may_have_closed(db, "osm", ["node/1003"], run_id="r2", version="v") == 0
    assert not any(s.startswith("INSERT") for s, _ in db.statements)


def test_a_place_already_waiting_is_not_sent_twice():
    db = FakeDb(found=[("node/1003", "place-1", "Fixture Dance Club", None)], waiting=["place-1"])
    assert refresh.mark_may_have_closed(db, "osm", ["node/1003"], run_id="r1", version="v") == 0
    assert not any(s.startswith("INSERT") for s, _ in db.statements)


def test_nothing_vanished_touches_nothing():
    db = FakeDb()
    assert refresh.mark_may_have_closed(db, "osm", [], run_id="r1", version="v") == 0
    assert db.statements == []


# Through the command line ------------------------------------------------------------------------


def seed_last_run(data_dir: Path, total: int, source: str = "osm") -> None:
    folder = data_dir / "refresh"
    folder.mkdir(parents=True)
    long_ago = datetime(2026, 1, 1, tzinfo=UTC).isoformat()  # the command uses the real clock: this run is due again
    record = RunRecord("seed", source, "nairobi", long_ago, long_ago, "ok", "seed", total)
    (folder / "runs.jsonl").write_text(json.dumps(record.__dict__) + "\n")


def cli_refresh(capsys, data_dir, monkeypatch, extract: Path) -> tuple[int, str]:
    monkeypatch.setattr(cli, "DATA_DIR", data_dir)
    code = cli.main(["refresh", "--dry-run", "--source", "osm", "--osm-input", str(extract)])
    return code, capsys.readouterr().out


def test_command_first_run_prints_counts_and_exits_zero(capsys, tmp_path, monkeypatch):
    code, out = cli_refresh(capsys, tmp_path, monkeypatch, OSM_OLD)
    assert code == 0
    assert "osm" in out and "7 places" in out and "first run" in out and "OpenStreetMap contributors" in out


def test_command_exits_non_zero_when_the_count_is_more_than_five_percent_off(capsys, tmp_path, monkeypatch):
    seed_last_run(tmp_path, total=100)  # the new extract has 7 places: far off
    code, out = cli_refresh(capsys, tmp_path, monkeypatch, OSM_OLD)
    assert code == 1 and "STOPPED" in out


def test_command_exits_zero_when_the_count_is_within_five_percent(capsys, tmp_path, monkeypatch):
    seed_last_run(tmp_path, total=7)
    code, out = cli_refresh(capsys, tmp_path, monkeypatch, OSM_OLD)
    assert code == 0 and "STOPPED" not in out


def test_command_without_a_database_url_stops_on_a_live_run(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["refresh", "--osm-input", str(OSM_OLD)]) == 2
    assert "DATABASE_URL is not set" in capsys.readouterr().err


# Only a new release is loaded, also in the forced weekly job ---------------------------------------------


def test_a_forced_run_loads_only_a_new_release_unless_reload_is_asked(tmp_path):
    rec, release, pulls = Recorder(), ["r1"], []

    def puller(area, release=None):
        pulls.append(release)
        return Pulled(release or "r1", {"a": "1"}, lambda conn: "loaded")

    def run(**kwargs):
        return refresh.run_due(
            area="nairobi", data_dir=tmp_path, sources=["overture"], marker=rec.marker,
            pullers={"overture": puller}, probes={"overture": lambda area: release[0]},
            connect=lambda: nullcontext(rec.conn), **kwargs,
        )[0]

    assert run(force=True).state == "ok" and len(pulls) == 1  # first run: nothing to compare with
    assert run(force=True).state == "unchanged" and len(pulls) == 1 and rec.conn.commits == 1
    assert run(reload=True).state == "ok" and len(pulls) == 2 and rec.conn.commits == 2
    release[0] = "r2"
    assert run(force=True).state == "ok" and pulls[-1] == "r2"


@pytest.mark.parametrize("flags, expected", [(["--force"], (True, False)), (["--reload"], (False, True))])
def test_the_command_passes_force_and_reload_apart(monkeypatch, tmp_path, flags, expected):
    seen = {}
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.setattr(refresh, "run_due", lambda **kw: seen.update(kw) or [])
    assert cli.main(["refresh", "--dry-run", *flags]) == 0
    assert (seen["force"], seen["reload"]) == expected


# Foursquare open places ------------------------------------------------------------------------------

FSQ_SAMPLE = FIXTURES / "fsq_places_sample.ndjson"


def run_fsq(tmp_path: Path, rec: Recorder, fsq_input, when: datetime = T0, **kwargs):
    return refresh.run_due(
        area="nairobi", data_dir=tmp_path, sources=["fsq"], marker=rec.marker,
        pullers=refresh.make_pullers(NAIROBI, tmp_path, fsq_input=fsq_input),
        probes=refresh.make_probes(None, fsq_input),
        connect=lambda: nullcontext(rec.conn), clock=Clock(when), **kwargs,
    )[0]


def fake_fsq_load(monkeypatch):
    monkeypatch.setattr(refresh.fsq, "load_fsq", lambda conn, places, bbox, version: (
        refresh.fsq.LoadReport(loaded=len(places)), None))


def test_fsq_is_weekly_and_runs_after_osm():
    assert refresh.SCHEDULE["fsq"].interval == timedelta(days=7)
    assert refresh.ORDER.index("osm") < refresh.ORDER.index("fsq")


def test_no_fsq_file_is_skipped_and_a_named_missing_file_fails(tmp_path, monkeypatch):
    monkeypatch.delenv("INGEST_FSQ_PATH", raising=False)
    rec = Recorder()
    out = run_fsq(tmp_path, rec, None)
    assert out.state == "skipped" and refresh.exit_code([out]) == 0
    assert "INGEST_FSQ_PATH" in refresh.describe(out)
    assert RunLog(tmp_path / "refresh").records() == [] and rec.conn.commits == 0  # no record: it stays due
    missing = run_fsq(tmp_path, rec, str(tmp_path / "not-there.parquet"))
    assert missing.state == "error" and refresh.exit_code([missing]) == 3 and rec.conn.commits == 0


def test_the_command_passes_without_a_fsq_file(capsys, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.delenv("INGEST_FSQ_PATH", raising=False)
    assert cli.main(["refresh", "--dry-run", "--source", "osm", "--source", "fsq", "--osm-input", str(OSM_OLD)]) == 0
    assert "INGEST_FSQ_PATH" in capsys.readouterr().out


def test_fsq_loads_only_a_changed_file_and_keeps_the_drift_stop(tmp_path, monkeypatch):
    fake_fsq_load(monkeypatch)
    file = tmp_path / "fsq.ndjson"
    file.write_text(FSQ_SAMPLE.read_text())
    rec = Recorder()
    assert run_fsq(tmp_path, rec, str(file)).state == "ok" and rec.conn.commits == 1
    same = run_fsq(tmp_path, rec, str(file), when=T0 + timedelta(days=7, hours=1))
    assert same.state == "unchanged" and rec.conn.commits == 1
    file.write_text("\n".join(FSQ_SAMPLE.read_text().splitlines()[1:]) + "\n")  # one place gone: more than 5%
    changed = run_fsq(tmp_path, rec, str(file), when=T0 + timedelta(days=14, hours=2))
    assert changed.state == "drift" and rec.conn.commits == 1


def test_fsq_vanished_rows_go_to_a_person_as_may_have_closed(tmp_path, monkeypatch):
    fake_fsq_load(monkeypatch)
    row = json.loads(FSQ_SAMPLE.read_text().splitlines()[0])
    rows = [json.dumps({**row, "fsq_place_id": f"fx-{i}", "latitude": -1.30 + i / 10000}) for i in range(40)]
    file = tmp_path / "big.ndjson"
    file.write_text("\n".join(rows) + "\n")
    rec = Recorder()
    assert run_fsq(tmp_path, rec, str(file)).state == "ok"
    file.write_text("\n".join(rows[1:]) + "\n")  # 39 of 40: 2.5% off
    assert run_fsq(tmp_path, rec, str(file), when=T0 + timedelta(days=8)).state == "ok"
    assert rec.marked[-1] == ("fsq", ("fx-0",))
