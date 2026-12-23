"""The night batch runner (pbp31): sends waiting page texts to the small open model on THIS machine,
one at a time, only from 22:00 to 06:00, and only while the machine is quiet.

What it does, in plain words:
  - It reads the waiting rows of `discovery_extractions` (status `pending`) and sends each to the reader
    from pex16 (`extract.LocalModelProvider`) through `Extractor.flush`. It adds no reading, no answer
    check and no storage of its own: pex16's marks keep it from reading a page twice (a row is marked
    `submitted`, with a `local-` batch id, and saved BEFORE it is sent; a page left `submitted` by a crash,
    or one the server did not answer, goes back to `pending` with its text and mark: it is asked again after
    the others and takes no second place under the night's cap).
  - Window: 22:00 to 06:00 across midnight, by the same rule as the tick (`schedule.ScheduleConfig`:
    the `[schedule] server_timezone` of the city file, or the machine's own zone when there is none). A page
    starts only if it can finish (the page time limit) before 06:00.
  - Load: before EVERY page the 1-minute load average per CPU is read. Above the limit, or when it cannot
    be read, nothing is sent: the worker waits and looks again, inside the window.
  - One page at a time: each `flush` is allowed one page, and the file lock (`var/tick-<city>.lock`,
    the tick's own) is held for that page only. A page never starts if it could still run at the next tick
    time (:00, :15, :30, :45) or in the minute after it, so the lock is free whenever a tick comes (the tick
    tries once and gives up). When a tick holds the lock anyway, the worker waits.
  - Address: this machine only (127.0.0.1, ::1, `localhost`), even when the city file lists another host in
    `own_hosts`. Anything else sends nothing and says why. With no endpoint set it does nothing at all.
  - Money: none. This worker has no paid path: it never builds a money budget, and it sends only through a
    reader that `extract.is_free_own_server` accepts. The city's zero-spend switch changes nothing here.

Nothing is installed, scheduled or switched on by this file. `python -m discovery.night_batch` runs one
night's work by hand; a service or a cron line would be a later, separate decision.
"""

from __future__ import annotations

import argparse
import math
import os
import sys
import time as _time
from dataclasses import dataclass, field, replace
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Any, Callable
from zoneinfo import ZoneInfo

from .budget import LOCAL_MAX_PAGE_SECONDS, LocalReaderBudget, local_reader_budget, night_count_start
from .config import (LOCAL_ENDPOINT_ENV, LOCAL_MODEL_ENV, LOCAL_PAGE_CAP_ENV, LOCAL_PAGE_TIMEOUT_ENV, PACKAGE_ROOT,
                     CityConfig, load_city, local_reader_override)
from .extract import LOCAL_NO_ANSWERS_IN_A_ROW, PAUSED, Extractor, check_local_endpoint, is_free_own_server, local_provider
from .fetch import PostTransport
from .schedule import ScheduleConfig, tick_lock

NIGHT_START = time(22, 0)
NIGHT_END = time(6, 0)
DEFAULT_MAX_LOAD_PER_CPU = 0.7   # 1-minute load average per CPU: above this the worker sends nothing and waits
DEFAULT_WAIT_SECONDS = 60.0      # how long to wait before looking again (high load, a held lock, a hiccup)
DEFAULT_REST_SECONDS = 30.0      # a pause after each page, with the lock free, so a tick (which tries once) can take it
TICK_EVERY_MINUTES = 15          # the tick's cron slots: :00, :15, :30, :45 (cli.py); the worker keeps the lock free at them
TICK_MARGIN_SECONDS = 60.0       # after a slot the worker waits this long, so the tick has taken the lock first
ERRORS_IN_A_ROW = 3             # this many failed steps in a row end the worker's night
DEFAULT_DB = PACKAGE_ROOT / "var" / "discovery.db"


# ------------------------------------------------------------------ the three guards


def system_load_per_cpu() -> float | None:
    """The 1-minute load average divided by the number of CPUs, or None when this machine cannot say."""
    try:
        one_minute = os.getloadavg()[0]
    except (OSError, AttributeError):
        return None
    return one_minute / max(1, os.cpu_count() or 1)


