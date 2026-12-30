"""The hourly limit, the resting hosts and the opt-outs are those of every other reader of outside pages."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from conftest import FakeWeb
from discovery.fetch import Response
from discovery.page_reads import page_key
from discovery.store import Store
from test_cli import Conn, _live_run

PAGE = "https://rooftop.example/drinks"


@pytest.fixture(params=["sqlite", "postgres"])
def shared(request, tmp_path):
    if request.param == "sqlite":
        store = Store(tmp_path / "shared.db")
    else:
        url = os.environ.get("VENUE_CRAWL_TEST_DATABASE_URL")
        if not url:
            pytest.skip("VENUE_CRAWL_TEST_DATABASE_URL not set")
        from discovery.db import connect_postgres

        store = Store(conn=connect_postgres(url))  # as the job opens it: in the collector's own narrow role
        store.db.execute("delete from discovery_host_blocks where host like 'page:%' or host like '%.example'")
        store.db.commit()
    yield store
    store.db.execute("delete from discovery_host_blocks where host like 'page:%' or host like '%.example'")
    store.db.commit()
    store.close()


def pages(web):
    return [u for u in web.asked if not u.endswith("/robots.txt")]


def test_a_second_run_within_the_hour_asks_no_page_again(tmp_path, monkeypatch, shared, capsys):
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    assert _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared) == 0
    first = pages(web)
    assert PAGE in first and len(first) == len(set(first))
    capsys.readouterr()
    assert _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared) == 0
    assert pages(web) == first
    assert f"{PAGE}: read_recently" in capsys.readouterr().out


def test_a_page_another_job_read_is_left_alone(tmp_path, monkeypatch, shared):
    now = datetime.now(timezone.utc)
    shared.claim_page(page_key(PAGE), now, now + timedelta(hours=1), "page read")
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared)
    assert PAGE not in web.asked


def test_a_host_that_refused_another_job_is_not_asked(tmp_path, monkeypatch, shared):
    shared.block_host("rooftop.example", "HTTP 429", datetime.now(timezone.utc) + timedelta(hours=5))
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared)
    assert not [u for u in web.asked if "rooftop.example" in u]


def test_a_refusal_here_rests_the_host_for_everyone(tmp_path, monkeypatch, shared):
    web = FakeWeb({PAGE: Response(url=PAGE, status=403, text="", final_url=PAGE)}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared)
    assert shared.host_rest("rooftop.example") > datetime.now(timezone.utc) + timedelta(hours=20)


def test_a_no_given_while_it_runs_counts_at_the_next_page(tmp_path, monkeypatch, shared):
    asked = []

    class Web(FakeWeb):
        def __call__(self, url, headers, timeout):
            asked.append(url)
            return super().__call__(url, headers, timeout)

    # Once the first answer is in, the owner of the later site says no.
    real = shared.load_optouts_into
    monkeypatch.setattr(shared, "load_optouts_into", lambda o: (real(o), asked and o.add("domains", "rooftop.example")))
    web = Web({PAGE: "<p>x</p>"}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(), web, shared=shared)
    assert asked and PAGE not in asked
