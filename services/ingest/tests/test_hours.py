"""Map opening hours for places that have none.

The choosing, parsing and shaping are tested with plain rows, and the command with a stand-in
connection, so they run with no database. The cases at the end write to the local database inside
a transaction and roll back; they skip when there is no database (as test_osm_load.py does).
Made-up venues only.
"""

from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import cli, hours, osm
from tonightly_ingest.areas import AREAS
from tonightly_ingest.hours import SourceRow
from tonightly_ingest.load import load_places
from tonightly_ingest.overture import transform

NAIROBI = AREAS["nairobi"]
FIXTURE = Path(__file__).parent / "fixtures" / "osm_overpass_sample.json"
BAR, CAFE, CLUB = "node/1001", "node/1010", "node/1003"  # bar: weekly hours; cafe: 24/7; club: no hours tag


def facts(text=None):
    tags = {"name": "Fixture Place", "amenity": "bar"}
    if text is not None:
        tags["opening_hours"] = text
    return {"version": "fixture", "tags": tags, "url": "https://www.openstreetmap.org/node/1"}


# Pure: choose, parse, shape -----------------------------------------------------------------------


def test_reads_the_tag_the_loader_stored():
    assert hours.opening_hours_text(facts("Mo-Fr 09:00-17:00")) == "Mo-Fr 09:00-17:00"
    assert hours.opening_hours_text({"opening_hours": " 24/7 "}) == "24/7"
    assert hours.opening_hours_text(facts()) is None
    assert hours.opening_hours_text(facts("  ")) is None
    assert hours.opening_hours_text({"tags": {"opening_hours": 24}}) is None
    assert hours.opening_hours_text(None) is None
    assert hours.opening_hours_text({}) is None  # raw facts dropped by the retention sweep


def test_choose_fills_what_parses_and_counts_the_rest():
    fills, report = hours.choose([
        SourceRow("place-a", "node/1", facts("Mo-Th 16:00-23:00; Fr,Sa 16:00-02:00; Su off")),
        SourceRow("place-b", "node/2", facts()),
        SourceRow("place-c", "node/3", facts("Mo-Fr 09:00-17:00; PH off")),
        SourceRow("place-d", "node/4", facts("sunrise-sunset")),
        SourceRow("place-e", "node/5", None),
    ])
    assert report.counts() == {"places": 5, "filled": 1, "no_text": 2, "unparsed": 2}
    assert [(f.place_id, f.osm_id) for f in fills] == [("place-a", "node/1")]
    assert fills[0].hours["4"] == ["16:00-02:00"]  # a span past midnight stays as written
    assert "6" not in fills[0].hours  # "Su off": closed, no row
    assert fills[0].text == "Mo-Th 16:00-23:00; Fr,Sa 16:00-02:00; Su off"


def test_choose_fills_a_tag_with_times_and_no_days():
    fills, report = hours.choose([SourceRow("place-a", "node/1", facts("08:00-22:00"))])
    assert report.counts() == {"places": 1, "filled": 1, "no_text": 0, "unparsed": 0}
    assert fills[0].hours == {str(d): ["08:00-22:00"] for d in range(7)}


def test_unparsed_text_is_never_guessed():
    for text in ("Mo-Fr 09:00-17:00; PH off", "sunrise-sunset", "Jan-Mar 10:00-16:00", "by appointment", "9-5"):
        fills, report = hours.choose([SourceRow("place-a", "node/1", facts(text))])
        assert fills == []
        assert (report.filled, report.unparsed) == (0, 1)


def test_place_with_two_map_records_takes_the_first_that_parses():
    rows = [
        SourceRow("place-a", "way/9", facts("24/7")),
        SourceRow("place-a", "node/2", facts("when the owner is in")),
        SourceRow("place-a", "node/5", facts("Sa,Su 10:00-18:00")),
    ]
    fills, report = hours.choose(rows)
    assert report.counts() == {"places": 1, "filled": 1, "no_text": 0, "unparsed": 0}
    assert (fills[0].osm_id, fills[0].hours) == ("node/5", {"5": ["10:00-18:00"], "6": ["10:00-18:00"]})
    again, _ = hours.choose(reversed(rows))
    assert again == fills  # the order the rows arrive in does not change the choice


