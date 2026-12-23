"""pwfix-pause: while staff have paused extraction (the console's Agents page) the reader sends nothing and uses no
reading, and the waiting pages stay as they are. Made-up pages; the model address is a fake POST transport."""

from __future__ import annotations

from datetime import timedelta

import pytest

from discovery.extract import Extractor
from discovery.store import Store
from discovery.writer import LiveWriter

from conftest import NAIROBI, PG_URL
from test_extract_local import NOW, FakeEndpoint, allowance, city, count, reader, saved_pages, src  # noqa: F401
from test_night_batch import EVENING, Clock, FakeModel, queue, worker

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


def test_a_pause_in_the_middle_of_a_run_stops_the_next_page(src, monkeypatch):  # noqa: F811
    pages = saved_pages()[:4]
    endpoint = FakeEndpoint.for_pages(pages)
    store = Store()
    ex = Extractor(store, reader(endpoint), local_budget=allowance(), city="nairobi")
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, NOW)
    monkeypatch.setattr(Extractor, "paused", lambda self: len(endpoint.calls) >= 2)
    out = ex.flush(NOW, NAIROBI)
    assert len(endpoint.calls) == 2 and out["paused"] == 1
    assert count(store, "pending") == 2


def test_the_night_worker_says_it_is_paused_and_goes_on_after(tmp_path, monkeypatch):
    store = Store()
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)
    monkeypatch.setattr(Extractor, "paused", lambda self: True)
    r = w.step()
    assert r.kind == "paused" and "paused" in r.why
    assert model.calls == [] and count(store, "pending") == 2
    monkeypatch.setattr(Extractor, "paused", lambda self: False)
    assert w.step().kind == "sent"


@pg
@pytest.mark.parametrize("scope,target", [("all", None), ("agent", "extraction"), ("city", "nairobi")])
def test_the_real_switch_holds_the_reader_until_it_is_lifted(city, src, scope, target):  # noqa: F811
    """As the writer's narrow role, which may ask only yes or no: the switch itself is set by the test's own login."""
    from discovery.db import connect_postgres

    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    try:
        store = Store(conn=conn)
        LiveWriter(store, city).ensure_sources(NOW)

        def as_owner(sql: str, args: tuple = ()) -> None:
            conn.raw.execute("reset role")
            conn.raw.execute(sql, args)
            conn.raw.execute("set local role tonightly_discovery")

        as_owner("delete from public.agent_pauses")
        pages = saved_pages()[:2]
        endpoint = FakeEndpoint.for_pages(pages)
        ex = Extractor(store, reader(endpoint), local_budget=allowance(), city="nairobi")
        ex.read_text(src, pages[0][1], pages[0][2], NOW)
        assert ex.flush(NOW, NAIROBI)["done"] == 1
        ex.read_text(src, pages[1][1], pages[1][2], NOW)

        as_owner("insert into public.agent_pauses (scope, target, set_by, reason) values (%s, %s, gen_random_uuid(), 'made up')", (scope, target))
        later = NOW + timedelta(minutes=5)
        out = ex.flush(later, NAIROBI)
        assert out["paused"] == 1 and out["paused_waiting"] >= 1 and len(endpoint.calls) == 1
        assert ex.read_text(src, pages[0][1], pages[0][2], later) == []  # a finished reading is not used either

        as_owner("update public.agent_pauses set until = now() - interval '1 second'")
        assert len(ex.read_text(src, pages[0][1], pages[0][2], later)) >= 1
        ex.flush(later, NAIROBI)
        assert len(endpoint.calls) == 2
    finally:
        conn.raw.rollback()
        conn.close()
