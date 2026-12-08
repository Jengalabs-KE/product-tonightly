"""What is stored: facts only, with provenance; one item per event across sites; purge and takedown work."""

from __future__ import annotations

import json

from discovery import pii
from discovery.optout import OptOutList

from conftest import NOW, Web, run, site_result

# Everything personal in the made-up fixture pages and feed.
PERSONAL = [
    "Amani", "Testperson", "Zawadi", "Madeup", "Baraka", "Fakename", "0712", "712000111", "000 111",
    "example.com", "amani_testperson", "amani-face", "fixture-crowd", "instagram", "wa.me", "QUOKKAMARKER",
    "made-up jazz evening", "made-up round-up",
]
SOURCES = {"scrape:kenyabuzz", "scrape:nairobinow", "scrape:myjiji"}


def _dump(store) -> str:
    out = []
    tables = [r[0] for r in store.db.execute("select name from sqlite_master where type='table'").fetchall()]
    for t in tables:
        for row in store.db.execute(f"select * from {t}").fetchall():  # noqa: S608 (test, own tables)
            out.append(json.dumps([str(v) for v in tuple(row)]))
    return "\n".join(out)


def _items(store) -> dict[str, dict]:
    rows = store.db.execute("select id, title, visibility from discovery_items").fetchall()
    return {r["title"]: {"id": r["id"], "visibility": r["visibility"]} for r in rows}


def test_no_personal_data_is_stored(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    text = _dump(store)
    assert "Sunday Food Market" in text  # the facts are there
    for word in PERSONAL:
        assert word.lower() not in text.lower(), word
    assert pii.scan(store.db).clean


def test_every_record_has_provenance(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    rows = store.db.execute("select source_id, url, licence, fetched_at from discovery_item_sources").fetchall()
    assert rows
    for r in rows:
        assert r["source_id"] in SOURCES
        assert r["url"].startswith("https://")
        assert r["licence"] in ("public-listing-facts", "public-feed-facts")
        assert r["fetched_at"].startswith(NOW.date().isoformat())
    for iid, member in store.stored_members():
        for link in member.sources:
            assert link.source in SOURCES and link.url and link.licence and link.fetched_at


def test_same_event_from_two_sites_is_one_item_with_two_links(fixture_sites, web, store):
    report = run(fixture_sites, web, store, dry_run=False)
    jazz = [r for r in report.pipeline.rows if r.title == "Courtyard Jazz Night"]
    assert len(jazz) == 1 and jazz[0].sources == ["scrape:kenyabuzz", "scrape:myjiji"]
    item = store.item(jazz[0].id)
    assert {s.source for s in item.sources} == {"scrape:kenyabuzz", "scrape:myjiji"}
    assert {s.url for s in item.sources} == {"https://www.kenyabuzz.com/events",
                                             "https://myjijievents.com/events/courtyard-jazz-night"}
    assert item.price_min == 1500 and item.lat is not None and item.venue_name == "Kilimani Courtyard"


def test_kept_facts_and_links(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    items = _items(store)
    market = store.item(items["Sunday Food Market"]["id"])
    assert market.organiser is None and market.performers == []
    assert market.ticket_url is None or "wa.me" not in market.ticket_url
    assert market.start is not None and market.venue_name == "Westlands Green Yard"
    assert market.area == "Westlands"


def test_undated_feed_post_goes_to_a_person(fixture_sites, web, store):
    report = run(fixture_sites, web, store, dry_run=False)
    lead = next(r for r in report.pipeline.rows if r.title == "Our favourite rooftop spots this month")
    assert lead.decision == "queue"
    assert _items(store)["Our favourite rooftop spots this month"]["visibility"] != "live"


def test_nothing_is_auto_published_from_a_new_site(fixture_sites, web, store):
    report = run(fixture_sites, web, store, dry_run=False)
    assert report.pipeline.counts()["publish"] == 0


def test_purging_one_site_leaves_the_others(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    store.purge_source("scrape:kenyabuzz", NOW, "test kill switch")
    items = _items(store)
    assert items["Sunday Food Market"]["visibility"] == "taken_down"  # only from KenyaBuzz
    jazz = store.item(items["Courtyard Jazz Night"]["id"])
    assert items["Courtyard Jazz Night"]["visibility"] != "taken_down"
    assert {s.source for s in store.member_records(items["Courtyard Jazz Night"]["id"])[0].sources} == {"scrape:myjiji"}
    assert jazz is not None
    for title in ("Open Mic Poetry Evening", "Our favourite rooftop spots this month"):
        assert items[title]["visibility"] != "taken_down"
    # The next run does not read the purged site; the others still run.
    again = Web()
    report = run(fixture_sites, again, store, dry_run=False)
    assert site_result(report, "kenyabuzz").status == "stopped"
    assert again.on_host("kenyabuzz.com") == []
    assert site_result(report, "myjiji").status == "ran" and site_result(report, "nairobinow").status == "ran"


def test_takedown_hides_an_item_and_it_stays_down(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    iid = _items(store)["Open Mic Poetry Evening"]["id"]
    optout = OptOutList()
    store.takedown(optout, NOW, reason="organiser asked", requested_by="organiser", item_id=iid)
    assert _items(store)["Open Mic Poetry Evening"]["visibility"] == "taken_down"
    report = run(fixture_sites, Web(), store, dry_run=False, optout=OptOutList())
    assert _items(store)["Open Mic Poetry Evening"]["visibility"] == "taken_down"
    assert not any(r.title == "Open Mic Poetry Evening" and r.id != iid for r in report.pipeline.rows)
    assert sum(1 for r in store.db.execute("select title from discovery_items").fetchall()
               if r["title"] == "Open Mic Poetry Evening") == 1


def test_takedown_by_domain_drops_a_whole_site_next_run(fixture_sites, web, store):
    run(fixture_sites, web, store, dry_run=False)
    store.takedown(OptOutList(), NOW, reason="site asked", requested_by="legal", domain="myjijievents.com")
    again = Web()
    report = run(fixture_sites, again, store, dry_run=False, optout=OptOutList())
    assert site_result(report, "myjiji").status == "stopped"
    assert again.on_host("myjijievents.com") == []