def test_field_value_is_the_stored_shape():
    value = hours.field_value({"4": ["16:00-02:00"], "0": ["09:00-12:00", "14:00-18:00"]})
    assert value == '{"0": ["09:00-12:00", "14:00-18:00"], "4": ["16:00-02:00"]}'
    assert hours.field_value(osm.parse_hours("24/7")) == (
        "{" + ", ".join(f'"{d}": ["00:00-24:00"]' for d in range(7)) + "}")


# The command, with a stand-in connection (no database) ----------------------------------------------


class FakeCursor:
    def __init__(self, conn):
        self.conn, self.rows, self.rowcount = conn, [], -1

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.conn.statements.append((" ".join(sql.split()), params))
        if sql == hours.SOURCE_SQL:
            self.rows = [self.conn.source] if self.conn.source else []
        elif sql.startswith(hours.CANDIDATES_SQL):
            self.rows = list(self.conn.candidates)
        else:
            self.rows, self.rowcount = [], 1

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows


class FakeConn:
    def __init__(self, candidates=(), source=("src-osm", "open", False)):
        self.candidates, self.source = candidates, source
        self.statements, self.committed, self.rolled_back = [], False, False

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def writes(self):
        return [s for s, _ in self.statements if s.split()[0] in ("INSERT", "UPDATE", "DELETE") or "recompute" in s]


CANDIDATES = [
    ("place-a", "node/1", facts("Mo-Su 08:00-22:00")),
    ("place-b", "node/2", facts()),
    ("place-c", "node/3", facts("sunrise-sunset")),
]


def run_cli(monkeypatch, conn, *args):
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: conn)
    return cli.main(["hours", "--db-url", "postgresql://stand-in/none", *args])


def test_dry_run_prints_counts_and_writes_nothing(monkeypatch, capsys):
    conn = FakeConn(CANDIDATES)
    code = run_cli(monkeypatch, conn, "--dry-run")
    out = capsys.readouterr().out
    assert code == 0
    counts = {k: int(v) for k, v in (line.split() for line in out.splitlines() if line.startswith("  "))}
    assert counts == {"places": 3, "filled": 1, "no_text": 1, "unparsed": 1}
    assert "nothing written to the database" in out
    assert conn.writes() == []
    assert not any("FOR UPDATE" in s for s, _ in conn.statements)  # a dry run locks nothing
    assert conn.rolled_back and not conn.committed


def test_run_files_the_hours_under_the_osm_source(monkeypatch, capsys):
    conn = FakeConn(CANDIDATES)
    code = run_cli(monkeypatch, conn, "--area", "nairobi")
    out = capsys.readouterr().out
    assert code == 0
    assert "© OpenStreetMap contributors (ODbL 1.0)" in out
    assert conn.committed
    kinds = [s.split()[0] + (" recompute" if "recompute" in s else "") for s in conn.writes()]
    assert kinds == ["DELETE", "INSERT", "SELECT recompute"]  # one place, the field-value path
    insert = next(p for s, p in conn.statements if s.startswith("INSERT INTO public.place_field_values"))
    assert insert["place_id"] == "place-a" and insert["osm_id"] == "node/1"
    assert (insert["src"], insert["licence_class"]) == ("src-osm", "open")
    assert insert["hours"] == hours.field_value(osm.parse_hours("Mo-Su 08:00-22:00"))
    select = next((s, p) for s, p in conn.statements if "FROM public.places p" in s)
    assert "p.hours IS NULL" in select[0] and "FOR UPDATE OF p" in select[0]  # only places with no hours, locked
    assert select[1] == (NAIROBI.min_lng, NAIROBI.min_lat, NAIROBI.max_lng, NAIROBI.max_lat)


@pytest.mark.parametrize("dry_run", [False, True])
def test_paused_or_opted_out_source_is_skipped(monkeypatch, capsys, dry_run):
    conn = FakeConn(CANDIDATES, source=("src-osm", "open", True))
    code = run_cli(monkeypatch, conn, *(["--dry-run"] if dry_run else []))
    assert code == 0
    assert "paused or opted out" in capsys.readouterr().out
    assert len(conn.statements) == 1  # the source was checked; no place was read
    assert conn.writes() == []


