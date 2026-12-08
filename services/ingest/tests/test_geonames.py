"""GeoNames area names: shape, area link, switch, polite fetch, takedown, refresh and the command.

No network and no database: HTTP and the database connection are fakes. The database rules
(trigger, row level security, takedown after a reload) are in test_geonames_db.py and
supabase/tests/pdgeo_area_names_test.sql, run on the server gate.
"""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from geonames_fixture import (
    ALTERNATES,
    EXPECTED_NAMES,
    GEO_DIR,
    KEPT_IDS,
    RECORDS,
    alt_text,
    dump_text,
    write_zips,
    zip_bytes,
)

from tonightly_ingest import cli, geonames, refresh

NOW = datetime(2026, 12, 9, 6, 0, tzinfo=UTC)
NO_MIN = (1, 1)


@pytest.fixture(scope="module")
def geo():
    return geonames.load_geo(GEO_DIR)


def shaped(geo, records=RECORDS, alternates=ALTERNATES):
    recs = geonames.parse_dump(dump_text(records), min_rows=1)
    alts = geonames.parse_alternates(alt_text(alternates), min_rows=1)
    return geonames.shape(recs, alts, geo)


# A fake database: enough of public.area_names to see what a load would do ----------------------------


class FakeCursor:
    def __init__(self, db):
        self.db = db
        self.rowcount = 0
        self._result = []

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        db = self.db
        db.statements.append((sql, params))
        flat = " ".join(sql.split())
        if re.search(r"\b(INSERT INTO|UPDATE|DELETE FROM)\s+public\.(areas|places|cities)\b", flat, re.I):
            raise AssertionError(f"the GeoNames job must not write {flat}")
        if "SELECT paused, opted_out FROM public.sources" in flat:
            self._result = [{"on": (False, False), "paused": (True, False), "opted_out": (False, True)}[db.switch]]
        elif "SELECT id FROM public.sources" in flat:
            self._result = [("src-geonames",)]
        elif "FROM public.area_name_takedowns" in flat:
            self._result = [(t.geonameid, t.name_key) for t in db.takedowns]
        elif "FROM public.areas" in flat:
            self._result = [(s, db.area_ids[s]) for s in params["slugs"] if s in db.area_ids]
        elif flat.startswith("INSERT INTO public.area_names"):
            if db.switch != "on":
                raise RuntimeError("trigger: source paused")
            key = f"{params['gid']}|{params['key']}"
            old = db.rows.get(key)
            changed = old is None or old["hash"] != params["hash"] or key in db.gone
            if changed:
                db.rows[key] = dict(params)
                db.gone.discard(key)
            self.rowcount = 1 if changed else 0
        elif flat.startswith("UPDATE public.area_names SET gone_at"):
            keep = set(params["keys"])
            newly = {k for k in db.rows if k not in keep and k not in db.gone}
            db.gone |= newly
            self.rowcount = len(newly)
        elif flat.startswith("INSERT INTO public.area_name_takedowns"):
            db.takedowns.append(geonames.Takedown(params[0], params[1]))
            self._result = [("td-1",)]
        else:
            raise AssertionError(f"unexpected SQL: {flat[:80]}")

    def fetchone(self):
        return self._result[0] if self._result else None

    def fetchall(self):
        return list(self._result)


class FakeDb:
    def __init__(self, switch="on"):
        self.switch = switch
        self.takedowns: list[geonames.Takedown] = []
        self.area_ids = {"alpha": "area-alpha", "beta": "area-beta", "gamma": "area-gamma"}
        self.rows: dict[str, dict] = {}
        self.gone: set[str] = set()
        self.statements: list = []
        self.commits = 0
        self.connections = 0

    def connect(self):
        self.connections += 1
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        self.commits += 1

    def writes(self):
        return [s for s, _ in self.statements if re.match(r"\s*(INSERT|UPDATE|DELETE)", s)]

    def visible(self):
        """What the read policy would show: current, and no takedown covers it."""
        out = []
        for key, row in self.rows.items():
            fake = geonames.NameRow(row["gid"], row["name"], None, "name", "", 0, 0, None, "")
            if key not in self.gone and not any(t.covers(fake) for t in self.takedowns):
                out.append(key)
        return sorted(out)


# A fake HTTP server ---------------------------------------------------------------------------------


