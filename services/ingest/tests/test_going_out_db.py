"""The going-out rule against the local database, through the loaders and the command. Rolled back; skips itself when
DATABASE_URL is not set (the db_conn fixture). Made-up places only, in an empty bit of sea."""

from __future__ import annotations

import pytest

from tonightly_ingest import going_out
from tonightly_ingest.areas import BBox
from tonightly_ingest.going_out import HIDE_SQL, keep_rule, print_report, shown_kind, undo
from tonightly_ingest.load import load_overture
from tonightly_ingest.osm import OsmPlace, load_osm
from tonightly_ingest.overture import PlaceRow

LNG, LAT = 41.5, -3.5
BOX = BBox(LNG - 0.05, LAT - 0.05, LNG + 0.05, LAT + 0.05)


def row(key: str, name: str, category="events", kind: str | None = "event_venue", step=0) -> PlaceRow:
    return PlaceRow(
        overture_id=f"pxl6r-{key}",
        name=name,
        category=category,
        subcategory=kind,
        lng=LNG + step * 0.005,
        lat=LAT,
        address=None,
        locality=None,
        country="KE",
        phone=None,
        website="https://made-up.example",
        confidence=0.9,
        status="open",
        licence="CDLA-Permissive-2.0",
        attribution="test",
        raw_facts={},
    )


ROWS = [
    row("flats", "Madeup Baobab Court", step=0),
    row("school", "Madeup Testville School", step=1),
    row("gate", "Madeup Old Gate", "culture", "historic_site", step=2),
    row("grill", "Madeup Court Grill", "food", "restaurant", step=3),
    row("museum", "Madeup Test Museum", "culture", "museum", step=4),
    row("stay", "Madeup Sea Apartments", "hospitality", "service_apartment", step=5),
]
HIDDEN = {"flats", "school", "gate"}


def osm(num: int, name: str, category: str, kind: str, step=0) -> OsmPlace:
    return OsmPlace(
        osm_id=f"node/99887700{num}",
        name=name,
        category=category,
        subcategory=kind,
        lng=LNG + step * 0.005,
        lat=LAT,
        address=None,
        locality=None,
        country=None,
        phone=None,
        website=None,
        instagram=None,
        hours=None,
        status="unverified",
        raw_facts={"tags": {}, "url": "https://www.openstreetmap.org/node/1"},
    )


def ids(conn) -> dict[str, str]:
    return {
        k.removeprefix("pxl6r-"): v
        for k, v in conn.execute(
            "SELECT source_ids ->> 'overture', id::text FROM public.places "
            "WHERE source_ids ->> 'overture' LIKE 'pxl6r-%'"
        )
    }


def hidden(conn) -> set[str]:
    return {
        k.removeprefix("pxl6r-")
        for (k,) in conn.execute(
            "SELECT source_ids ->> 'overture' FROM public.places p WHERE source_ids ->> 'overture' LIKE 'pxl6r-%' "
            "AND private.place_rule_hidden(p.id) AND NOT private.is_going_out(p.category, p.subcategory)"
        )
    }


def state(conn) -> list:
    """Everything a refresh could change, but for the time it was last seen."""
    return [
        conn.execute(q).fetchall()
        for q in (
            "SELECT id, name, category, subcategory, website, listing_status, status FROM public.places "
            "WHERE source_ids ->> 'overture' LIKE 'pxl6r-%' ORDER BY id",
            "SELECT v.place_id, v.field, v.value, v.source_id, v.is_current, v.confidence "
            "FROM public.place_field_values v JOIN public.places p "
            "ON p.id = v.place_id WHERE p.source_ids ->> 'overture' LIKE 'pxl6r-%' ORDER BY 1, 2, 4",
            "SELECT place_id, rule, word, state, run_id, was FROM public.place_rule_hides ORDER BY 1",
            "SELECT place_id, state, kind, method, why FROM public.place_kinds ORDER BY 1",
            "SELECT run_id, place_id, change FROM public.place_rule_changes ORDER BY 1, 2",
        )
    ]


@pytest.fixture()
def conn(db_conn):
    db_conn.execute(
        "UPDATE public.sources SET paused = false, opted_out = false WHERE key IN ('overture', 'osm', 'wikidata')"
    )
    return db_conn


def unfiltered(conn) -> None:
    """The places as they were before the rule was there."""
    conn.execute("DELETE FROM public.places WHERE source_ids ->> 'overture' LIKE 'pxl6r-%'")
    going_out_keep, load_overture.__globals__["keep_rule"] = (
        load_overture.__globals__["keep_rule"],
        lambda *a, **k: going_out.Report(),
    )
    try:
        load_overture(conn, ROWS, "r0")
    finally:
        load_overture.__globals__["keep_rule"] = going_out_keep
    assert hidden(conn) == set()


