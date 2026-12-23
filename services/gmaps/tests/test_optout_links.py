"""An opt-out given as a link, written a little differently from the link we hold. Made-up names only."""

from __future__ import annotations

import pytest
from conftest import ROOFTOP, FakeStore, target

HELD = "https://www.instagram.com/testrooftop"
SAME = ["https://www.instagram.com/testrooftop/", "https://instagram.com/testrooftop", "http://www.instagram.com/testrooftop",
        "https://WWW.Instagram.COM/testrooftop", "https://www.instagram.com/testrooftop?igsh=abc"]
OTHER = ["https://www.instagram.com/testroof", "https://www.instagram.com/testrooftopbar",
         "https://www.instagram.com/othervenue"]


@pytest.mark.parametrize("pattern", SAME)
@pytest.mark.parametrize("held", [HELD, "@testrooftop"])
def test_every_form_of_the_link_asks_and_writes_nothing(run_job, web, pattern, held):
    store = FakeStore(optouts=[(pattern, "url")], handles={ROOFTOP.place_id: {"instagram": held}})
    res = run_job([ROOFTOP], reader=web, store=store)
    assert web.calls == [] and store.written == [] and res.counts["taken_down"] == 1


@pytest.mark.parametrize("pattern", OTHER)
def test_another_account_is_left_alone(run_job, pattern):
    store = FakeStore(optouts=[(pattern, "url")], handles={ROOFTOP.place_id: {"instagram": HELD}})
    run_job([ROOFTOP], store=store)
    assert [pid for pid, _ in store.written] == [ROOFTOP.place_id]


@pytest.mark.parametrize("pattern, scope, stopped", [
    ("http://www.test-rooftop.example/", "domain", True),
    ("https://test-rooftop.example/nairobi/", "url", True),
    ("https://test-rooftop.example/mombasa", "url", False),
])
def test_the_website(run_job, web, pattern, scope, stopped):
    ours = target(1, ROOFTOP.name, lat=ROOFTOP.lat, lng=ROOFTOP.lng, website="https://test-rooftop.example/nairobi")
    res = run_job([ours], reader=web, store=FakeStore(optouts=[(pattern, scope)]))
    assert res.counts["taken_down"] == int(stopped)
