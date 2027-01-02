"""The going-out rule against the local database, through the loaders and the command. Rolled back; skips itself when
DATABASE_URL is not set (the db_conn fixture). Made-up places only, in an empty bit of sea."""

from __future__ import annotations

import os
import threading
import time
from dataclasses import replace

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


STAFF = "00000000-0000-4000-8000-0000000a1601"


def staff(conn) -> str:
    conn.execute(
        "INSERT INTO auth.users (id, email) VALUES (%s, 'pxl6r-staff@test.invalid') ON CONFLICT DO NOTHING", (STAFF,)
    )
    conn.execute(
        "INSERT INTO public.users (id, first_name, status) VALUES (%s, 'Test', 'active') ON CONFLICT DO NOTHING",
        (STAFF,),
    )
    conn.execute(
        "INSERT INTO public.staff_roles (user_id, role) VALUES (%s, 'founder') ON CONFLICT DO NOTHING", (STAFF,)
    )
    return STAFF


def last_run(conn) -> str:
    """The list of the last run. One transaction has one clock, so it goes by where the row stands."""
    return conn.execute("SELECT run_id FROM public.place_rule_changes ORDER BY ctid DESC LIMIT 1").fetchone()[0]


def changes(conn, run: str) -> list:
    return conn.execute(
        "SELECT place_id::text, change, why FROM public.place_rule_changes WHERE run_id = %s ORDER BY 1", (run,)
    ).fetchall()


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
    after, load_overture.__globals__["after_load"] = load_overture.__globals__["after_load"], lambda *a: None
    try:
        load_overture(conn, ROWS, "r0")
    finally:
        load_overture.__globals__["after_load"] = after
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
    an_hour_ago(conn)
    load_overture(conn, [row("flats", "Madeup Baobab Court", "culture", "library")], "r2")
    assert "flats" in hidden(conn)


def an_hour_ago(conn) -> None:
    """One transaction has one clock: what was loaded so far gets an older time, as in real life."""
    conn.execute(
        "UPDATE public.place_field_values SET fetched_at = fetched_at - interval '1 hour' WHERE place_id IN "
        "(SELECT id FROM public.places WHERE source_ids ->> 'overture' LIKE 'pxl6r-%')"
    )


def test_a_source_that_says_restaurant_shows_the_place_and_puts_it_on_the_list_for_a_person(conn, capsys):
    """pxl6r-fix1, finding 8."""
    load_overture(conn, ROWS, "r1")
    capsys.readouterr()
    an_hour_ago(conn)
    report = load_overture(conn, [row("flats", "Madeup Baobab Court", "food", "restaurant")], "r2")
    assert (report.shown_again, report.needs_person) == (1, 1)
    assert hidden(conn) == HIDDEN - {"flats"}
    place = ids(conn)["flats"]
    out = capsys.readouterr().out
    assert "needs a person" in out and f"Madeup Baobab Court {place}" in out and "needs person 1" in report.note()
    run = last_run(conn)
    assert f"list {run}" in out
    an_hour_ago(conn)
    # It is shown by this run; the list of a place that only waits is the next run's.
    load_overture(conn, [row("flats", "Madeup Baobab Court", "food", "restaurant")], "r3")
    assert changes(conn, last_run(conn)) == [(place, "needs_person", "clear_kind")]
    # Once a person has spoken it waits no more.
    conn.execute("SELECT private.admin_place_kind_set(%s, %s, 'restaurant', 'looked at it')", (staff(conn), place))
    done = load_overture(conn, [row("flats", "Madeup Baobab Court", "food", "restaurant")], "r4")
    assert (done.needs_person, done.hidden_by_rule) == (0, 0)


@pytest.mark.parametrize(
    ("category", "kind"),
    [("culture", "theatre_venue"), ("culture", "movie_theater"), ("drinks", "brewery"), ("wellness", "spa")],
)
def test_a_place_hidden_before_whose_source_says_a_place_to_go_is_shown_by_the_next_run(conn, category, kind):
    """pxl6r-fix2, finding 2: hidden by the rule of before, shown again and named for a person; nothing is deleted."""
    unfiltered(conn)
    conn.execute("DELETE FROM public.places WHERE source_ids ->> 'overture' <> 'pxl6r-flats' AND "
                 "source_ids ->> 'overture' LIKE 'pxl6r-%'")
    an_hour_ago(conn)
    after, load_overture.__globals__["after_load"] = load_overture.__globals__["after_load"], lambda *a: None
    try:
        load_overture(conn, [row("flats", "Madeup Baobab Court", category, kind)], "r0")
    finally:
        load_overture.__globals__["after_load"] = after
    place = ids(conn)["flats"]
    hide = {"ids": [place], "rules": ["home_name"], "words": ["court"], "run": "before", "again": False}
    conn.execute(HIDE_SQL, hide)
    assert hidden(conn) == {"flats"}
    rep = keep_rule(conn, "pxl6r-next", BOX)
    assert (rep.changed(), [n[0] for n in rep.needs_person], hidden(conn)) == ((0, 1), ["clear_kind"], set())
    assert conn.execute("SELECT category, subcategory FROM public.places WHERE id = %s", (place,)).fetchone() == (
        category, kind)