def test_a_load_hides_them_at_once_and_the_same_file_again_changes_nothing(conn):
    first = load_overture(conn, ROWS, "r1")
    assert hidden(conn) == HIDDEN
    assert (first.hidden_by_rule, first.shown_again) == (3, 0)
    assert "hidden by rule 3" in first.note()
    # The place, its facts and its source stay, and the listing is live: a plan that holds it still opens.
    kept = conn.execute(
        "SELECT name, website, listing_status, subcategory FROM public.places WHERE id = %s", (ids(conn)["gate"],)
    ).fetchone()
    assert kept == ("Madeup Old Gate", "https://made-up.example", "live", "historic_site")
    before = state(conn)
    second = load_overture(conn, ROWS, "r2")
    assert (second.hidden_by_rule, second.shown_again) == (0, 0)
    assert state(conn) == before


def test_a_source_that_changes_its_word_does_not_show_a_hidden_place_again(conn):
    load_overture(conn, ROWS, "r1")
    load_overture(conn, [row("flats", "Madeup Baobab Court", "food", "restaurant")], "r2")
    assert "flats" in hidden(conn)


def test_a_second_source_that_comes_later_brings_the_place_back(conn):
    load_overture(conn, ROWS, "r1")
    report, _ = load_osm(conn, [osm(1, "Madeup Baobab Court", "events", "event_venue", 0)], BOX, "v1")
    assert (report.matched, report.new, report.shown_again) == (1, 0, 1)
    assert hidden(conn) == HIDDEN - {"flats"}
    place = ids(conn)["flats"]
    assert conn.execute("SELECT category FROM public.places WHERE id = %s", (place,)).fetchone() == ("events",)
    assert conn.execute("SELECT count(*) FROM public.place_kinds WHERE place_id = %s", (place,)).fetchone() == (0,)
    load_overture(conn, ROWS, "r2")  # and it stays back
    assert hidden(conn) == HIDDEN - {"flats"}


def test_a_hidden_place_is_matched_by_what_its_source_said_not_as_other(conn):
    load_overture(conn, ROWS, "r1")
    # A cafe with the name of a hidden historic site: the kinds clash, so a person decides, as before the rule.
    report, _ = load_osm(conn, [osm(2, "Madeup Old Gate", "food", "cafe", 2)], BOX, "v1")
    assert (report.matched, report.unsure) == (0, 1)
    assert "gate" in hidden(conn)


def test_a_historic_site_from_the_open_map_alone_is_shown(conn):
    load_osm(
        conn,
        [osm(3, "Madeup Fort", "culture", "historic_site", 7), osm(4, "Madeup Sea School", "events", "event_venue", 8)],
        BOX,
        "v1",
    )
    assert conn.execute(
        "SELECT count(*) FROM public.place_rule_hides h JOIN public.places p ON p.id = h.place_id "
        "WHERE p.name IN ('Madeup Fort', 'Madeup Sea School')"
    ).fetchone() == (0,)


@pytest.mark.parametrize("how", ["kind", "category", "listing", "claimed"])
def test_a_person_wins_and_the_next_refresh_leaves_it(conn, how):
    load_overture(conn, ROWS, "r1")
    place = ids(conn)["school"]
    staff = "00000000-0000-4000-8000-0000000a1601"
    conn.execute(
        "INSERT INTO auth.users (id, email) VALUES (%s, 'pxl6r-staff@test.invalid') ON CONFLICT DO NOTHING", (staff,)
    )
    conn.execute(
        "INSERT INTO public.users (id, first_name, status) VALUES (%s, 'Test', 'active') ON CONFLICT DO NOTHING",
        (staff,),
    )
    conn.execute("INSERT INTO public.staff_roles (user_id, role) VALUES (%s, 'founder')", (staff,))
    if how == "kind":
        conn.execute("SELECT private.admin_place_kind_set(%s, %s, 'event_venue', 'looked at it')", (staff, place))
    elif how == "category":
        conn.execute(
            "SELECT private.admin_place_edit(%s, %s, '{\"category\":\"events\"}', 'looked at it')", (staff, place)
        )
    elif how == "listing":
        conn.execute("SELECT private.admin_listing_status(%s, 'places', %s, 'hidden', 'looked at it')", (staff, place))
        load_overture(conn, ROWS, "r2")
        assert conn.execute("SELECT listing_status FROM public.places WHERE id = %s", (place,)).fetchone() == (
            "hidden",
        )
        conn.execute("SELECT private.admin_listing_status(%s, 'places', %s, 'live', 'it is a hall')", (staff, place))
    else:
        conn.execute("UPDATE public.places SET claimed_by = %s WHERE id = %s", (staff, place))
    for release in ("r3", "r4"):
        load_overture(conn, ROWS, release)
        assert hidden(conn) == HIDDEN - {"school"}
        assert conn.execute("SELECT category FROM public.places WHERE id = %s", (place,)).fetchone() == ("events",)