def load_check(read: Callable[[], Any], max_load: float) -> tuple[bool, float | None, str]:
    """(quiet, value, why). A load that cannot be read (None, an error, not a number, negative) counts as high."""
    try:
        v = read()
    except Exception:  # noqa: BLE001 (a broken reader is an unreadable load)
        v = None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
        return False, None, "the machine's load cannot be read: counted as high, nothing is sent"
    if v > max_load:
        return False, float(v), f"the machine is busy (load {v:.2f} per CPU, limit {max_load:.2f}): nothing is sent"
    return True, float(v), f"load {v:.2f} per CPU is within the limit {max_load:.2f}"


def this_machine_only(endpoint: str) -> tuple[bool, str]:
    """Is the endpoint on THIS machine (127.0.0.1, ::1, localhost)? Stricter than pex16's rule: a host in
    `own_hosts` is not enough. The paid-host and login checks of `check_local_endpoint` still apply."""
    ok, why = check_local_endpoint(endpoint, ())
    if ok:
        return True, why
    return False, ("the night batch sends only to this machine (127.0.0.1, ::1 or localhost); "
                   f"own_hosts does not widen this rule. Refused: {why}")


def night_schedule(tz: ZoneInfo | None = None) -> ScheduleConfig:
    """The tick's window rule with this worker's hours: 22:00 to 06:00, in `tz` (None: the machine's zone)."""
    return ScheduleConfig(window_start=NIGHT_START, window_end=NIGHT_END, tz=tz)


def tick_wait(now: datetime, page_seconds: float) -> float:
    """Seconds to wait so the tick (cron, at :00, :15, :30 and :45) finds the lock free; 0 when a page may
    start now. A page may not start where it could still run at the next slot (its worst case is the reader's
    page time limit), nor in the minute after a slot, when the tick is taking the lock. Shared by every job
    that sends to the model on this machine (the night batch and the category job)."""
    page = max(0.0, min(float(page_seconds or 0), LOCAL_MAX_PAGE_SECONDS))
    slot = now.replace(minute=now.minute - now.minute % TICK_EVERY_MINUTES, second=0, microsecond=0)
    after = slot + timedelta(seconds=TICK_MARGIN_SECONDS)
    if now < after:
        return (after - now).total_seconds()
    next_slot = slot + timedelta(minutes=TICK_EVERY_MINUTES)
    if now + timedelta(seconds=page) > next_slot:
        return (next_slot + timedelta(seconds=TICK_MARGIN_SECONDS) - now).total_seconds()
    return 0.0


# ------------------------------------------------------------------ the allowance, with the guards inside


@dataclass
class NightBatchBudget(LocalReaderBudget):
    """pex16's page allowance (page cap counted from the rows, page time, window) plus the worker's guards.

    `Extractor` asks `refusal()` before every page, so everything that must hold "before every page" is here:
    the address, the window (strictly before 06:00 for the whole page), the load, and one page per run. The
    tick's 600-second share is switched off (`tick_seconds` is infinite): it is the tick's share, not ours."""

    provider: Any = None
    read_load: Callable[[], Any] = field(default=lambda: None)
    max_load: float = DEFAULT_MAX_LOAD_PER_CPU
    allowed: int = 0                       # pages this run was allowed to send (it is allowed one)
    refused_kind: str | None = None        # why the last refusal: address, window, cap, load, one_page
    refused_why: str | None = None
    load_seen: float | None = None

    def _refuse(self, kind: str, why: str) -> str:
        self.refused_kind, self.refused_why = kind, why
        return why

    def refusal(self) -> str | None:
        if self.allowed >= 1:
            return self._refuse("one_page", "one page at a time: the lock is let go and the next page is looked at afresh")
        ok, why = this_machine_only(getattr(self.provider, "endpoint", "") or "")
        if not ok or not is_free_own_server(self.provider):
            return self._refuse("address", why if not ok else "this reader is not a free reader on our own server")
        why = super().refusal()
        if why:
            kind = "cap" if self.window is not None and self.sent >= self.max_pages else "window"
            return self._refuse(kind, why)
        end = self.window[1]  # type: ignore[index]  (super() has refused when there is no window)
        if self.clock() + timedelta(seconds=self.page_seconds) >= end:
            return self._refuse("window", "the page could not finish before the window closes: the rest wait for the next night")
        quiet, self.load_seen, why = load_check(self.read_load, self.max_load)
        if not quiet:
            return self._refuse("load", why)
        self.allowed += 1
        self.refused_kind = self.refused_why = None
        return None