class FakeServer:
    """Answers like download.geonames.org would. `files` maps URL -> (bytes, Last-Modified)."""

    def __init__(self, robots="User-agent: *\nAllow: /\n", files=None):
        self.robots = robots
        self.files = files if files is not None else {}
        self.calls: list[tuple[str, dict]] = []
        self.script: dict[str, list[geonames.Response]] = {}  # URL -> answers to give first

    def get(self, url, headers):
        self.calls.append((url, dict(headers)))
        if self.script.get(url):
            return self.script[url].pop(0)
        if url == geonames.ROBOTS_URL:
            if self.robots is None:
                return geonames.Response(404, {}, b"")
            return geonames.Response(200, {}, self.robots.encode())
        body, modified = self.files[url]
        if headers.get("If-Modified-Since") == modified:
            return geonames.Response(304, {}, b"")
        return geonames.Response(200, {"last-modified": modified, "content-length": str(len(body))}, body)


def server_with_fixture(**kw):
    s = FakeServer(**kw)
    s.files = {
        geonames.DUMP_URL: (zip_bytes("KE.txt", dump_text()), "Mon, 30 Nov 2026 01:00:00 GMT"),
        geonames.ALTERNATES_URL: (zip_bytes("KE.txt", alt_text()), "Mon, 30 Nov 2026 01:10:00 GMT"),
    }
    return s


def http_for(server, sleeps=None):
    return lambda: geonames.Http(getter=server.get, sleep=(sleeps.append if sleeps is not None else lambda s: None))


def fail_if_called(*_a, **_k):
    raise AssertionError("no request may be made")


def go(tmp_path, geo, db=None, server=None, **kw):
    kw.setdefault("min_rows", NO_MIN)
    kw.setdefault("clock", lambda: NOW)
    return geonames.run(
        data_dir=tmp_path, geo=geo, connect=db.connect if db else None,
        http_factory=http_for(server) if server else fail_if_called, **kw,
    )


# 1. Shape: allowed area names only, inside Nairobi, with provenance -----------------------------------


def test_shape_keeps_allowed_area_names_inside_the_county_only(geo):
    rows = shaped(geo)
    assert {r.geonameid for r in rows} == KEPT_IDS
    assert len(rows) == EXPECTED_NAMES
    codes = {r.feature_code for r in rows}
    assert codes <= {c for cs in geonames.ALLOWED_FEATURES.values() for c in cs}
    for r in rows:
        assert geo.county.contains(r.lng, r.lat)


def test_shape_drops_other_classes_outside_points_and_holes(geo):
    ids = {r.geonameid for r in shaped(geo)}
    assert "100005" not in ids  # stream
    assert "100006" not in ids  # hotel: a building, never a place card from here
    assert "100007" not in ids  # inside the county's hole
    assert "100008" not in ids  # outside the county
    assert "100009" not in ids  # abandoned


def test_alternate_names_keep_english_swahili_and_no_language_only(geo):
    names = {(r.geonameid, r.name, r.language, r.kind) for r in shaped(geo)}
    assert ("100001", "Alpha Est", "en", "alternate") in names
    assert ("100001", "Mtaa wa Alpha", "sw", "alternate") in names
    assert ("100001", "Alfa Estate", None, "alternate") in names
    assert ("100004", "Outer Vlg", "en", "alternate") in names  # 'EN' read as English
    texts = {n for _, n, _, _ in names}
    for dropped in ("https://en.wikipedia.org/wiki/Alpha", "00100", "Domaine Alpha", "Q123", "BE",
                    "http://example.org", "River alt"):
        assert dropped not in texts
    # The same name in another case or spacing is kept once.
    assert sum(1 for g, n, _, _ in names if g == "100002") == 1
    # A different ASCII spelling is its own name.
    assert {n for g, n, _, _ in names if g == "100003"} == {"Béta East", "Beta East"}


def test_every_stored_row_carries_full_provenance(geo):
    db = FakeDb()
    rows = shaped(geo)
    geonames.load(db, rows, version="KE 2026-11-30 sha256:abc", fetched_at=NOW)
    inserts = [p for s, p in db.statements if s.lstrip().startswith("INSERT INTO public.area_names")]
    assert len(inserts) == EXPECTED_NAMES
    for p in inserts:
        assert p["src"] == "src-geonames"
        assert p["gid"] and p["url"] == f"https://www.geonames.org/{p['gid']}"
        assert p["licence"] == "CC BY 4.0"
        assert "GeoNames" in p["credit"]
        assert p["version"] == "KE 2026-11-30 sha256:abc"
        assert p["fetched"] == NOW
        assert p["modified"] == "2026-11-30"
        assert p["code"] and p["lng"] is not None and p["lat"] is not None
    # Only the allowed fields are stored: nothing about population, elevation or admin codes.
    assert set(inserts[0]) == {"src", "gid", "name", "key", "lang", "kind", "code", "lng", "lat", "area", "url",
                               "licence", "credit", "version", "fetched", "modified", "hash"}