FORMS = [
    "https://{h}/home", "http://www.{h}", "{h}", "www.{h}/", "{H}/Home", "  https://{h}/  ", "{h}:8443", "https://{h}:443/",
    "m.{h}", "//{h}",
]


@pytest.mark.parametrize("loader", ["overture", "osm"])
@pytest.mark.parametrize("form", FORMS)
def test_an_event_ticket_link_is_held_back_however_the_source_writes_its_places_address(conn, form, loader):
    """pxl6r-fix2, finding 1: the loader keeps the address as its source wrote it. The same test for each way out."""
    host = f"hall-{loader}.example"
    site = form.format(h=host, H=host.upper())
    if loader == "overture":
        place_row = row("hall", "Madeup Hall")
        load_overture(conn, [replace(place_row, website=site)], "r1")
    else:
        load_osm(conn, [replace(osm(7, "Madeup Hall", "events", "event_venue"), website=site)], BOX, "v1")
    place, stored = conn.execute(
        "SELECT id, website FROM public.places WHERE name = 'Madeup Hall' AND website IS NOT NULL").fetchone()
    assert stored == site
    for n, (link, shown) in enumerate([
        (f"https://{host}/t/1", False), (f"{host}/t/2", False), (f"https://tickets.{host.upper()}:8443/t/3 ", False),
        ("https://seller.example/pxl6r", True),
    ]):
        gig = conn.execute(
            "INSERT INTO public.events (title, category, starts_at, place_id, listing_status, ticket_url) "
            "VALUES (%s, 'events', now() + interval '2 days', %s, 'live', %s) RETURNING id", (f"Gig {n}", place, link),
        ).fetchone()[0]
        out = conn.execute(
            "SELECT private.event_ticket_shown(%s), private.event_link_may_show(%s, %s)", (gig, gig, link)).fetchone()
        assert out == ((link, True) if shown else (None, False)), link


def left_over(conn, key: str) -> str:
    """A value of the sorting job without its row, as a join of two records leaves it."""
    place = ids(conn)[key]
    conn.execute(
        "INSERT INTO public.place_field_values (place_id, field, value, source_id, licence_class, confidence) "
        "SELECT %s, 'category', '\"events\"', id, 'ours', 0.9 FROM public.sources WHERE key = 'staff'",
        (place,),
    )
    conn.execute("SELECT private.recompute_place_fields(%s, '{}', false)", (place,))
    return place


def test_a_place_that_cannot_be_hidden_is_skipped_and_named_and_the_load_goes_on(conn, capsys):
    """pxl6r-fix1, finding 3."""
    unfiltered(conn)
    place = left_over(conn, "school")
    before = state(conn)
    dry = keep_rule(conn, "none", BOX, dry_run=True)
    assert state(conn) == before
    assert sum(dry.hidden.values()) == 2
    assert dry.needs_person == [("left_over", "school_name", "school", place, "Madeup Testville School")]
    print_report("test", dry, True)
    out = capsys.readouterr().out
    assert "needs a person: 1" in out and f"Madeup Testville School (school) {place}" in out

    report = load_overture(conn, [*ROWS, row("new", "Madeup New Grill", "food", "restaurant", 9)], "r1")
    assert (report.upserted, report.hidden_by_rule, report.needs_person) == (7, 2, 1)
    assert hidden(conn) == HIDDEN - {"school"} and "new" in ids(conn)
    run = last_run(conn)
    assert (place, "needs_person", "left_over") in changes(conn, run)
    # Nothing of it was touched, and an undo of the run leaves it alone as well.
    assert conn.execute("SELECT count(*) FROM public.place_kinds WHERE place_id = %s", (place,)).fetchone() == (0,)
    assert undo(NoCommit(conn), run) == 2
    assert hidden(conn) == set()