# ------------------------------------------------------------------ the worker


@dataclass
class Step:
    """What one `step()` did. `kind` is `sent` when a page went out; otherwise why nothing did:
    off, address, outside (outside the window, or no time left to finish a page), empty, cap, load, lock, tick
    (a page would still run when the next tick comes: left for the tick), paused (by staff), error."""

    kind: str
    why: str = ""
    answered: int = 0
    no_answer: int = 0
    load: float | None = None
    wait: float | None = None   # for `tick`: seconds until a page may start


@dataclass
class NightSummary:
    sent: int = 0
    answered: int = 0
    no_answer: int = 0
    waits_for_load: int = 0
    waits_for_lock: int = 0
    waits_for_tick: int = 0   # times a page was held back so the tick's lock slot stayed free
    stopped: str = ""
    steps: list[str] = field(default_factory=list)


class NightBatch:
    """The worker. Everything outside the machine is injected: the clock, the sleep, the load reader and the
    post transport (given to the provider), so tests never wait and never call a network."""

    def __init__(self, store, provider, lock_path: Path, *, tz: ZoneInfo | None = None, city_tz=None,
                 clock: Callable[[], datetime] | None = None, sleep: Callable[[float], None] = _time.sleep,
                 read_load: Callable[[], Any] = system_load_per_cpu, max_load: float = DEFAULT_MAX_LOAD_PER_CPU,
                 wait_seconds: float = DEFAULT_WAIT_SECONDS, rest_seconds: float = DEFAULT_REST_SECONDS,
                 off_reason: str = "", tick_window_start: time | None = None, city_id: str | None = None,
                 log: Callable[[str], None] = lambda message: None):
        if isinstance(max_load, bool) or not isinstance(max_load, (int, float)) or not (0 < max_load < math.inf):
            raise ValueError("the load limit must be a number above 0")
        self.store = store
        self.provider = provider
        self.lock_path = Path(lock_path)
        self.sched = night_schedule(tz)
        self.city_tz = city_tz or tz or datetime.now().astimezone().tzinfo
        self._clock = clock or (lambda: datetime.now().astimezone())
        self.sleep = sleep
        self.read_load = read_load
        self.max_load = float(max_load)
        self.wait_seconds = float(wait_seconds)
        self.rest_seconds = float(rest_seconds)
        self.off_reason = off_reason or "the night batch is off: no reader on our own server is set"
        self.log = log
        self.tick_window_start = tick_window_start   # the tick's window start: its pages share this night's cap
        # No company budget is given: this worker has no way to pay for anything.
        self.extractor = Extractor(store, provider, city=city_id)

    @classmethod
    def from_city(cls, city: CityConfig, store, var_dir: Path, post: PostTransport | None = None, **kwargs) -> "NightBatch":
        """The worker for a city file: the reader comes from `[reader.local]` and nothing else. No endpoint,
        or an endpoint pex16 refuses, gives a worker that does nothing and says why."""
        provider, why = local_provider(city.local_reader, post=post)
        sched = ScheduleConfig.from_city(city)
        return cls(store, provider, Path(var_dir) / f"tick-{city.id}.lock", tz=sched.tz, city_tz=city.tz, off_reason=why,
                   tick_window_start=sched.window_start, city_id=city.id, **kwargs)

    def _now(self) -> datetime:
        return self.sched.local(self._clock())

    def waiting(self) -> int:
        return int(self.store.db.execute("select count(*) from discovery_extractions where status = 'pending'").fetchone()[0])

    def tick_wait(self, now: datetime) -> float:
        """Seconds to wait so the tick finds the lock free (see `tick_wait`); 0 when a page may start now."""
        return tick_wait(now, float(getattr(self.provider, "timeout", 0) or 0))

    def _window(self, now: datetime) -> tuple[datetime, datetime] | None:
        night = self.sched.night_of(now)
        return self.sched.window_bounds(night, now) if night is not None else None

    def step(self) -> Step:
        """Try to send ONE page. Never raises for an ordinary problem; returns what happened."""
        if self.provider is None:
            return Step("off", self.off_reason)
        ok, why = this_machine_only(getattr(self.provider, "endpoint", "") or "")
        if not ok:
            return Step("address", why)
        if not is_free_own_server(self.provider) or not self.extractor.local:
            return Step("address", "this reader is not a free reader on our own server: nothing is sent")
        if self._window(self._now()) is None:
            return Step("outside", "outside 22:00-06:00: nothing is sent")
        if self.waiting() == 0:
            return Step("empty", "no page is waiting")
        now = self._now()
        wait = self.tick_wait(now)
        if wait > 0:
            window = self._window(now)
            if window is not None and now + timedelta(seconds=wait) >= window[1]:
                return Step("outside", "no page can start before 06:00: the rest wait for the next night")
            return Step("tick", "a tick is due: the lock is left free for it", wait=wait)
        with tick_lock(self.lock_path) as got:
            if not got:
                return Step("lock", "a tick (or another worker) holds the lock: waiting for it to be free")
            now = self._now()
            window = self._window(now)  # looked at again: the window may have closed while the lock was awaited
            if window is None:
                return Step("outside", "outside 22:00-06:00: nothing is sent")
            plain = local_reader_budget(self.store.db, self.provider, window, self._now,
                                         since=night_count_start(window[0], self.tick_window_start))
            budget = NightBatchBudget(
                max_pages=plain.max_pages, page_seconds=plain.page_seconds, window=plain.window, clock=plain.clock,
                sent=plain.sent, tick_seconds=math.inf, provider=self.provider, read_load=self.read_load,
                max_load=self.max_load)
            self.extractor.local_budget = budget
            try:
                out = self.extractor.flush(now, self.city_tz)
                self.store.db.commit()
            except Exception as e:  # noqa: BLE001 (a database hiccup must not end the night: the marks keep it safe)
                self.store.db.rollback()
                return Step("error", f"{type(e).__name__}: {str(e).splitlines()[0][:160] if str(e) else ''}")
        if out.get("paused") and not out.get("submitted"):
            return Step("paused", PAUSED)
        if out.get("submitted"):
            return Step("sent", "", int(out.get("answered", 0)), int(out.get("no_answer", 0)), budget.load_seen)
        if budget.refused_kind in (None, "one_page"):
            return Step("empty", "no page is waiting")
        kind = "outside" if budget.refused_kind == "window" else budget.refused_kind
        return Step(kind, budget.refused_why or "", load=budget.load_seen)

    def run(self) -> NightSummary:
        """Work until the window closes, the queue is empty, the nightly cap is reached, the address is
        refused or the server stops answering. High load and a held lock are waited out, in the window."""
        summary = NightSummary()
        no_answer_run = errors_run = 0
        while True:
            r = self.step()
            summary.steps.append(r.kind)
            if r.kind == "sent":
                summary.sent += 1
                summary.answered += r.answered
                summary.no_answer += r.no_answer
                errors_run = 0
                no_answer_run = no_answer_run + 1 if r.no_answer and not r.answered else 0
                self.log(f"sent a page ({'answered' if r.answered else 'no answer'})")
                if no_answer_run >= LOCAL_NO_ANSWERS_IN_A_ROW:
                    summary.stopped = f"the model server gave no answer {no_answer_run} times in a row: stopped for tonight"
                    break
                self.sleep(self.rest_seconds)
                continue
            if r.kind == "tick":
                summary.waits_for_tick += 1
                self.sleep(r.wait or self.wait_seconds)
                continue
            if r.kind in ("load", "lock", "error"):
                if r.kind == "error":
                    errors_run += 1
                    if errors_run >= ERRORS_IN_A_ROW:
                        summary.stopped = f"{errors_run} failed steps in a row ({r.why}): stopped for tonight"
                        break
                else:
                    errors_run = 0
                    if r.kind == "load":
                        summary.waits_for_load += 1
                    else:
                        summary.waits_for_lock += 1
                self.log(r.why)
                self.sleep(self.wait_seconds)
                continue
            summary.stopped = f"{r.kind}: {r.why}"
            break
        self.log(summary.stopped)
        return summary