# 2. Area link ---------------------------------------------------------------------------------------


def test_each_name_links_to_the_right_launch_area_or_none(geo):
    by_id = {r.geonameid: r.area for r in shaped(geo)}
    assert by_id == {"100001": "alpha", "100002": "beta", "100003": "beta", "100004": None, "100010": "beta"}


def test_load_links_area_ids_and_never_writes_areas(geo):
    db = FakeDb()
    geonames.load(db, shaped(geo), version="v", fetched_at=NOW)
    areas = {row["gid"]: row["area"] for row in db.rows.values()}
    assert areas == {"100001": "area-alpha", "100002": "area-beta", "100003": "area-beta", "100004": None,
                     "100010": "area-beta"}
    for sql in db.writes():
        assert "public.areas" not in sql and "public.places" not in sql
    # public.areas is only read
    assert any("FROM public.areas" in " ".join(s.split()) for s, _ in db.statements)


def test_a_launch_area_with_no_areas_row_is_stored_with_no_area_and_counted(geo):
    db = FakeDb()
    del db.area_ids["beta"]
    report = geonames.load(db, shaped(geo), version="v", fetched_at=NOW)
    assert report.no_area_row == 4  # 100002, 100003 (two names), 100010
    assert {row["gid"] for row in db.rows.values() if row["area"] is None} == {"100002", "100003", "100004", "100010"}


REAL_GEO = Path(__file__).resolve().parents[3] / "packages" / "geo" / "data"


@pytest.mark.skipif(not (REAL_GEO / "source" / "launch-areas.json").exists(),
                    reason="packages/geo is not mounted here (the ingest container mounts services/ingest only)")
def test_real_launch_areas_link_each_area_label_point_to_itself():
    real = geonames.load_geo(REAL_GEO / "source")
    assert [a.slug for a in real.areas] == ["cbd", "westlands", "parklands", "gigiri", "lavington", "kileleshwa",
                                           "kilimani", "karen", "south-b-c"]
    built = json.loads((REAL_GEO / "areas.geojson").read_text())
    for f in built["features"]:
        lng, lat = f["properties"]["label"]
        expected = f["properties"]["id"] if f["properties"]["kind"] == "launch" else None
        assert real.area_of(lng, lat) == expected, f["properties"]["id"]
        assert real.county.contains(lng, lat), f["properties"]["id"]
    assert not real.county.contains(39.66, -4.05)  # Mombasa


# 3. The kill switch ---------------------------------------------------------------------------------


@pytest.mark.parametrize("state", ["paused", "opted_out"])
def test_a_stopped_source_makes_no_request_and_no_write(tmp_path, geo, state):
    db = FakeDb(switch=state)
    out = go(tmp_path, geo, db=db, server=None, force=True)  # the HTTP factory fails if called
    assert out.state == "stopped"
    assert geonames.exit_code(out) == 0  # skipped, not an error
    assert db.writes() == [] and db.rows == {}
    assert not (tmp_path / "refresh").exists()  # no run record, no snapshot
    assert not (tmp_path / "geonames").exists()  # nothing downloaded


def test_a_stopped_source_also_stops_a_load_from_a_local_file(tmp_path, geo):
    dump, alt = write_zips(tmp_path / "in")
    db = FakeDb(switch="paused")
    out = go(tmp_path, geo, db=db, input_paths=(dump, alt))
    assert out.state == "stopped" and db.rows == {}


def test_load_refuses_when_the_switch_flips_before_the_write(geo):
    db = FakeDb(switch="paused")
    with pytest.raises(RuntimeError, match="stopped"):
        geonames.load(db, shaped(geo), version="v", fetched_at=NOW)
    assert db.rows == {}


def test_a_network_run_needs_the_database_to_read_the_switch(tmp_path, geo):
    with pytest.raises(ValueError, match="source switch"):
        geonames.run(data_dir=tmp_path, geo=geo, dry_run=True, http_factory=fail_if_called)


# 4. Polite fetching: robots.txt, unchanged files, broken files, back-off --------------------------------


