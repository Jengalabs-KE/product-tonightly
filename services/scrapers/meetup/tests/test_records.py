"""What is stored: facts only, provenance on every record, nothing about people; purge and takedown hold."""

from __future__ import annotations

import json
import socket

import pytest
from discovery import pii
from discovery.cli import main as discovery_main

from conftest import E1, E4, FIXTURES, NOW
from scrape_meetup.__main__ import main
from scrape_meetup.job import run_job

# Made-up people details carried by the fixture pages. None of them may be stored.
PEOPLE = ("Wanjiru", "Testperson", "Otieno", "Madeup", "Akinyi", "Fakename", "madeup_handle", "fake.person",
          "akinyi.fake", "example.com", "700 000 00", "70000000", "photo-of-a-person", "meetupstatic",
          "members/90000001", "Bring your own laptop", "curiosity")


def run_fixtures(store, optout, dry_run=False):
    return run_job(_cfg(), store=store, optout=optout, now=NOW, dry_run=dry_run, fixtures=FIXTURES)


def _cfg():
    from scrape_meetup.config import load_config

    return load_config()


def dump(store) -> str:
    out = []
    for (table,) in store.db.execute("select name from sqlite_master where type='table'").fetchall():
        for row in store.db.execute(f"select * from {table}").fetchall():
            out.append(json.dumps([str(v) for v in tuple(row)]))
    return "\n".join(out)


def visible(store) -> dict[str, str]:
    return {r["title"]: r["visibility"] for r in store.db.execute("select title, visibility from discovery_items")}


def test_fixtures_mode_never_touches_the_network(store, optout, monkeypatch):
    def no_network(*a, **k):
        raise AssertionError("fixtures mode opened a socket")

    monkeypatch.setattr(socket.socket, "connect", no_network)
    monkeypatch.setattr(socket.socket, "connect_ex", no_network)
    monkeypatch.setattr(socket, "create_connection", no_network)
    monkeypatch.setattr(socket, "getaddrinfo", no_network)
    rep = run_fixtures(store, optout)
    assert rep.ran and rep.mode == "fixtures"
    assert rep.outcome.event_pages == 4


def test_keeps_nairobi_events_and_drops_online_and_elsewhere(store, optout):
    rep = run_fixtures(store, optout)
    assert set(visible(store)) == {"Maker Night: build a weather station", "Saturday Book Swap"}
    dropped = dict(rep.pipeline.dropped)
    assert dropped["Online Talk: sensors on a budget"] == "online event (not kept)"
    assert dropped["Coast Meetup: kites on the beach"] == "outside Nairobi (not kept)"
    assert rep.notes["pages_with_attendance_not_kept"] == 1  # the book swap's "42 going": reported, not kept


def test_keeps_the_listed_facts(store, optout):
    run_fixtures(store, optout)
    row = store.db.execute("select payload from discovery_items where title like 'Maker Night%'").fetchone()
    p = json.loads(row[0])
    assert p["venue_name"] == "Example Hub Westlands"
    assert p["address"].startswith("1 Example Road")
    assert p["area"] == "Westlands"
    assert (p["lat"], p["lng"]) == (-1.265, 36.803)
    assert (p["price_min"], p["currency"]) == (500.0, "KES")
    assert p["status"] == "scheduled"
    assert p["ticket_url"] == E1
    assert p["start"].startswith("2027-06-12T18:30")
    assert p["organiser"] is None and p["performers"] == []
    # discovery writes its own one-line summary; nothing of the page's description is in it
    assert p["short_description"] == "Events at Example Hub Westlands. From KES 500."


def test_no_person_is_stored(store, optout):
    run_fixtures(store, optout)
    text = dump(store)
    for needle in PEOPLE:
        assert needle.lower() not in text.lower(), needle
    rep = pii.scan(store.db)
    assert rep.clean, rep.findings


def test_every_record_has_provenance(store, optout):
    run_fixtures(store, optout)
    rows = store.db.execute("select source_id, url, licence, fetched_at from discovery_item_sources").fetchall()
    assert len(rows) == 2
    for r in rows:
        assert r["source_id"] == "scrape:meetup"
        assert r["url"] in (E1, E4)
        assert r["licence"] == "public-page-facts"
        assert r["fetched_at"]
    for (payload,) in store.db.execute("select payload from discovery_items").fetchall():
        for s in json.loads(payload)["sources"]:
            assert s["source"] == "scrape:meetup" and s["url"] and s["licence"] and s["fetched_at"]


def test_purge_hides_everything_and_nothing_comes_back(store, optout):
    run_fixtures(store, optout)
    res = store.purge_source("scrape:meetup", NOW, "kill switch test")
    assert res.items_hidden == 2
    assert set(visible(store).values()) == {"taken_down"}
    again = run_fixtures(store, optout)
    assert not again.ran
    assert again.gate.reasons == ["scrape:meetup is purged by the kill switch (discovery purge-source)"]
    assert set(visible(store).values()) == {"taken_down"}