def test_a_step_the_database_refuses_for_one_place_stops_no_load(conn):
    unfiltered(conn)
    place = ids(conn)["flats"]
    conn.execute(
        f"""CREATE FUNCTION pg_temp.refuse() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF new.place_id = '{place}' THEN RAISE EXCEPTION 'no' USING errcode = '55000'; END IF;
          RETURN new;
        END $$"""
    )
    conn.execute(
        "CREATE TRIGGER refuse BEFORE INSERT ON public.place_rule_hides FOR EACH ROW EXECUTE FUNCTION pg_temp.refuse()"
    )
    report = load_overture(conn, ROWS, "r1")
    assert (report.hidden_by_rule, report.needs_person) == (2, 1)
    assert hidden(conn) == HIDDEN - {"flats"}
    assert (place, "needs_person", "error") in changes(conn, last_run(conn))


def test_an_undo_gives_back_the_state_before_that_run_also_on_one_day(conn):
    """pxl6r-fix1, finding 6: one load hides it, a second shows it again, both today."""
    load_overture(conn, ROWS, "r1")
    first = last_run(conn)
    load_osm(conn, [osm(1, "Madeup Baobab Court", "events", "event_venue", 0)], BOX, "v1")
    second = last_run(conn)
    load_overture(conn, [row("flats", "Madeup Baobab Hall")], "r2")  # a third one that changes nothing here
    assert first != second and hidden(conn) == HIDDEN - {"flats"}
    # Undone in the order they were made: the first has nothing left to do for the place, it is shown already.
    conn.execute("SAVEPOINT before")
    undo(NoCommit(conn), first)
    assert hidden(conn) == set()
    conn.execute("ROLLBACK TO before")
    # The last one first: hidden again, and then shown as it was before all.
    undo(NoCommit(conn), second)
    assert hidden(conn) == HIDDEN
    undo(NoCommit(conn), first)
    assert hidden(conn) == set()
    place = ids(conn)["flats"]
    assert conn.execute("SELECT category FROM public.places WHERE id = %s", (place,)).fetchone() == ("events",)


def test_hidden_and_shown_again_in_one_run_is_no_change(conn):
    unfiltered(conn)
    place = ids(conn)["flats"]
    hide = {"ids": [place], "rules": ["home_name"], "words": ["court"], "run": "pxl6r-one", "again": False}
    conn.execute(HIDE_SQL, hide)
    conn.execute("SELECT private.place_rule_show(%s, 'rule', 'pxl6r-one')", (place,))
    assert changes(conn, "pxl6r-one") == []
    assert undo(NoCommit(conn), "pxl6r-one") == 0
    assert hidden(conn) == set()