# ------------------------------------------------------------------ by hand: python -m discovery.night_batch


def main(argv: list[str] | None = None, *, clock: Callable[[], datetime] | None = None,
         sleep: Callable[[float], None] = _time.sleep, read_load: Callable[[], Any] = system_load_per_cpu,
         post: PostTransport | None = None, env: Any = None) -> int:
    """Run one night's batch by hand, from the existing city file and store. The model server may be named
    by flag or environment (`deploy/night-batch.sh` does that) instead of the city file; it must be this
    machine either way. The keyword arguments are for tests. No cron line, service file or model install
    comes with this."""
    from .db import connect_postgres, database_url
    from .store import Store

    ap = argparse.ArgumentParser(prog="python -m discovery.night_batch", description=__doc__.split("\n\n")[0])
    ap.add_argument("--city", default="nairobi")
    ap.add_argument("--config-dir", default=None, help="folder holding cities/<city>.toml")
    ap.add_argument("--database-url", default=None)
    ap.add_argument("--db", default=None, help="SQLite file when there is no database URL")
    ap.add_argument("--var-dir", default=None, help="folder of the tick's lock file (var/ by default)")
    ap.add_argument("--max-load", type=float, default=DEFAULT_MAX_LOAD_PER_CPU, help="1-minute load average per CPU")
    ap.add_argument("--wait-seconds", type=float, default=DEFAULT_WAIT_SECONDS)
    ap.add_argument("--rest-seconds", type=float, default=DEFAULT_REST_SECONDS)
    ap.add_argument("--endpoint", default=None, help=f"the model server on this machine (or {LOCAL_ENDPOINT_ENV}); "
                    "overrides [reader.local] without editing the city file")
    ap.add_argument("--model", default=None, help=f"the model name the server knows (or {LOCAL_MODEL_ENV})")
    ap.add_argument("--page-cap", type=int, default=None, help=f"pages a night (or {LOCAL_PAGE_CAP_ENV})")
    ap.add_argument("--page-timeout", type=float, default=None, help=f"seconds a page (or {LOCAL_PAGE_TIMEOUT_ENV})")
    args = ap.parse_args(argv)

    city = load_city(args.city, Path(args.config_dir) if args.config_dir else None)
    reader = local_reader_override(city.local_reader, os.environ if env is None else env, endpoint=args.endpoint,
                                   model=args.model, page_cap=args.page_cap, page_timeout=args.page_timeout)
    if reader is not city.local_reader:
        city = replace(city, local_reader=reader)
        if reader.endpoint:
            ok, why = this_machine_only(reader.endpoint)
            if not ok:
                print(f"the night batch is off: {why}")  # refused before the store is opened
                return 0
    provider, why = local_provider(city.local_reader, post=post)
    if provider is None:
        print(why)  # off by default: the store is not even opened
        return 0
    url = database_url(args.database_url)
    store = Store(conn=connect_postgres(url)) if url else Store(args.db or str(DEFAULT_DB))
    var = Path(args.var_dir) if args.var_dir else PACKAGE_ROOT / "var"
    worker = NightBatch.from_city(city, store, var, post=post, clock=clock, sleep=sleep, read_load=read_load,
                                  max_load=args.max_load, wait_seconds=args.wait_seconds, rest_seconds=args.rest_seconds,
                                  log=lambda message: print(message, file=sys.stderr))
    summary = worker.run()
    print(f"night batch: {summary.sent} pages sent ({summary.answered} answered, {summary.no_answer} without an answer); "
          f"waited {summary.waits_for_load} times for load and {summary.waits_for_lock} for the lock; {summary.stopped}")
    store.db.commit()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