def test_missing_source_row_stops_the_run():
    with pytest.raises(RuntimeError, match="'osm' source is missing"):
        hours.fill_hours(FakeConn(CANDIDATES, source=None))


def test_no_database_url_says_so(monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["hours"]) == 2
    assert "DATABASE_URL is not set" in capsys.readouterr().err


# With the local database (skipped when there is none) ----------------------------------------------


def osm_places():
    elements, version = osm.read_elements(FIXTURE)
    return {p.osm_id: p for p in osm.shape(elements, NAIROBI, version)}, version


def without_hours(place, text=None):
    """The place as it sits when the loader could not read its hours: no hours, the tag kept."""
    if text is None:
        return replace(place, hours=None)
    tags = {**place.raw_facts["tags"], "opening_hours": text}
    return replace(place, hours=None, raw_facts={**place.raw_facts, "tags": tags})


def load(db_conn, *places):
    _, version = osm_places()
    osm.load_osm(db_conn, list(places), NAIROBI, version)


def place_id_of(cur, osm_id):
    cur.execute("SELECT place_id::text FROM place_sources WHERE source = 'osm' AND source_id = %s", (osm_id,))
    return cur.fetchone()[0]


def hours_of(cur, place_id):
    cur.execute("SELECT hours FROM places WHERE id = %s", (place_id,))
    return cur.fetchone()[0]


def hours_values(cur, place_id):
    cur.execute(
        "SELECT v.id::text, s.key, v.licence_class, v.is_current, v.value "
        "FROM place_field_values v JOIN sources s ON s.id = v.source_id "
        "WHERE v.place_id = %s AND v.field = 'hours' ORDER BY s.key", (place_id,))
    return cur.fetchall()


def test_hours_read_from_map_data_carry_the_credit(db_conn):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]), places[CLUB])
    with db_conn.cursor() as cur:
        bar, club = place_id_of(cur, BAR), place_id_of(cur, CLUB)
        assert hours_of(cur, bar) is None and hours_values(cur, bar) == []

    report = hours.fill_hours(db_conn)

    assert report.filled >= 1 and report.no_text >= 1 and not report.source_off
    with db_conn.cursor() as cur:
        assert hours_of(cur, bar) == osm.parse_hours("Mo-Th 16:00-23:00; Fr,Sa 16:00-02:00; Su off")
        # The hours value points at the OSM source and is the one shown.
        [(_, key, licence_class, is_current, value)] = hours_values(cur, bar)
        assert (key, licence_class, is_current) == ("osm", "open", True)
        assert value["4"] == ["16:00-02:00"]
        # The place's source row keeps licence and attribution.
        cur.execute("SELECT licence, attribution FROM place_sources WHERE place_id = %s AND source = 'osm'", (bar,))
        assert cur.fetchall() == [("ODbL-1.0", "© OpenStreetMap contributors (ODbL 1.0)")]
        # The database worked the day parts out from the new hours, in the same statement.
        cur.execute("SELECT day_parts FROM places WHERE id = %s", (bar,))
        day_parts = cur.fetchone()[0]
        assert "late" in day_parts and "evening" in day_parts and "morning" not in day_parts
        # A map record with no opening hours: nothing written.
        assert hours_of(cur, club) is None and hours_values(cur, club) == []


def test_hours_join_a_place_that_has_other_sources(src_con, db_conn):
    load_places(db_conn, transform(src_con, NAIROBI, "fixture-release"), "fixture-release")
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]))
    with db_conn.cursor() as cur:
        bar = place_id_of(cur, BAR)
        cur.execute("SELECT source_ids FROM places WHERE id = %s", (bar,))
        assert cur.fetchone()[0] == {"overture": "fixture-01"}  # joined to the Overture place
        assert hours_of(cur, bar) is None

    hours.fill_hours(db_conn)

    with db_conn.cursor() as cur:
        assert hours_of(cur, bar)["5"] == ["16:00-02:00"]
        assert [(v[1], v[3]) for v in hours_values(cur, bar)] == [("osm", True)]
        cur.execute(
            "SELECT s.key FROM place_field_values v JOIN sources s ON s.id = v.source_id "
            "WHERE v.place_id = %s AND v.field = 'name' AND v.is_current", (bar,))
        assert cur.fetchone()[0] == "overture"  # the other source's values are untouched
        cur.execute("SELECT source_ids FROM places WHERE id = %s", (bar,))
        assert cur.fetchone()[0] == {"overture": "fixture-01"}


