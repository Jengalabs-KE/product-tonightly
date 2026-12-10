"""pbp31: the night batch runner, tested with made-up page texts and a fake model address.

Nothing here installs or calls a model, and nothing waits: the clock is a counter, `sleep` moves it forward,
the load is a function, and the "model address" is a fake POST transport handed to the reader. The network
guard in conftest.py is on for every test. The page texts are invented: made-up nights, no real person.
"""

from __future__ import annotations

import fcntl
import json
import math
import os
import re
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

import discovery.night_batch as nb
from discovery.budget import LOCAL_BATCH_PREFIX, local_pages_sent, local_reader_budget
from discovery.config import LocalReaderConfig, load_city
from discovery.extract import Extractor, LocalModelProvider, StubProvider, text_key
from discovery.fetch import Response
from discovery.night_batch import NightBatch, NightBatchBudget, load_check, night_schedule, this_machine_only
from discovery.schedule import tick_lock
from discovery.store import Store

from conftest import FIXTURES, NAIROBI

LOCAL = FIXTURES / "local_reader"
ENDPOINT = "http://127.0.0.1:8089/v1/chat/completions"
EVENING = datetime(2026, 12, 3, 22, 32, tzinfo=NAIROBI)   # inside the window, and not on a tick slot (:00 :15 :30 :45)
BIG_USAGE = {"prompt_tokens": 9_000_000, "completion_tokens": 4_000_000, "total_tokens": 13_000_000}
PAGE_SECONDS = 30.0


# ------------------------------------------------------------------ helpers


class Crash(BaseException):
    """Stands for a power cut or a kill in the middle of a page: nothing catches it."""


class Clock:
    def __init__(self, t: datetime):
        self.t = t
        self.slept: list[float] = []

    def __call__(self) -> datetime:
        return self.t

    def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.t += timedelta(seconds=seconds)


class FakeModel:
    """Stands in for the model server. Records every call, how many were in flight at once, and what it was sent."""

    def __init__(self, clock: Clock | None = None, page_takes: float = 0.0, fail=None, crash_at: int | None = None,
                 on_call=None):
        self.clock = clock
        self.page_takes = page_takes
        self.fail = fail
        self.crash_at = crash_at
        self.on_call = on_call
        self.calls: list[str] = []      # the page text of each call, in order
        self.urls: list[str] = []
        self.in_flight = 0
        self.max_in_flight = 0

    def __call__(self, url, headers, body, timeout) -> Response:
        self.in_flight += 1
        self.max_in_flight = max(self.max_in_flight, self.in_flight)
        try:
            text = json.loads(body)["messages"][1]["content"]
            self.calls.append(text)
            self.urls.append(url)
            n = len(self.calls)
            if self.on_call:
                self.on_call(n)
            if self.crash_at == n:
                raise Crash("the machine stopped in the middle of a page")
            if self.fail and self.fail(n):
                raise ConnectionError("made-up: nothing answered")
            if self.clock and self.page_takes:
                self.clock.t += timedelta(seconds=self.page_takes)
            i = int(re.search(r"Made-up night (\d+)", text).group(1))
            answer = {"events": [{"title": f"Made-up night {i}", "start": "2026-12-11T19:00:00+03:00",
                                  "venue_name": "Made-up Venue", "confidence": 0.9}]}
            reply = {"choices": [{"index": 0, "message": {"role": "assistant", "content": json.dumps(answer)},
                                  "finish_reason": "stop"}], "usage": BIG_USAGE}
            return Response(url=url, status=200, text=json.dumps(reply))
        finally:
            self.in_flight -= 1

    @property
    def numbers(self) -> list[int]:
        return [int(re.search(r"Made-up night (\d+)", t).group(1)) for t in self.calls]


def page_text(i: int) -> str:
    return f"Made-up night {i}: Friday 11 December 2026, doors 7pm, entry KES {1000 + i}."


def queue(store: Store, n: int, start: int = 0, now: datetime = EVENING) -> None:
    """n waiting texts, as the queue keeps them (pending), oldest first."""
    for i in range(start, start + n):
        text = page_text(i)
        store.db.execute(
            """insert into discovery_extractions (key, source_id, url, tier, status, input, created_at, updated_at)
               values (?, 'web:venues', ?, 'S', 'pending', ?, ?, ?)""",
            (text_key(text), f"https://made-up.example/night-{i}", text, (now + timedelta(seconds=i)).isoformat(),
             now.isoformat()))
    store.db.commit()


def count(store: Store, status: str) -> int:
    return store.db.execute("select count(*) from discovery_extractions where status = ?", (status,)).fetchone()[0]


def status_of(store: Store, i: int) -> dict:
    r = store.db.execute("select status, batch_id, error, cost_micro_usd, input from discovery_extractions where url = ?",
                         (f"https://made-up.example/night-{i}",)).fetchone()
    return dict(zip(r.keys(), list(r)))


def worker(store, model, clock, tmp_path: Path, *, cap: int = 25, load=lambda: 0.1, endpoint: str = ENDPOINT,
           own_hosts=(), rest: float = 20.0, wait: float = 60.0, sleep=None, **kw) -> NightBatch:
    provider = LocalModelProvider(endpoint, "small-open-model", timeout=PAGE_SECONDS, page_cap=cap, own_hosts=own_hosts,
                                  post=model)
    return NightBatch(store, provider, tmp_path / "tick-nairobi.lock", tz=NAIROBI, city_tz=NAIROBI, clock=clock,
                      sleep=sleep or clock.sleep, read_load=load, rest_seconds=rest, wait_seconds=wait, **kw)


