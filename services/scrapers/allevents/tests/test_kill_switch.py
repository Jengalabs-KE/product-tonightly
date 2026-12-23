"""The kill switch and takedown path, on made-up records tagged scrape:allevents in a temporary SQLite store.

The records are invented for the test; nothing here came from the site. The existing discovery commands
(`discovery purge-source`, `discovery takedown`) do the work; this job only reads what they leave behind.
"""

from datetime import UTC, datetime, timedelta

import pytest
from discovery.cli import main as discovery_main
from discovery.dedupe import Cluster
from discovery.models import Decision, Event, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.scoring import Verdict
from discovery.store import Store

from scrape_allevents.job import DOMAIN_DOWN, PAUSED, PURGED, SOURCE_ID, TERMS_FORBID, main, run

from conftest import CONFIG

NOW = datetime(2026, 12, 8, 18, 0, tzinfo=UTC)
OTHER = "ical:made-up-venue"


def event(item_id: str, title: str, source: str, url: str) -> Event:
    link = SourceLink(source=source, source_type=SourceType.TICKETING, url=url, licence="test-made-up", fetched_at=NOW)
    return Event(id=item_id, title=title, start=NOW + timedelta(days=2), end=None, timezone="Africa/Nairobi",
                 category="events", venue_name="Made-up Hall", sources=[link])


def save(store: Store, item: Event, members: list[Event]) -> None:
    item.sources = [m.sources[0] for m in members]
    verdict = Verdict(Decision.PUBLISH, 0.95, {}, {}, [])
    assert store.save(Cluster(item=item, members=members), verdict, NOW, None) == "new"


@pytest.fixture
def store(tmp_path):
    """Three made-up items: two only from scrape:allevents, one from scrape:allevents and another source."""
    s = Store(tmp_path / "discovery.sqlite")
    a = event("ev-a", "Made-up Jazz Night", SOURCE_ID, "https://allevents.in/nairobi/made-up-jazz-night/1")
    b = event("ev-b", "Made-up Comedy Show", SOURCE_ID, "https://allevents.in/nairobi/made-up-comedy/2")
    c1 = event("ev-c", "Made-up Food Fair", SOURCE_ID, "https://allevents.in/nairobi/made-up-food-fair/3")
    c2 = event("ev-c-2", "Made-up Food Fair", OTHER, "https://example.org/food-fair.ics")
    save(s, a, [a])
    save(s, b, [b])
    save(s, event("ev-c", "Made-up Food Fair", SOURCE_ID, c1.sources[0].url), [c1, c2])
    yield s
    s.close()


def live_from_allevents(store: Store) -> int:
    return store.db.execute(
        "select count(*) from discovery_item_sources where source_id = ? and hidden = false", (SOURCE_ID,)).fetchone()[0]


def test_records_tagged_with_the_source(store):
    assert live_from_allevents(store) == 3
    assert run(CONFIG, store=store).reasons == [TERMS_FORBID]  # nothing purged yet


def test_purge_source_removes_records_and_stops_the_job(store):
    res = store.purge_source(SOURCE_ID, NOW, "test: kill switch")
    assert res.sources_hidden == 3
    assert res.items_hidden == 2  # the two allevents-only items
    assert live_from_allevents(store) == 0
    assert store.get("ev-a")["visibility"] == "taken_down"
    assert store.get("ev-b")["visibility"] == "taken_down"
    kept = store.get("ev-c")  # had another source: rebuilt from it, still shown
    assert kept["visibility"] != "taken_down"
    assert [x.source for x in store.item("ev-c").sources] == [OTHER]
    report = run(CONFIG, store=store)
    assert PURGED in report.reasons and report.requests == 0


def test_purge_source_cli_on_a_temp_store(store, tmp_path, capsys):
    path = str(tmp_path / "discovery.sqlite")
    store.close()
    assert discovery_main(["purge-source", "--source", SOURCE_ID, "--reason", "test", "--db", path,
                           "--now", NOW.isoformat()]) == 0
    assert "Purged scrape:allevents" in capsys.readouterr().out
    assert main(["run", "--dry-run", "--db", path]) == 0
    out = capsys.readouterr().out
    assert out.startswith("stopped: terms forbid crawling") and PURGED in out


def test_takedown_by_url_hides_one_record(store, tmp_path):
    optout = OptOutList(path=tmp_path / "optout.json")
    res = store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser",
                         url="https://allevents.in/nairobi/made-up-jazz-night/1")
    assert res.items_hidden == 1
    assert store.get("ev-a")["visibility"] == "taken_down"
    assert store.get("ev-b")["visibility"] == "live"
    assert (res.completed_at - res.requested_at) < timedelta(hours=24)


def test_takedown_by_domain_hides_all_and_stops_the_job(store, tmp_path, capsys):
    path = str(tmp_path / "discovery.sqlite")
    store.close()
    optout = str(tmp_path / "optout.json")
    assert discovery_main(["takedown", "--domain", "allevents.in", "--reason", "site asked", "--requested-by", "legal",
                           "--db", path, "--optout", optout, "--now", NOW.isoformat()]) == 0
    assert "Taken down domain allevents.in: 3 items" in capsys.readouterr().out
    s = Store(path)
    try:
        assert {s.get(i)["visibility"] for i in ("ev-a", "ev-b", "ev-c")} == {"taken_down"}
        assert DOMAIN_DOWN in run(CONFIG, store=s).reasons
    finally:
        s.close()


@pytest.mark.parametrize("pattern, stopped", [
    ("https://www.allevents.in/", True), ("http://AllEvents.in", True), ("m.allevents.in", True), ("notallevents.in", False),
])
def test_a_domain_optout_typed_as_a_link_stops_the_job(store, pattern, stopped):
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', ?, 'test', ?)",
                     (pattern, NOW.isoformat()))
    assert (DOMAIN_DOWN in run(CONFIG, store=store).reasons) is stopped


def test_paused_source_stops_the_job():
    report = run(CONFIG, stopped={SOURCE_ID})
    assert PAUSED in report.reasons and report.requests == 0


def test_purged_source_stops_even_if_terms_said_allowed(store, write_config):
    path = write_config(('verdict = "forbidden"', 'verdict = "allowed"'), ("enabled = false", "enabled = true"))
    store.purge_source(SOURCE_ID, NOW, "test")
    assert run(path, store=store).reasons == [PURGED]


def test_purge_before_any_record_still_stops_the_job(tmp_path):
    """No source row exists yet: the purge is still recorded in discovery_takedowns, and that stops the job."""
    s = Store(tmp_path / "empty.sqlite")
    try:
        s.purge_source(SOURCE_ID, NOW, "switched off before first run")
        assert PURGED in run(CONFIG, store=s).reasons
    finally:
        s.close()


def test_unreadable_store_stops_the_job():
    class Broken:
        @property
        def db(self):
            raise RuntimeError("database down")

        def purged_sources(self):
            raise RuntimeError("database down")

    report = run(CONFIG, store=Broken())
    assert any(r.startswith("kill-switch state could not be read") for r in report.reasons)