def test_never_overwrites_hours_a_place_already_has(db_conn):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]), places[CAFE])
    venue_hours = '{"0": ["12:00-15:00"]}'
    with db_conn.cursor() as cur:
        bar, cafe = place_id_of(cur, BAR), place_id_of(cur, CAFE)
        # The venue gives its own hours before the run.
        cur.execute(
            "INSERT INTO place_field_values (place_id, field, value, source_id, licence_class) "
            "SELECT %s::uuid, 'hours', %s::jsonb, id, licence_class FROM sources WHERE key = 'venue'",
            (bar, venue_hours))
        cur.execute("SELECT private.recompute_place_fields(%s::uuid, '{}'::text[], false)", (bar,))
        assert hours_of(cur, bar) == {"0": ["12:00-15:00"]}
        cafe_before = (hours_of(cur, cafe), hours_values(cur, cafe))

    hours.fill_hours(db_conn)

    with db_conn.cursor() as cur:
        assert hours_of(cur, bar) == {"0": ["12:00-15:00"]}
        assert [(v[1], v[3]) for v in hours_values(cur, bar)] == [("venue", True)]  # no OSM value was added
        assert (hours_of(cur, cafe), hours_values(cur, cafe)) == cafe_before  # hours from the first load stay


def test_text_it_cannot_parse_is_skipped(db_conn):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR], "Mo-Fr 09:00-17:00; PH off"))

    report = hours.fill_hours(db_conn)

    assert report.unparsed >= 1
    with db_conn.cursor() as cur:
        bar = place_id_of(cur, BAR)
        assert hours_of(cur, bar) is None and hours_values(cur, bar) == []
        cur.execute("SELECT raw_facts -> 'tags' ->> 'opening_hours' FROM place_sources WHERE source_id = %s", (BAR,))
        assert cur.fetchone()[0] == "Mo-Fr 09:00-17:00; PH off"  # the text stays as it is


@pytest.mark.parametrize("switch", ["paused", "opted_out"])
def test_paused_or_opted_out_source_writes_nothing(db_conn, switch):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]))
    with db_conn.cursor() as cur:
        cur.execute(f"UPDATE sources SET {switch} = true WHERE key = 'osm'")

    report = hours.fill_hours(db_conn)

    assert report.source_off and report.counts() == {"places": 0, "filled": 0, "no_text": 0, "unparsed": 0}
    with db_conn.cursor() as cur:
        bar = place_id_of(cur, BAR)
        assert hours_of(cur, bar) is None and hours_values(cur, bar) == []


def test_second_run_writes_nothing(db_conn):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]), without_hours(places[CAFE], "by appointment"))
    first = hours.fill_hours(db_conn)
    with db_conn.cursor() as cur:
        bar, cafe = place_id_of(cur, BAR), place_id_of(cur, CAFE)
        cur.execute("SELECT count(*) FROM place_field_values")
        before = (cur.fetchone()[0], hours_values(cur, bar), hours_of(cur, bar))
        cur.execute("SELECT updated_at FROM places WHERE id = %s", (bar,))
        stamp = cur.fetchone()[0]

    second = hours.fill_hours(db_conn)

    assert first.filled >= 1 and second.filled == 0
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_field_values")
        assert (cur.fetchone()[0], hours_values(cur, bar), hours_of(cur, bar)) == before  # same rows, same IDs
        cur.execute("SELECT updated_at FROM places WHERE id = %s", (bar,))
        assert cur.fetchone()[0] == stamp
        assert hours_of(cur, cafe) is None  # still unread, still not guessed


def test_dry_run_counts_and_writes_nothing(db_conn):
    places, _ = osm_places()
    load(db_conn, without_hours(places[BAR]))
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_field_values")
        before = cur.fetchone()[0]

    report = hours.fill_hours(db_conn, dry_run=True)

    assert report.filled >= 1 and report.places >= 1
    with db_conn.cursor() as cur:
        bar = place_id_of(cur, BAR)
        assert hours_of(cur, bar) is None and hours_values(cur, bar) == []
        cur.execute("SELECT count(*) FROM place_field_values")
        assert cur.fetchone()[0] == before