def window_start(clock: Clock) -> datetime:
    return night_schedule(NAIROBI).window_bounds(night_schedule(NAIROBI).night_of(clock()), clock())[0]


@pytest.fixture
def store():
    s = Store()
    yield s
    s.close()


# ------------------------------------------------------------------ window


@pytest.mark.parametrize("when,sends", [
    (datetime(2026, 12, 3, 21, 59, tzinfo=NAIROBI), False),
    (datetime(2026, 12, 3, 22, 1, tzinfo=NAIROBI), True),     # 22:00 itself is a tick slot: the worker lets it pass
    (datetime(2026, 12, 3, 23, 59, tzinfo=NAIROBI), True),
    (datetime(2026, 12, 4, 0, 1, tzinfo=NAIROBI), True),
    (datetime(2026, 12, 4, 5, 59, tzinfo=NAIROBI), True),    # 29 seconds before the page time limit runs out
    (datetime(2026, 12, 4, 6, 0, tzinfo=NAIROBI), False),
    (datetime(2026, 12, 4, 12, 0, tzinfo=NAIROBI), False),
])
def test_window_cases(store, tmp_path, when, sends):
    queue(store, 3)
    clock, model = Clock(when), None
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)
    r = w.step()
    if sends:
        assert r.kind == "sent" and len(model.calls) == 1
    else:
        assert r.kind == "outside" and model.calls == []
        assert count(store, "pending") == 3  # nothing was marked, nothing was sent


def test_window_follows_the_server_zone_not_the_clocks_zone(store, tmp_path):
    queue(store, 3)
    # 18:59 UTC is 21:59 in Nairobi; 19:00 UTC is 22:00 there.
    clock = Clock(datetime(2026, 12, 3, 18, 59, tzinfo=timezone.utc))
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)
    assert w.step().kind == "outside" and model.calls == []
    clock.t = datetime(2026, 12, 3, 19, 2, tzinfo=timezone.utc)   # 22:02 there: 22:00 is a tick slot, passed over
    assert w.step().kind == "sent" and len(model.calls) == 1


def test_a_run_started_outside_the_window_sends_nothing_and_sleeps_not_at_all(store, tmp_path):
    queue(store, 3)
    clock = Clock(datetime(2026, 12, 3, 21, 59, tzinfo=NAIROBI))
    model = FakeModel(clock)
    s = worker(store, model, clock, tmp_path).run()
    assert model.calls == [] and clock.slept == [] and s.sent == 0 and s.stopped.startswith("outside")


def test_a_run_stops_when_the_window_closes(store, tmp_path):
    queue(store, 300)
    clock = Clock(datetime(2026, 12, 3, 23, 0, tzinfo=NAIROBI))
    model = FakeModel(clock, page_takes=100.0)                      # 120 seconds a page with the rest
    s = worker(store, model, clock, tmp_path, cap=500).run()
    end = datetime(2026, 12, 4, 6, 0, tzinfo=NAIROBI)
    assert s.stopped.startswith("outside") and clock.t <= end        # it stopped by itself, not after 06:00
    assert clock.t + timedelta(seconds=PAGE_SECONDS) >= end          # no page of 30 seconds would have fitted
    # 7 hours of 120-second pages; 210 before the yield rule, 196 now (a page waits out each tick slot's minute)
    assert len(model.calls) == 196 and count(store, "pending") == 104


# ------------------------------------------------------------------ end of window


@pytest.mark.parametrize("when,sends", [
    (datetime(2026, 12, 4, 5, 59, 29, tzinfo=NAIROBI), True),    # done at 05:59:59
    (datetime(2026, 12, 4, 5, 59, 30, tzinfo=NAIROBI), False),   # would end at exactly 06:00: not before it
    (datetime(2026, 12, 4, 5, 59, 45, tzinfo=NAIROBI), False),
    (datetime(2026, 12, 4, 5, 59, 59, tzinfo=NAIROBI), False),
])
def test_a_page_that_could_not_finish_before_six_is_not_started(store, tmp_path, when, sends):
    queue(store, 2)
    clock = Clock(when)
    model = FakeModel(clock)
    r = worker(store, model, clock, tmp_path).step()
    assert (r.kind == "sent") is sends and len(model.calls) == (1 if sends else 0)
    if not sends:
        assert r.kind == "outside" and count(store, "pending") == 2 and status_of(store, 0)["batch_id"] is None


# ------------------------------------------------------------------ load


@pytest.mark.parametrize("reading", [None, float("nan"), float("inf"), -1.0, "0.1", True, 0.71, 1.5, 40.0])
def test_high_or_unreadable_load_sends_nothing(store, tmp_path, reading):
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    r = worker(store, model, clock, tmp_path, load=lambda: reading).step()
    assert r.kind == "load" and model.calls == [] and count(store, "pending") == 2
    assert r.why


def test_a_load_reader_that_raises_counts_as_high(store, tmp_path):
    queue(store, 1)
    clock = Clock(EVENING)
    model = FakeModel(clock)

    def broken():
        raise OSError("no /proc here")

    assert worker(store, model, clock, tmp_path, load=broken).step().kind == "load" and model.calls == []


def test_a_load_exactly_at_the_limit_is_quiet(store, tmp_path):
    queue(store, 1)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    assert worker(store, model, clock, tmp_path, load=lambda: 0.7, max_load=0.7).step().kind == "sent"


def test_the_load_limit_can_be_set_and_must_be_a_real_number(store, tmp_path):
    queue(store, 1)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    assert worker(store, model, clock, tmp_path, load=lambda: 1.5, max_load=2.0).step().kind == "sent"
    for bad in (0, -1, float("nan"), float("inf"), None, True):
        with pytest.raises(ValueError):
            worker(store, model, clock, tmp_path, max_load=bad)