def test_takedown_hides_one_item_and_it_does_not_come_back(store, optout):
    run_fixtures(store, optout)
    item = store.db.execute("select id from discovery_items where title = 'Saturday Book Swap'").fetchone()[0]
    store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser", item_id=item)
    again = run_fixtures(store, optout)
    assert again.ran
    v = visible(store)
    assert v["Saturday Book Swap"] == "taken_down"
    assert v["Maker Night: build a weather station"] != "taken_down"
    assert any(title == "Saturday Book Swap" for title, _ in again.pipeline.dropped)


def test_discovery_commands_work_on_the_jobs_store(tmp_path, capsys):
    """Takedown and kill switch go through discovery's own commands on the same SQLite store."""
    db, opt = tmp_path / "d.db", tmp_path / "optout.json"
    assert main(["run", "--fixtures", str(FIXTURES), "--db", str(db), "--now", NOW.isoformat()]) == 0
    assert discovery_main(["takedown", "--url", E1, "--reason", "test", "--requested-by", "organiser",
                           "--db", str(db), "--optout", str(opt)]) == 0
    assert discovery_main(["purge-source", "--source", "scrape:meetup", "--reason", "test", "--db", str(db)]) == 0
    out = capsys.readouterr().out
    assert "Taken down url" in out and "Purged scrape:meetup" in out
    assert main(["run", "--fixtures", str(FIXTURES), "--db", str(db), "--now", NOW.isoformat()]) == 0
    assert "purged by the kill switch" in capsys.readouterr().out


def test_fixtures_dry_run_cli_prints_a_summary(capsys):
    assert main(["run", "--dry-run", "--fixtures", str(FIXTURES), "--now", NOW.isoformat()]) == 0
    out = capsys.readouterr().out
    assert "from fixtures, no network" in out
    assert "Live gate is closed" in out


READERS_GROUP = "https://www.meetup.com/nairobi-example-readers/"
READERS_NAME = "Nairobi Example Readers"  # made-up organiser of the Kilimani fixture event


def _dump_written_by_the_job(store) -> str:
    """Every table the job writes to. The opt-out list and the takedown record hold the target by design."""
    out = []
    for (table,) in store.db.execute("select name from sqlite_master where type='table'").fetchall():
        if table in ("discovery_optouts", "discovery_takedowns"):
            continue
        for row in store.db.execute(f"select * from {table}").fetchall():
            out.append(json.dumps([str(v) for v in tuple(row)]))
    return "\n".join(out)


def test_group_takedown_hides_stored_events_at_once_and_they_stay_hidden(store, optout):
    run_fixtures(store, optout)
    assert visible(store)["Saturday Book Swap"] != "taken_down"
    res = store.takedown(optout, NOW, reason="group asked", requested_by="organiser", url=READERS_GROUP)
    assert res.items_hidden == 1
    v = visible(store)
    assert v["Saturday Book Swap"] == "taken_down"
    assert v["Maker Night: build a weather station"] != "taken_down"
    again = run_fixtures(store, optout)
    assert again.ran
    assert visible(store)["Saturday Book Swap"] == "taken_down"


def test_group_takedown_does_not_hide_a_group_with_the_same_first_letters(store, optout):
    run_fixtures(store, optout)
    before = visible(store)
    for target in ("https://www.meetup.com/nairobi-example", "https://www.meetup.com/nairobi-example-read",
                   "https://www.meetup.com/nairobi-example-maker"):
        res = store.takedown(optout, NOW, reason="test", requested_by="organiser", url=target)
        assert res.items_hidden == 0
    assert visible(store) == before


def test_organiser_takedown_stops_new_events_and_hides_the_stored_one_when_read_again(store, optout):
    run_fixtures(store, optout)
    store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser", organiser=READERS_NAME)
    assert visible(store)["Saturday Book Swap"] != "taken_down"  # stored facts do not name the organiser
    again = run_fixtures(store, optout)
    assert again.ran
    assert visible(store)["Saturday Book Swap"] == "taken_down"
    assert visible(store)["Maker Night: build a weather station"] != "taken_down"
    assert any("opted-out" in why for _, why in again.pipeline.dropped)
    assert READERS_NAME not in again.summary()
    assert READERS_NAME not in _dump_written_by_the_job(store)


def test_organiser_on_the_opt_out_list_means_no_new_event_is_stored(store, optout):
    optout.add("organisers", READERS_NAME)
    rep = run_fixtures(store, optout)
    assert rep.ran
    assert "Saturday Book Swap" not in visible(store)
    assert READERS_NAME not in rep.summary()
    assert READERS_NAME not in _dump_written_by_the_job(store)


def test_organiser_dry_run_changes_nothing(store, optout):
    run_fixtures(store, optout)
    optout.add("organisers", READERS_NAME)
    run_fixtures(store, optout, dry_run=True)
    assert visible(store)["Saturday Book Swap"] != "taken_down"
