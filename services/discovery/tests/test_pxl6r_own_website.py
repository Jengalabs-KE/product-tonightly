"""pxl6r: a place's own page is read again only when its address was opened and found to be the place's own. Made-up places."""
from __future__ import annotations

from datetime import timedelta

import pytest

from discovery.fetch import PoliteFetcher
from discovery.freshness import recheck_url, run_rechecks
from discovery.optout import OptOutList
from discovery.pages import PageStates
from discovery.toprecheck import run_top_recheck, select_top

from conftest import NOW, _pg_store
from test_b26lite import Recording, _many_places, pg

OWN, OTHER = "https://p0.example/", "https://p1.example/"


@pytest.fixture
def pg_store():
    store = _pg_store()
    yield store
    store.db.raw.rollback()
    store.db.close()


def _listed(store, item_id: str, url: str, checked: bool) -> None:
    """A listing for this find with that address, as its source gave it; `checked`: staff opened it."""
    store.db.execute("reset role")
    pid = store.db.execute("""insert into places (name, category, location, status, listing_status, website)
                              values ('Made-up Terrace', 'food', 'SRID=4326;POINT(36.8 -1.29)', 'open', 'live', ?) returning id""", (url,)).fetchone()[0]
    if checked:
        store.db.execute("insert into place_website_checks (place_id, url, checked_by_kind, how) values (?, ?, 'person', 'a test opened it')", (pid, url))
    store.db.execute("update discovery_items set listing_id = ?, listing_table = 'places' where id = ?", (pid, item_id))
    store.db.execute("set role tonightly_discovery")


@pg
def test_only_the_checked_address_is_read_by_the_top_job(pg_store):
    store = pg_store
    places = select_top(store, _many_places(store, 2))
    _listed(store, places[0].id, OWN, checked=True)
    _listed(store, places[1].id, OTHER, checked=False)
    rec = Recording()
    run_top_recheck(store, PoliteFetcher(transport=rec, min_interval=0, sleep=lambda s: None), PageStates(store), OptOutList(), NOW, places)
    assert any(u.startswith(OWN) for u in rec.urls)
    assert not any(u.startswith(OTHER) for u in rec.urls)


@pg
def test_the_everyday_recheck_leaves_an_unchecked_address_and_a_new_one(pg_store):
    store = pg_store
    place = select_top(store, _many_places(store, 1))[0]
    assert recheck_url(place, store) is None  # not listed: nobody vouches for its address
    _listed(store, place.id, OWN, checked=False)
    assert recheck_url(place, store) is None
    store.db.execute("update discovery_items set next_check_at = ? where id = ?", ((NOW - timedelta(days=1)).isoformat(), place.id))
    rec = Recording()
    done = {r.item_id: r for r in run_rechecks(store, PoliteFetcher(transport=rec, min_interval=0, sleep=lambda s: None), OptOutList(), NOW)}
    assert done[place.id].action == "skipped" and not any(u.startswith(OWN) for u in rec.urls)
    _listed(store, place.id, OWN, checked=True)
    assert recheck_url(place, store) == OWN
    place.website = OTHER  # a source says another address now
    assert recheck_url(place, store) is None