def test_the_command_dry_then_real_then_resumed_then_undone_exactly(conn, capsys):
    unfiltered(conn)
    before = state(conn)
    dry = keep_rule(conn, "none", BOX, dry_run=True)
    assert state(conn) == before
    assert dry.hidden == {
        ("home_name", "events", "event_venue"): 1,
        ("school_name", "events", "event_venue"): 1,
        ("historic_site", "culture", "historic_site"): 1,
    }
    print_report("test", dry, True)
    out = capsys.readouterr().out
    assert "would be hidden: 3" in out and "- Madeup Old Gate" in out and "culture / historic_site: 1" in out

    # Stopped after one place, then the same run goes on: one list, each place in it once.
    places = ids(conn)
    conn.execute(
        HIDE_SQL,
        {
            "ids": [places["gate"]],
            "rules": ["historic_site"],
            "words": ["historic site"],
            "run": "pxl6r-run",
            "again": False,
        },
    )
    done = keep_rule(conn, "pxl6r-run", BOX, page=2)
    assert (sum(done.hidden.values()), done.already) == (2, 1)
    assert hidden(conn) == HIDDEN
    assert conn.execute("SELECT count(*) FROM public.place_rule_changes WHERE run_id = 'pxl6r-run'").fetchone() == (3,)
    again = keep_rule(conn, "pxl6r-run", BOX)
    assert (again.changed(), again.already) == ((0, 0), 3)

    # A place another run hid is not touched by this undo.
    load_overture(conn, [row("other", "Madeup Other Flats", step=6)], "r1")
    assert undo(NoCommit(conn), "pxl6r-run", page=2) == 3
    assert hidden(conn) == {"other"}
    after = state(conn)
    assert [r for r in after[0] if "Other" not in r[1]] == before[0]
    others = ids(conn)["other"]
    assert [r for r in after[1] if str(r[0]) != others] == before[1]
    assert [r for r in after[3] if str(r[0]) != others] == before[3]
    assert undo(NoCommit(conn), "pxl6r-run") == 0

    # What was undone stays shown through a refresh, until somebody asks for it again.
    load_overture(conn, ROWS, "r5")
    assert hidden(conn) == {"other"}
    assert keep_rule(conn, "pxl6r-two", BOX).kept["undone"] == 3
    assert keep_rule(conn, "pxl6r-two", BOX, again=True).changed() == (3, 0)
    assert hidden(conn) == HIDDEN | {"other"}


def test_undo_gives_back_the_kind_the_sorting_job_had_given(conn):
    unfiltered(conn)
    place = ids(conn)["flats"]
    conn.execute(
        "SELECT private.place_kind_record(%s, 'event_venue', 'mapped', 0.95, 'test', array['event_venue'])", (place,)
    )
    before = state(conn)
    keep_rule(conn, "pxl6r-run", BOX)
    assert "flats" in hidden(conn)
    # The job's next run does not see it, and cannot show it.
    assert conn.execute(
        "SELECT count(*) FROM private.place_kind_pending(null, null, null, null, 100000) x WHERE x.place_id = %s",
        (place,),
    ).fetchone() == (0,)
    assert conn.execute(
        "SELECT private.place_kind_record(%s, 'event_venue', 'mapped', 0.95, 'test')", (place,)
    ).fetchone() == ("kept",)
    undo(NoCommit(conn), "pxl6r-run")
    assert state(conn)[3] == before[3]


def test_a_file_reads_shown_kinds_as_the_database_does(conn):
    for category, kind in [
        ("food", "restaurant"),
        ("other", None),
        ("business", "coworking_space"),
        ("business", "Business Centre"),
        ("business", "conference_center"),
        ("culture", None),
    ]:
        assert conn.execute("SELECT private.is_going_out(%s, %s)", (category, kind)).fetchone()[0] == shown_kind(
            category, kind
        )


class NoCommit:
    """The fixture rolls everything back."""

    def __init__(self, conn):
        self._conn = conn

    def cursor(self):
        return self._conn.cursor()

    def commit(self) -> None:
        pass