def test_two_runs_at_once_the_second_finds_it_done_and_goes_on():
    """pxl6r-fix1, finding 7. Two connections, so this one commits; it takes its places away again."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("DATABASE_URL not set")
    spot = BBox(LNG + 0.3, LAT - 0.05, LNG + 0.4, LAT + 0.05)
    with psycopg.connect(url) as one, psycopg.connect(url) as two, psycopg.connect(url, autocommit=True) as watch:
        try:
            place = one.execute(
                "INSERT INTO public.places (name, category, subcategory, location, source_ids, listing_status) "
                "VALUES ('Madeup Twice Court', 'events', 'event_venue', extensions.st_setsrid("
                'extensions.st_makepoint(%s, %s), 4326)::extensions.geography, \'{"overture": "pxl6r-twice"}\', '
                "'live') RETURNING id::text",
                (LNG + 0.35, LAT),
            ).fetchone()[0]
            one.commit()
            assert keep_rule(one, "pxl6r-at-once-1", spot).changed() == (1, 0)  # not committed yet
            second: list = []
            thread = threading.Thread(target=lambda: second.append(keep_rule(two, "pxl6r-at-once-2", spot)))
            pid = two.info.backend_pid
            thread.start()
            for _ in range(200):  # until it stands still behind the first
                if watch.execute(
                    "SELECT wait_event_type = 'Lock' FROM pg_stat_activity WHERE pid = %s", (pid,)
                ).fetchone()[0]:
                    break
                time.sleep(0.05)
            one.commit()
            thread.join(30)
            assert second, "the second run failed"
            assert (second[0].changed(), second[0].already, second[0].needs_person) == ((0, 0), 1, [])
            two.commit()
            assert watch.execute(
                "SELECT run_id FROM public.place_rule_hides WHERE place_id = %s", (place,)
            ).fetchone() == ("pxl6r-at-once-1",)
        finally:
            one.rollback()
            two.rollback()
            watch.execute("DELETE FROM public.places WHERE source_ids ->> 'overture' = 'pxl6r-twice'")


def test_two_loads_at_once_that_want_to_hide_each_others_places_both_end_well(monkeypatch):
    """pxl6r-fix2, finding 3. Each load has written its own place and holds it when the rule wants both."""
    psycopg = pytest.importorskip("psycopg")
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("DATABASE_URL not set")

    def far(key: str, name: str, step: int) -> PlaceRow:
        return replace(row(key, name), lng=LNG + 0.5 + step * 0.005)

    # Each load reaches over the other's place.
    files = [
        [far("left", "Madeup Left Court", 0), far("left-hall", "Madeup Left Hall", 3)],
        [far("right", "Madeup Right Court", 1), far("right-hall", "Madeup Right Hall", -2)],
    ]
    rule = going_out.after_load
    both_wrote = threading.Barrier(2)
    ends: dict[int, object] = {}

    def load(n: int) -> None:
        try:
            with psycopg.connect(url) as conn:
                ends[n] = load_overture(conn, files[n], "r1")
        except Exception as exc:  # noqa: BLE001
            ends[n] = exc

    def together(*args) -> None:
        both_wrote.wait(20)
        rule(*args)

    with psycopg.connect(url, autocommit=True) as watch:
        was = watch.execute("SELECT paused, opted_out FROM public.sources WHERE key = 'overture'").fetchone()
        try:
            watch.execute("UPDATE public.sources SET paused = false, opted_out = false WHERE key = 'overture'")
            monkeypatch.setitem(load_overture.__globals__, "after_load", lambda *a: None)
            for n in (0, 1):
                load(n)
            assert hidden(watch) == set()
            monkeypatch.setitem(load_overture.__globals__, "after_load", together)
            threads = [threading.Thread(target=load, args=(n,)) for n in (0, 1)]
            for t in threads:
                t.start()
            for t in threads:
                t.join(40)
            assert [getattr(ends[n], "hidden_by_rule", ends[n]) for n in (0, 1)] in ([1, 1], [2, 0], [0, 2])
            assert hidden(watch) == {"left", "right"}
        finally:
            watch.execute("DELETE FROM public.places WHERE source_ids ->> 'overture' LIKE 'pxl6r-%'")
            watch.execute("UPDATE public.sources SET paused = %s, opted_out = %s WHERE key = 'overture'", was)


def test_the_names_of_the_runs_and_their_lists_can_be_printed(conn, capsys, monkeypatch):
    unfiltered(conn)
    place = left_over(conn, "school")
    keep_rule(conn, "pxl6r-names", BOX)
    psycopg = pytest.importorskip("psycopg")

    class Same:
        def __enter__(self):
            return conn

        def __exit__(self, *a):
            return False

    monkeypatch.setattr(psycopg, "connect", lambda url: Same())
    assert going_out.main(["--runs", "--db-url", "x"]) == 0
    assert "pxl6r-names\thidden 2\tshown 0\tneeds a person 1" in capsys.readouterr().out
    assert going_out.main(["--list", "pxl6r-names", "--db-url", "x"]) == 0
    out = capsys.readouterr().out
    assert f"needs_person\tschool_name\tschool\t{place}\tMadeup Testville School\tan old value" in out
    assert "2 changes in pxl6r-names; 1 places need a person" in out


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
    if how == "kind":
        conn.execute("SELECT private.admin_place_kind_set(%s, %s, 'event_venue', 'looked at it')", (staff(conn), place))
    elif how == "category":
        conn.execute(
            "SELECT private.admin_place_edit(%s, %s, '{\"category\":\"events\"}', 'looked at it')", (staff(conn), place)
        )
    elif how == "listing":
        conn.execute(
            "SELECT private.admin_listing_status(%s, 'places', %s, 'hidden', 'looked at it')", (staff(conn), place)
        )
        load_overture(conn, ROWS, "r2")
        assert conn.execute("SELECT listing_status FROM public.places WHERE id = %s", (place,)).fetchone() == (
            "hidden",
        )
        conn.execute(
            "SELECT private.admin_listing_status(%s, 'places', %s, 'live', 'it is a hall')", (staff(conn), place)
        )
    else:
        conn.execute("UPDATE public.places SET claimed_by = %s WHERE id = %s", (staff(conn), place))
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