def test_when_the_load_drops_the_worker_goes_on(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    readings = iter([None, 5.0, 0.1, 0.1, 0.1])
    seen: list = []

    def load():
        v = next(readings)
        seen.append(v)
        return v

    s = worker(store, model, clock, tmp_path, load=load).run()
    assert s.waits_for_load == 2 and s.sent == 3 and s.answered == 3
    assert model.numbers == [0, 1, 2] and len(seen) == 5  # the load was read before each page, and once per wait
    assert clock.slept == [60.0, 60.0, 20.0, 20.0, 20.0]  # two waits, then a rest after each page
    assert count(store, "done") == 3 and s.stopped.startswith("empty")


def test_a_load_that_stays_high_waits_inside_the_window_and_stops_with_it(store, tmp_path):
    queue(store, 2)
    clock = Clock(datetime(2026, 12, 4, 5, 0, tzinfo=NAIROBI))
    model = FakeModel(clock)
    s = worker(store, model, clock, tmp_path, load=lambda: 9.0).run()
    assert model.calls == [] and s.sent == 0 and s.waits_for_load >= 50
    assert clock.t >= datetime(2026, 12, 4, 5, 59, tzinfo=NAIROBI) and s.stopped.startswith("outside")
    assert count(store, "pending") == 2


def test_load_that_rises_between_two_pages_stops_the_second(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    state = {"load": 0.1}
    model = FakeModel(clock, on_call=lambda n: state.update(load=9.0) if n == 1 else None)
    w = worker(store, model, clock, tmp_path, load=lambda: state["load"])
    assert w.step().kind == "sent" and model.numbers == [0]       # the load rose during the first page
    r = w.step()
    assert r.kind == "load" and model.numbers == [0]               # so the second page was not sent
    assert count(store, "pending") == 2 and status_of(store, 1)["batch_id"] is None
    state["load"] = 0.2
    assert w.step().kind == "sent" and model.numbers == [0, 1]


def test_load_is_read_before_every_page_in_one_run(store, tmp_path):
    queue(store, 4)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    reads = []
    s = worker(store, model, clock, tmp_path, load=lambda: reads.append(1) or 0.1).run()
    assert s.sent == 4 and len(reads) == 4


def test_load_check_words():
    assert load_check(lambda: 0.2, 0.7)[0] is True
    quiet, value, why = load_check(lambda: None, 0.7)
    assert quiet is False and value is None and "cannot be read" in why
    assert "busy" in load_check(lambda: 3, 0.7)[2]


def test_system_load_per_cpu(monkeypatch):
    monkeypatch.setattr(os, "getloadavg", lambda: (3.0, 2.0, 1.0))
    monkeypatch.setattr(os, "cpu_count", lambda: 2)
    assert nb.system_load_per_cpu() == 1.5

    def nope():
        raise OSError("not on this machine")

    monkeypatch.setattr(os, "getloadavg", nope)
    assert nb.system_load_per_cpu() is None


# ------------------------------------------------------------------ one at a time


def test_never_more_than_one_request_in_flight(store, tmp_path):
    queue(store, 6)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    s = worker(store, model, clock, tmp_path).run()
    assert s.sent == 6 and model.max_in_flight == 1


def test_a_second_worker_cannot_send_while_a_page_is_in_flight(store, tmp_path):
    queue(store, 4)
    clock = Clock(EVENING)
    seen: list[str] = []
    model: FakeModel
    other: NightBatch

    def meanwhile(n: int) -> None:
        r = other.step()                 # a second worker looks while page n is out
        seen.append(r.kind)

    model = FakeModel(clock, on_call=meanwhile)
    first = worker(store, model, clock, tmp_path)
    other = worker(store, model, clock, tmp_path)   # the same model address, the same lock file
    s = first.run()
    # While each of the first three pages was out the lock was taken; during the last there was nothing left to send.
    assert s.sent == 4 and seen == ["lock", "lock", "lock", "empty"]
    assert model.max_in_flight == 1 and model.numbers == [0, 1, 2, 3]


def test_one_page_per_flush_even_with_many_waiting(store, tmp_path):
    queue(store, 5)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)
    assert w.step().kind == "sent" and len(model.calls) == 1 and count(store, "pending") == 4


# ------------------------------------------------------------------ lock


def test_a_held_tick_lock_means_nothing_is_sent_until_it_is_free(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    path = tmp_path / "tick-nairobi.lock"
    held = open(path, "w")
    fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
    w = worker(store, model, clock, tmp_path)
    r = w.step()
    assert r.kind == "lock" and model.calls == [] and count(store, "pending") == 3

    waits = []

    def sleeper(seconds):
        waits.append(seconds)
        clock.sleep(seconds)
        if len(waits) == 3:              # the tick ends
            fcntl.flock(held, fcntl.LOCK_UN)
            held.close()

    w2 = worker(store, model, clock, tmp_path, sleep=sleeper)
    s = w2.run()
    assert s.waits_for_lock == 3 and s.sent == 3 and model.numbers == [0, 1, 2]
    assert waits[:3] == [60.0, 60.0, 60.0]


def test_a_worker_gives_the_lock_back_between_pages(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    path = tmp_path / "tick-nairobi.lock"
    held_in_page, free_in_rest = [], []

    def during(n):
        with tick_lock(path) as got:
            held_in_page.append(not got)    # a tick that comes during a page finds the lock taken

    model = FakeModel(clock, on_call=during)

    def sleeper(seconds):
        with tick_lock(path) as got:
            free_in_rest.append(got)        # a tick that comes during the rest gets it
        clock.sleep(seconds)

    s = worker(store, model, clock, tmp_path, sleep=sleeper).run()
    assert s.sent == 3 and held_in_page == [True] * 3 and free_in_rest == [True] * 3
    with tick_lock(path) as got:            # and when the run is over it is free
        assert got is True


def test_the_lock_is_free_again_after_a_crash(store, tmp_path):
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock, crash_at=1)
    with pytest.raises(Crash):
        worker(store, model, clock, tmp_path).run()
    with tick_lock(tmp_path / "tick-nairobi.lock") as got:
        assert got is True


# ------------------------------------------------------------------ address


def city_with(endpoint: str, own_hosts=(), zero_spend: bool = True):
    city = load_city("nairobi", LOCAL / "config")
    return replace(city, zero_spend=zero_spend,
                   local_reader=LocalReaderConfig(endpoint=endpoint, model="small-open-model", nightly_page_cap=25,
                                                  page_timeout_seconds=30, own_hosts=list(own_hosts)))


@pytest.mark.parametrize("zero_spend", [True, False])
def test_a_host_listed_in_own_hosts_gets_nothing(store, tmp_path, zero_spend):
    queue(store, 3)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    city = city_with("http://models.internal:8080/v1/chat/completions", ["models.internal"], zero_spend)
    w = NightBatch.from_city(city, store, tmp_path, post=model, clock=clock, sleep=clock.sleep, read_load=lambda: 0.1)
    assert w.provider is not None                # pex16 would use it ...
    r = w.step()
    assert r.kind == "address" and "this machine" in r.why and "own_hosts" in r.why
    assert model.calls == [] and count(store, "pending") == 3
    s = w.run()
    assert s.sent == 0 and model.calls == [] and clock.slept == []


@pytest.mark.parametrize("zero_spend", [True, False])
@pytest.mark.parametrize("endpoint", [
    "https://api.openai.com/v1/chat/completions",        # a paid host
    "http://192.168.1.20:8080/v1/chat/completions",      # another machine on the network
    "http://models.example.org/v1/chat/completions",
    "http://user:pw@127.0.0.1:8080/v1/chat/completions",
    "ftp://127.0.0.1/",
    "not a web address",
])
def test_any_other_address_sends_nothing(store, tmp_path, endpoint, zero_spend):
    queue(store, 3)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    city = city_with(endpoint, own_hosts=["192.168.1.20", "models.example.org"], zero_spend=zero_spend)
    w = NightBatch.from_city(city, store, tmp_path, post=model, clock=clock, sleep=clock.sleep, read_load=lambda: 0.1)
    r = w.step()
    assert r.kind in ("off", "address") and r.why
    assert model.calls == [] and count(store, "pending") == 3
    assert w.run().sent == 0 and model.calls == []


@pytest.mark.parametrize("endpoint", [
    "http://127.0.0.1:8089/v1/chat/completions",
    "http://localhost:8089/v1/chat/completions",
    "http://[::1]:8089/v1/chat/completions",
    "https://127.0.0.1/v1/chat/completions",
])
@pytest.mark.parametrize("zero_spend", [True, False])
def test_this_machine_is_sent_to(store, tmp_path, endpoint, zero_spend):
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    city = city_with(endpoint, zero_spend=zero_spend)
    w = NightBatch.from_city(city, store, tmp_path, post=model, clock=clock, sleep=clock.sleep, read_load=lambda: 0.1)
    assert w.run().sent == 2 and model.urls == [endpoint, endpoint]


def test_the_address_is_checked_again_before_every_page(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    holder: dict = {}
    model = FakeModel(clock, on_call=lambda n: holder["w"].provider.__setattr__(
        "endpoint", "http://models.internal:8080/v1/chat/completions"))
    w = holder["w"] = worker(store, model, clock, tmp_path)
    assert w.step().kind == "sent"
    r = w.step()                                   # the address was changed during the first page
    assert r.kind == "address" and len(model.calls) == 1


def test_the_budget_refuses_on_its_own_when_the_address_is_not_this_machine(store, tmp_path):
    clock = Clock(EVENING)
    provider = LocalModelProvider("http://models.internal/v1/chat/completions", "m", timeout=30, page_cap=5,
                                  own_hosts=["models.internal"], post=FakeModel(clock))
    plain = local_reader_budget(store.db, provider, night_schedule(NAIROBI).window_bounds(EVENING.date(), EVENING), clock)
    b = NightBatchBudget(max_pages=5, page_seconds=30, window=plain.window, clock=clock, provider=provider,
                         read_load=lambda: 0.1, tick_seconds=math.inf)
    assert b.refusal() and b.refused_kind == "address" and b.allowed == 0


def test_a_reader_that_is_not_a_free_reader_on_our_own_server_sends_nothing(store, tmp_path):
    queue(store, 2)
    clock = Clock(EVENING)
    stub = StubProvider()
    w = NightBatch(store, stub, tmp_path / "tick-nairobi.lock", tz=NAIROBI, city_tz=NAIROBI, clock=clock,
                   sleep=clock.sleep, read_load=lambda: 0.1)
    assert w.step().kind == "address" and stub.seen == [] and count(store, "pending") == 2


def test_this_machine_only_words():
    assert this_machine_only("http://localhost:1/x")[0] and this_machine_only("http://[::1]:1/")[0]
    ok, why = this_machine_only("http://models.internal/x")
    assert not ok and "only to this machine" in why
    assert not this_machine_only("http://localhost.evil.example/x")[0]
    assert not this_machine_only("http://127.0.0.1.nip.example/x")[0]


# ------------------------------------------------------------------ off by default


def test_no_endpoint_means_nothing_is_sent_and_rows_stay_pending(store, tmp_path):
    queue(store, 3)
    before = store.db.execute("select key, status, batch_id, updated_at from discovery_extractions order by key").fetchall()
    clock = Clock(EVENING)
    city = replace(load_city("nairobi", LOCAL / "config"), local_reader=LocalReaderConfig())
    w = NightBatch.from_city(city, store, tmp_path, clock=clock, sleep=clock.sleep, read_load=lambda: 0.1)
    assert w.provider is None
    r = w.step()
    assert r.kind == "off" and "no [reader.local] endpoint" in r.why
    s = w.run()
    assert s.sent == 0 and s.stopped.startswith("off") and clock.slept == []
    after = store.db.execute("select key, status, batch_id, updated_at from discovery_extractions order by key").fetchall()
    assert [tuple(r) for r in before] == [tuple(r) for r in after]
    assert not (tmp_path / "tick-nairobi.lock").exists()   # not even the lock was touched


def test_main_with_no_endpoint_does_nothing_and_does_not_open_the_store(tmp_path, capsys):
    cfg = tmp_path / "config" / "cities"
    cfg.mkdir(parents=True)
    text = (LOCAL / "config" / "cities" / "nairobi.toml").read_text()
    assert 'endpoint = "http://127.0.0.1:8089/v1/chat/completions"' in text
    (cfg / "nairobi.toml").write_text(text.replace('endpoint = "http://127.0.0.1:8089/v1/chat/completions"', 'endpoint = ""'))
    db = tmp_path / "x.db"
    assert nb.main(["--config-dir", str(tmp_path / "config"), "--db", str(db), "--var-dir", str(tmp_path)]) == 0
    assert "off" in capsys.readouterr().out and not db.exists()


def test_main_runs_one_night_from_the_city_file_and_the_store(tmp_path, capsys):
    db = tmp_path / "night.db"
    s = Store(db)
    queue(s, 3)
    s.close()
    clock = Clock(EVENING)
    model = FakeModel(clock)
    code = nb.main(["--config-dir", str(LOCAL / "config"), "--db", str(db), "--var-dir", str(tmp_path),
                    "--rest-seconds", "5"], clock=clock, sleep=clock.sleep, read_load=lambda: 0.1, post=model)
    assert code == 0 and model.numbers == [0, 1, 2] and model.urls == [ENDPOINT] * 3
    assert "3 pages sent" in capsys.readouterr().out
    again = Store(db)
    assert count(again, "done") == 3
    again.close()


# ------------------------------------------------------------------ resume: nothing is read twice


def test_a_restart_after_a_full_night_sends_nothing_again(store, tmp_path):
    queue(store, 4)
    clock = Clock(EVENING)
    first = FakeModel(clock)
    assert worker(store, first, clock, tmp_path).run().sent == 4
    second = FakeModel(clock)
    s = worker(store, second, clock, tmp_path).run()          # a new worker, the same rows
    assert second.calls == [] and s.sent == 0 and s.stopped.startswith("empty")
    assert count(store, "done") == 4


def test_a_stop_and_a_restart_read_every_page_exactly_once(store, tmp_path):
    queue(store, 3)
    clock = Clock(datetime(2026, 12, 4, 5, 58, 50, tzinfo=NAIROBI))
    first = FakeModel(clock, page_takes=20.0)
    s1 = worker(store, first, clock, tmp_path).run()
    assert s1.sent == 1 and first.numbers == [0] and s1.stopped.startswith("outside")  # the window left no room for more
    assert count(store, "pending") == 2 and count(store, "done") == 1
    clock.t = datetime(2026, 12, 4, 22, 0, tzinfo=NAIROBI)     # tomorrow night, a new process
    second = FakeModel(clock)
    s2 = worker(store, second, clock, tmp_path).run()
    assert second.numbers == [1, 2] and s2.sent == 2
    assert sorted(first.numbers + second.numbers) == [0, 1, 2]
    assert count(store, "done") == 3


def test_a_stop_for_load_and_a_restart_read_every_page_exactly_once(store, tmp_path):
    queue(store, 4)
    clock = Clock(EVENING)
    first = FakeModel(clock)
    state = {"load": 0.1}
    first.on_call = lambda n: state.update(load=9.0) if n == 2 else None
    w = worker(store, first, clock, tmp_path, load=lambda: state["load"])
    assert w.step().kind == "sent" and w.step().kind == "sent" and w.step().kind == "load"
    second = FakeModel(clock)
    s = worker(store, second, clock, tmp_path).run()           # a restart, the load is fine now
    assert first.numbers == [0, 1] and second.numbers == [2, 3] and s.sent == 2


def test_a_page_a_crash_cut_off_is_put_back_and_read_after_the_others(store, tmp_path):
    queue(store, 5)
    clock = Clock(EVENING)
    first = FakeModel(clock, crash_at=2)
    with pytest.raises(Crash):
        worker(store, first, clock, tmp_path).run()
    assert first.numbers == [0, 1]                              # page 1 was out when the machine stopped
    assert status_of(store, 0)["status"] == "done"
    assert status_of(store, 1)["status"] == "submitted" and status_of(store, 1)["batch_id"].startswith(LOCAL_BATCH_PREFIX)
    clock.t += timedelta(minutes=5)
    second = FakeModel(clock)
    s = worker(store, second, clock, tmp_path).run()
    assert second.numbers == [2, 3, 4, 1] and s.sent == 4        # kept, not lost: it goes last, once
    assert status_of(store, 1)["status"] == "done" and count(store, "done") == 5
    third = FakeModel(clock)
    assert worker(store, third, clock, tmp_path).run().sent == 0 and third.calls == []


def test_a_crash_before_the_mark_is_saved_leaves_the_page_waiting_and_unsent(store, tmp_path):
    """The mark is saved before the send, so a stop in the load check or the lock leaves a plain pending page."""
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock)

    def boom():
        raise Crash("stopped while reading the load")

    w = worker(store, model, clock, tmp_path, load=boom)
    with pytest.raises(Crash):
        w.step()
    assert model.calls == [] and count(store, "pending") == 2 and status_of(store, 0)["batch_id"] is None


def test_a_page_the_server_did_not_answer_is_asked_again_and_counts_once(store, tmp_path):
    queue(store, 1)
    clock = Clock(EVENING)
    model = FakeModel(clock, fail=lambda n: True)
    s = worker(store, model, clock, tmp_path, cap=5).run()
    assert len(model.calls) == 3 and s.no_answer == 3 and "no answer 3 times" in s.stopped
    row = status_of(store, 0)
    assert row["status"] == "pending" and row["batch_id"].startswith(LOCAL_BATCH_PREFIX)  # kept, with its mark
    assert local_pages_sent(store.db, window_start(clock)) == 1                           # three tries, one place
    clock.t += timedelta(minutes=30)
    better = FakeModel(clock)
    assert worker(store, better, clock, tmp_path, cap=5).run().sent == 1 and better.numbers == [0]
    assert count(store, "done") == 1


def test_one_unanswered_page_does_not_end_the_night(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    model = FakeModel(clock, fail=lambda n: n == 1)
    s = worker(store, model, clock, tmp_path).run()
    assert s.sent == 4 and s.no_answer == 1 and s.answered == 3
    assert model.numbers == [0, 1, 2, 0]           # the page nobody answered goes last, once more
    assert count(store, "done") == 3


# ------------------------------------------------------------------ the nightly cap


def test_the_nightly_page_cap_holds_across_restarts(store, tmp_path):
    queue(store, 10)
    clock = Clock(EVENING)
    first = FakeModel(clock)
    s1 = worker(store, first, clock, tmp_path, cap=3).run()
    assert s1.sent == 3 and s1.stopped.startswith("cap") and "nightly page cap of 3" in s1.stopped
    for _ in range(2):                                         # restart, and restart again
        again = FakeModel(clock)
        s = worker(store, again, clock, tmp_path, cap=3).run()
        assert again.calls == [] and s.sent == 0 and s.stopped.startswith("cap")
    assert count(store, "done") == 3 and count(store, "pending") == 7


def test_the_cap_counts_a_page_a_crash_cut_off(store, tmp_path):
    queue(store, 10)
    clock = Clock(EVENING)
    first = FakeModel(clock, crash_at=2)
    with pytest.raises(Crash):
        worker(store, first, clock, tmp_path, cap=3).run()    # one answered, one cut off: two places used
    second = FakeModel(clock)
    s = worker(store, second, clock, tmp_path, cap=3).run()
    assert second.numbers == [2, 1] and s.sent == 2            # one place was left; the cut-off page keeps its own
    assert s.stopped.startswith("cap") and local_pages_sent(store.db, window_start(clock)) == 3
    assert count(store, "done") == 3 and count(store, "pending") == 7


def test_the_cap_starts_again_the_next_night(store, tmp_path):
    queue(store, 10)
    clock = Clock(EVENING)
    assert worker(store, FakeModel(clock), clock, tmp_path, cap=3).run().sent == 3
    clock.t = datetime(2026, 12, 4, 22, 0, tzinfo=NAIROBI)
    assert worker(store, FakeModel(clock), clock, tmp_path, cap=3).run().sent == 3
    assert count(store, "done") == 6


def test_the_cap_is_counted_across_midnight_as_one_night(store, tmp_path):
    queue(store, 10)
    clock = Clock(datetime(2026, 12, 3, 23, 55, tzinfo=NAIROBI))
    model = FakeModel(clock, page_takes=200.0)
    s = worker(store, model, clock, tmp_path, cap=4).run()
    assert s.sent == 4 and len(model.calls) == 4 and clock.t > datetime(2026, 12, 4, 0, 0, tzinfo=NAIROBI)


def test_pages_sent_by_the_tick_after_midnight_count_against_the_workers_cap(store, tmp_path):
    queue(store, 10)
    clock = Clock(datetime(2026, 12, 4, 0, 30, tzinfo=NAIROBI))
    tick_model = FakeModel(clock)
    tick_provider = LocalModelProvider(ENDPOINT, "small-open-model", timeout=PAGE_SECONDS, page_cap=3, post=tick_model)
    tick_window = (datetime(2026, 12, 4, 0, 0, tzinfo=NAIROBI), datetime(2026, 12, 4, 6, 0, tzinfo=NAIROBI))
    ticker = Extractor(store, tick_provider, local_budget=local_reader_budget(store.db, tick_provider, tick_window, clock))
    # the tick's own allowance lets two pages through before it is told to stop
    ticker.local_budget.max_pages = 2
    assert ticker.flush(clock(), NAIROBI)["submitted"] == 2
    clock.t = datetime(2026, 12, 4, 1, 0, tzinfo=NAIROBI)
    model = FakeModel(clock)
    s = worker(store, model, clock, tmp_path, cap=3).run()
    assert s.sent == 1 and len(model.calls) == 1               # 3 for the night, 2 already used


# ------------------------------------------------------------------ no money, rest, summary


def test_no_money_is_involved_whatever_the_server_reports(store, tmp_path):
    queue(store, 3)
    clock = Clock(EVENING)
    w = worker(store, FakeModel(clock), clock, tmp_path)
    assert w.extractor.company is None and w.extractor.local is True
    w.run()
    for i in range(3):
        row = status_of(store, i)
        assert row["status"] == "done" and row["cost_micro_usd"] == 0   # the made-up server reported 13 million tokens
    assert store.db.execute("select count(*) from discovery_extractions where cost_micro_usd <> 0").fetchone()[0] == 0


def test_the_worker_rests_after_each_page_and_the_ticks_share_does_not_end_the_night(store, tmp_path):
    queue(store, 40)
    clock = Clock(EVENING)
    model = FakeModel(clock, page_takes=25.0)
    s = worker(store, model, clock, tmp_path, cap=40, rest=20.0).run()
    assert s.sent == 40 and [x for x in clock.slept if x == 20.0] == [20.0] * 40
    assert s.waits_for_tick == 2 and len(clock.slept) == 42     # two waits so a tick slot stays free (the yield rule)
    assert (clock.t - EVENING).total_seconds() > 40 * 45        # over 30 minutes: three times the tick's 600 seconds


def test_the_summary_says_what_happened(store, tmp_path):
    queue(store, 2)
    clock = Clock(EVENING)
    s = worker(store, FakeModel(clock), clock, tmp_path).run()
    assert (s.sent, s.answered, s.no_answer, s.waits_for_load, s.waits_for_lock) == (2, 2, 0, 0, 0)
    assert s.steps == ["sent", "sent", "empty"] and s.stopped.startswith("empty")


def test_a_database_error_in_a_step_is_waited_out_then_ends_the_night(store, tmp_path):
    queue(store, 2)
    clock = Clock(EVENING)
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)

    def broken(now, tz):
        raise RuntimeError("database is locked")

    w.extractor.flush = broken
    s = w.run()
    assert model.calls == [] and s.steps == ["error", "error", "error"] and "3 failed steps" in s.stopped
    assert count(store, "pending") == 2


# ------------------------------------------------------------------ fix1: the worker yields to the tick

TICK_MINUTES = (0, 15, 30, 45)


def whole_night(store, tmp_path, page_seconds: float, pages: int = 400):
    """A whole night from 22:00, steady pages of `page_seconds`, the default 30-second rest. Returns when each
    page held the lock (start, end) and the summary. The reader's page time limit is the page time."""
    start = datetime(2026, 12, 3, 22, 0, tzinfo=NAIROBI)
    queue(store, pages, now=start)
    clock = Clock(start)
    held: list[tuple[datetime, datetime]] = []
    begun: list[datetime] = []
    model = FakeModel(clock, page_takes=page_seconds, on_call=lambda n: begun.append(clock.t))
    provider = LocalModelProvider(ENDPOINT, "small-open-model", timeout=page_seconds, page_cap=500, post=model)
    w = NightBatch(store, provider, tmp_path / "tick-nairobi.lock", tz=NAIROBI, city_tz=NAIROBI, clock=clock,
                   sleep=clock.sleep, read_load=lambda: 0.1)
    summary = w.run()
    held = [(b, b + timedelta(seconds=page_seconds)) for b in begun]
    return start, held, summary, model


def tick_times(start: datetime):
    t = start
    while t <= start + timedelta(hours=8):
        yield t
        t += timedelta(minutes=15)


@pytest.mark.parametrize("page_seconds,at_least", [(60.0, 150), (240.0, 60)])
def test_a_whole_night_leaves_the_lock_free_at_every_tick_time(store, tmp_path, page_seconds, at_least):
    start, held, summary, model = whole_night(store, tmp_path, page_seconds)
    assert all(t.minute in TICK_MINUTES for t in tick_times(start))
    taken = [t for t in tick_times(start) if any(b <= t < e for b, e in held)]
    assert taken == []                      # so no tick finds the lock held, and gap_check never has a gap to find
    assert summary.sent == len(model.calls) >= at_least   # the worker still works: it sends pages all night
    assert summary.sent < 400 and summary.stopped.startswith("outside")


def test_a_tick_that_holds_the_lock_is_still_waited_out(store, tmp_path):
    queue(store, 2, now=datetime(2026, 12, 3, 22, 2, tzinfo=NAIROBI))
    clock = Clock(datetime(2026, 12, 3, 22, 2, tzinfo=NAIROBI))
    held = open(tmp_path / "tick-nairobi.lock", "w")
    fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
    w = worker(store, FakeModel(clock), clock, tmp_path)
    assert w.step().kind == "lock"
    held.close()


def test_the_worker_does_not_start_a_page_that_would_cross_a_tick_slot(store, tmp_path):
    queue(store, 3)
    clock = Clock(datetime(2026, 12, 3, 22, 14, 45, tzinfo=NAIROBI))     # a 30-second page would end at 22:15:15
    model = FakeModel(clock)
    w = worker(store, model, clock, tmp_path)
    r = w.step()
    assert r.kind == "tick" and model.calls == [] and count(store, "pending") == 3
    assert r.wait == 75.0                                                   # until 22:16:00, one minute after the slot
    clock.sleep(r.wait)
    assert w.step().kind == "sent"


def test_the_worker_does_not_start_in_the_minute_after_a_slot(store, tmp_path):
    queue(store, 3)
    clock = Clock(datetime(2026, 12, 3, 22, 15, 20, tzinfo=NAIROBI))
    w = worker(store, FakeModel(clock), clock, tmp_path)
    r = w.step()
    assert r.kind == "tick" and r.wait == 40.0


# ------------------------------------------------------------------ fix1: one nightly cap for the worker and the tick


def cap_scheduler(monkeypatch, tmp_path, cap: int):
    """The real Scheduler on the offline store (its `_flush_model` is what the tick runs) and a worker on the
    same store, the same reader and the same cap."""
    from test_extract_local import FakeEndpoint, sqlite_scheduler, many_pages, tick
    from discovery.extract import local_provider

    city = load_city("nairobi", LOCAL / "config")
    city.local_reader.nightly_page_cap = cap
    endpoint = FakeEndpoint()
    provider, _ = local_provider(city.local_reader, post=endpoint)
    s, clock = sqlite_scheduler(monkeypatch, tmp_path, city, provider)
    return s, clock, provider, endpoint, city, many_pages, tick


def run_worker_steps(s, provider, clock, tmp_path, city, at: datetime, steps: int, tick_start=None) -> int:
    clock.t = at
    w = NightBatch(s.store, provider, tmp_path / "worker.lock", tz=NAIROBI, city_tz=NAIROBI, clock=clock,
                   read_load=lambda: 0.1, tick_window_start=tick_start)
    sent = 0
    for _ in range(steps):
        r = w.step()
        sent += r.kind == "sent"
        clock.t += timedelta(minutes=1)
    return sent


def test_the_cap_used_by_the_worker_before_midnight_stops_a_tick_after_midnight(monkeypatch, tmp_path):
    from discovery.budget import CompanyBudget
    s, clock, provider, endpoint, city, many_pages, tick = cap_scheduler(monkeypatch, tmp_path, 3)
    src = city.source("web:venues")
    evening = datetime(2026, 12, 2, 22, 20, tzinfo=NAIROBI)
    for _, url, text, _ in many_pages(10):
        s.extractor = s._make_extractor(CompanyBudget(evening.date(), 0))
        s.extractor.read_text(src, url, text, evening)
    assert run_worker_steps(s, provider, clock, tmp_path, city, evening, 6) == 3     # the worker used the whole cap
    out = tick(s, clock, datetime(2026, 12, 3, 0, 30, tzinfo=NAIROBI))
    assert out["submitted"] == 0 and len(endpoint.calls) == 3
    assert "page cap of 3" in out["local_stopped"]


def test_the_tick_alone_gets_the_full_cap_and_a_new_night_starts_a_new_count(monkeypatch, tmp_path):
    from discovery.budget import CompanyBudget
    s, clock, provider, endpoint, city, many_pages, tick = cap_scheduler(monkeypatch, tmp_path, 3)
    src = city.source("web:venues")
    evening = datetime(2026, 12, 2, 22, 20, tzinfo=NAIROBI)
    s.extractor = s._make_extractor(CompanyBudget(evening.date(), 0))
    for _, url, text, _ in many_pages(12):
        s.extractor.read_text(src, url, text, evening)
    # night 1: the worker sent 1 page before midnight; the tick after midnight may send the 2 that are left
    assert run_worker_steps(s, provider, clock, tmp_path, city, evening, 1) == 1
    assert tick(s, clock, datetime(2026, 12, 3, 0, 30, tzinfo=NAIROBI))["submitted"] == 2
    # night 2: no worker; the tick alone gets its full cap, the pages of night 1 are not counted
    assert tick(s, clock, datetime(2026, 12, 4, 0, 30, tzinfo=NAIROBI))["submitted"] == 3
    # and the worker of night 3, from 22:00, starts at zero too
    assert run_worker_steps(s, provider, clock, tmp_path, city, datetime(2026, 12, 4, 22, 20, tzinfo=NAIROBI), 5) == 3


# ------------------------------------------------------------------ fix2: one cap for every tick window the city file allows


def full_previous_night(monkeypatch, tmp_path, window):
    """Cap 3. The worker uses the whole cap on the night of 1 December; the tick window is set to `window`."""
    from datetime import time
    from discovery.budget import CompanyBudget
    s, clock, provider, endpoint, city, many_pages, tick = cap_scheduler(monkeypatch, tmp_path, 3)
    s.cfg.window_start, s.cfg.window_end = (time.fromisoformat(w) for w in window)
    src = city.source("web:venues")
    first = datetime(2026, 12, 1, 22, 20, tzinfo=NAIROBI)
    s.extractor = s._make_extractor(CompanyBudget(first.date(), 0))
    for _, url, text, _ in many_pages(20):
        s.extractor.read_text(src, url, text, first)
    assert run_worker_steps(s, provider, clock, tmp_path, city, first, 6, tick_start=s.cfg.window_start) == 3
    return s, clock, provider, endpoint, city, tick


def test_an_evening_tick_window_shares_one_cap_with_the_worker(monkeypatch, tmp_path):
    s, clock, provider, endpoint, city, tick = full_previous_night(monkeypatch, tmp_path, ("20:00", "06:00"))
    out = tick(s, clock, datetime(2026, 12, 2, 20, 30, tzinfo=NAIROBI))
    assert out["submitted"] == 3                                                    # a new night: the full cap
    sent = run_worker_steps(s, provider, clock, tmp_path, city, datetime(2026, 12, 2, 22, 20, tzinfo=NAIROBI), 6,
                            tick_start=s.cfg.window_start)
    assert sent == 0                                                                # the tick's pages count for the worker
    assert tick(s, clock, datetime(2026, 12, 3, 1, 30, tzinfo=NAIROBI))["submitted"] == 0   # still the same night


def test_a_daytime_tick_window_gets_the_full_cap_after_a_full_night(monkeypatch, tmp_path):
    s, clock, provider, endpoint, city, tick = full_previous_night(monkeypatch, tmp_path, ("10:00", "14:00"))
    out = tick(s, clock, datetime(2026, 12, 2, 10, 30, tzinfo=NAIROBI))
    assert out["submitted"] == 3
    assert run_worker_steps(s, provider, clock, tmp_path, city, datetime(2026, 12, 2, 22, 20, tzinfo=NAIROBI), 6,
                            tick_start=s.cfg.window_start) == 0