def test_first_pull_loads_and_sends_a_plain_user_agent(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    out = go(tmp_path, geo, db=db, server=server)
    assert out.state == "ok", out.message
    assert len(db.rows) == EXPECTED_NAMES
    assert [u for u, _ in server.calls] == [geonames.ROBOTS_URL, geonames.DUMP_URL, geonames.ALTERNATES_URL]
    for _, headers in server.calls:
        assert headers["User-Agent"] == geonames.USER_AGENT
        assert "@" not in headers["User-Agent"]  # no personal contact


def test_an_unchanged_file_is_not_fetched_again(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    assert go(tmp_path, geo, db=db, server=server).state == "ok"
    server.calls.clear()
    statements = len(db.statements)
    out = go(tmp_path, geo, db=db, server=server, clock=lambda: NOW + timedelta(days=7))
    assert out.state == "unchanged"
    sent = dict(server.calls)
    assert sent[geonames.DUMP_URL]["If-Modified-Since"] == "Mon, 30 Nov 2026 01:00:00 GMT"
    assert sent[geonames.ALTERNATES_URL]["If-Modified-Since"] == "Mon, 30 Nov 2026 01:10:00 GMT"
    # Only the switch was read: nothing loaded.
    assert all("area_names" not in s for s, _ in db.statements[statements:])
    # It counts as this week's run.
    assert refresh.RunLog(tmp_path / "refresh").last_good("geonames", "nairobi").status == "ok"


def test_not_due_within_the_week_makes_no_request(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    go(tmp_path, geo, db=db, server=server)
    out = go(tmp_path, geo, db=db, server=None, clock=lambda: NOW + timedelta(days=6))
    assert out.state == "not_due"


def test_a_robots_refusal_loads_nothing(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture(robots="User-agent: *\nDisallow: /\n")
    out = go(tmp_path, geo, db=db, server=server)
    assert out.state == "refused" and geonames.exit_code(out) == 3
    assert [u for u, _ in server.calls] == [geonames.ROBOTS_URL]  # the dumps were never asked for
    assert db.rows == {} and db.writes() == []


def test_robots_answer_other_than_ok_or_missing_refuses(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    server.script[geonames.ROBOTS_URL] = [geonames.Response(403, {}, b"")]
    assert go(tmp_path, geo, db=db, server=server).state == "refused"
    assert db.rows == {}


def test_missing_robots_txt_allows(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture(robots=None)
    assert go(tmp_path, geo, db=db, server=server).state == "ok"


@pytest.mark.parametrize("damage", ["cut_zip", "short_body", "bad_columns", "too_few_rows", "wrong_member"])
def test_a_broken_or_short_file_loads_nothing(tmp_path, geo, damage):
    db, server = FakeDb(), server_with_fixture()
    good = server.files[geonames.DUMP_URL][0]
    modified = "Tue, 01 Dec 2026 01:00:00 GMT"
    if damage == "cut_zip":
        server.files[geonames.DUMP_URL] = (good[: len(good) // 2], modified)
    elif damage == "short_body":
        server.script[geonames.DUMP_URL] = [geonames.Response(200, {"content-length": str(len(good) + 10)}, good)]
    elif damage == "bad_columns":
        server.files[geonames.DUMP_URL] = (zip_bytes("KE.txt", dump_text() + "123\tonly three\tcols\n"), modified)
    elif damage == "too_few_rows":
        pass  # the fixture has 10 rows; the run below asks for 1,000
    elif damage == "wrong_member":
        server.files[geonames.DUMP_URL] = (zip_bytes("../KE.txt", dump_text()), modified)
    out = go(tmp_path, geo, db=db, server=server, min_rows=(1000, 1) if damage == "too_few_rows" else NO_MIN)
    assert out.state == "error", out.message
    assert geonames.exit_code(out) == 3
    assert db.rows == {} and db.writes() == []
    assert refresh.RunLog(tmp_path / "refresh").last_good("geonames", "nairobi") is None


def test_a_broken_download_does_not_replace_the_kept_copy(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    assert go(tmp_path, geo, db=db, server=server).state == "ok"
    kept = (tmp_path / "geonames" / "KE.zip").read_bytes()
    server.files[geonames.DUMP_URL] = (b"PK\x03\x04 not really a zip", "Tue, 08 Dec 2026 01:00:00 GMT")
    out = go(tmp_path, geo, db=db, server=server, force=True)
    assert out.state == "error"
    assert (tmp_path / "geonames" / "KE.zip").read_bytes() == kept


def test_back_off_on_429_and_5xx_then_give_up(tmp_path):
    server = FakeServer()
    server.script[geonames.ROBOTS_URL] = [
        geonames.Response(429, {"retry-after": "120"}, b""),
        geonames.Response(503, {}, b""),
    ]
    sleeps: list[float] = []
    http = geonames.Http(getter=server.get, sleep=sleeps.append, base_delay=30, pause=5)
    assert http.get(geonames.ROBOTS_URL).status == 200
    assert sleeps == [120.0, 5, 60, 5]  # Retry-After, pause, doubled back-off, pause

    server.script[geonames.ROBOTS_URL] = [geonames.Response(500, {}, b"")] * 10
    with pytest.raises(geonames.FetchFailed):
        geonames.Http(getter=server.get, sleep=lambda s: None, retries=2).get(geonames.ROBOTS_URL)


def test_zip_members_are_read_by_exact_name_in_memory():
    data = zip_bytes("KE.txt", "x\n")
    assert geonames.read_member(data, "KE.txt") == "x\n"
    with pytest.raises(geonames.BrokenFile):
        geonames.read_member(zip_bytes("sub/KE.txt", "x\n"), "KE.txt")
    with pytest.raises(geonames.BrokenFile):
        geonames.read_member(b"not a zip", "KE.txt")


def test_a_dump_cut_mid_line_is_broken():
    text = dump_text()
    with pytest.raises(geonames.BrokenFile):
        geonames.parse_dump(text[:-30], min_rows=1)


def test_only_https_is_fetched():
    with pytest.raises(ValueError):
        geonames.urllib_get("file:///etc/passwd", {})


# 5. Takedown ----------------------------------------------------------------------------------------


def test_takedown_rule_covers_one_id_one_name_or_one_name_on_one_id(geo):
    rows = shaped(geo)
    by_id = geonames.Takedown(geonameid="100001")
    by_name = geonames.Takedown(name_key=geonames.name_key("  BETA   gardens "))
    both = geonames.Takedown(geonameid="100003", name_key=geonames.name_key("Beta East"))
    empty = geonames.Takedown()
    kept = geonames.without_taken_down(rows, [by_id, by_name, both, empty])
    keys = {(r.geonameid, r.name) for r in kept}
    assert not any(g == "100001" for g, _ in keys)
    assert ("100002", "Beta Gardens") not in keys
    assert ("100003", "Beta East") not in keys and ("100003", "Béta East") in keys
    assert len(kept) == EXPECTED_NAMES - 4 - 1 - 1


def test_a_taken_down_name_stays_hidden_after_the_next_load(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    assert go(tmp_path, geo, db=db, server=server).state == "ok"
    geonames.take_down(db, geonameid=None, name="Alpha Est", reason="test request")
    geonames.take_down(db, geonameid="100010", name=None, reason="test request")
    assert not any(k.endswith("|alpha est") or k.startswith("100010|") for k in db.visible())
    # A new dump arrives with the same names: the load does not bring them back.
    server.files[geonames.DUMP_URL] = (zip_bytes("KE.txt", dump_text(modified="2026-12-07")),
                                       "Mon, 07 Dec 2026 01:00:00 GMT")
    out = go(tmp_path, geo, db=db, server=server, clock=lambda: NOW + timedelta(days=7))
    assert out.state == "ok", out.message
    assert out.report.taken_down == 2
    assert not any(k.endswith("|alpha est") or k.startswith("100010|") for k in db.visible())
    assert "100001|alpha estate" in db.visible()  # other names of the same record stay


def test_a_takedown_needs_a_target_and_a_reason():
    db = FakeDb()
    with pytest.raises(ValueError):
        geonames.take_down(db, geonameid=None, name=None, reason="x")
    with pytest.raises(ValueError):
        geonames.take_down(db, geonameid="1", name=None, reason="  ")


# 6. Refresh: gone, not deleted; the 5% stop ----------------------------------------------------------


def test_a_vanished_name_is_marked_gone_not_deleted(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    assert go(tmp_path, geo, db=db, server=server).state == "ok"
    # Next week one alternate name has gone (10 -> 9 names would be 10%: a person accepts the drift).
    fewer = [a for a in ALTERNATES if a[3] != "Mtaa wa Alpha"]
    server.files[geonames.ALTERNATES_URL] = (zip_bytes("KE.txt", alt_text(fewer)), "Mon, 07 Dec 2026 01:10:00 GMT")
    later = lambda: NOW + timedelta(days=7)  # noqa: E731
    first = go(tmp_path, geo, db=db, server=server, clock=later)
    assert first.state == "drift"
    assert "100001|mtaa wa alpha" not in db.gone  # nothing marked on a drift stop
    out = go(tmp_path, geo, db=db, server=server, clock=later, force=True, accept_drift=True)
    assert out.state == "accepted", out.message
    assert out.diff.vanished == ("100001|mtaa wa alpha",)
    assert "100001|mtaa wa alpha" in db.rows  # still there
    assert "100001|mtaa wa alpha" in db.gone  # but marked gone
    assert not any("DELETE" in s.upper() for s in db.writes())
    assert out.report.gone == 1


def test_a_name_that_comes_back_is_current_again(tmp_path, geo):
    db = FakeDb()
    rows = shaped(geo)
    geonames.load(db, rows, version="v1", fetched_at=NOW)
    geonames.load(db, rows[1:], version="v2", fetched_at=NOW)
    assert rows[0].key in db.gone
    geonames.load(db, rows, version="v3", fetched_at=NOW)
    assert rows[0].key not in db.gone


def test_drift_stop_loads_and_marks_nothing(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    assert go(tmp_path, geo, db=db, server=server).state == "ok"
    before = dict(db.rows)
    half = [r for r in RECORDS if r[0] not in {"100001", "100003"}]
    server.files[geonames.DUMP_URL] = (zip_bytes("KE.txt", dump_text(half)), "Mon, 07 Dec 2026 01:00:00 GMT")
    out = go(tmp_path, geo, db=db, server=server, clock=lambda: NOW + timedelta(days=7))
    assert out.state == "drift" and geonames.exit_code(out) == 1
    assert db.rows == before and db.gone == set()
    assert refresh.RunLog(tmp_path / "refresh").records()[-1].status == "drift"


def test_accept_drift_needs_a_checked_drift_record(tmp_path, geo):
    db, server = FakeDb(), server_with_fixture()
    go(tmp_path, geo, db=db, server=server)
    half = [r for r in RECORDS if r[0] not in {"100001", "100003"}]
    server.files[geonames.DUMP_URL] = (zip_bytes("KE.txt", dump_text(half)), "Mon, 07 Dec 2026 01:00:00 GMT")
    out = go(tmp_path, geo, db=db, server=server, clock=lambda: NOW + timedelta(days=7), accept_drift=True)
    assert out.state == "drift" and "no drift record" in out.message


def test_weekly_interval():
    assert geonames.SCHEDULE.interval == timedelta(days=7)
    assert refresh.freshness_of(geonames.SCHEDULE, NOW, NOW + timedelta(days=6)) == "fresh"
    assert refresh.freshness_of(geonames.SCHEDULE, NOW, NOW + timedelta(days=7)) == "due"
    assert refresh.freshness_of(geonames.SCHEDULE, NOW, NOW + timedelta(days=9)) == "late"
    # The place sources keep their own timetable.
    assert refresh.freshness("osm", NOW, NOW + timedelta(days=7)) == "due"


# 7. The command ---------------------------------------------------------------------------------------


def test_command_dry_run_prints_counts_per_launch_area(tmp_path, monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    dump, alt = write_zips(tmp_path / "in")
    code = cli.main(["geonames", "--dry-run", "--input", str(dump), "--alternates", str(alt),
                     "--geo-dir", str(GEO_DIR), "--min-rows", "1"])
    out = capsys.readouterr().out
    assert code == 0, out
    assert "dry_run" in out
    lines = {line.split()[0]: line.split()[1:] for line in out.splitlines() if line.startswith("  ")}
    assert lines["Alpha"] == ["1", "4"]
    assert lines["Beta"] == ["3", "4"]
    assert lines["Gamma"] == ["0", "0"]
    assert lines["(no"] == ["launch", "area)", "1", "2"]
    assert "Credit: Area names: GeoNames" in out
    assert not (tmp_path / "refresh").exists()  # a dry run keeps no record


def test_command_without_database_refuses_a_network_run(tmp_path, monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["geonames", "--dry-run", "--geo-dir", str(GEO_DIR)]) == 2
    assert "DATABASE_URL" in capsys.readouterr().err


def test_takedown_command_needs_a_reason(capsys):
    with pytest.raises(SystemExit):
        cli.main(["geonames-takedown", "--geonameid", "1"])
