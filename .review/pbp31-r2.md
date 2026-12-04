# pbp31 night batch runner: review round 2

Round: 2
Findings: 3
Blockers: 0
Majors: 1

Reviewed: the fix diff `git diff 183c8acd f10ba12b` on `oracle/pbp31` (commits 81137a05, major 2, and 035c05ee,
major 1): `night_batch.py`, `budget.py` and `schedule.py` under `services/discovery/src/discovery/`, and
`services/discovery/tests/test_night_batch.py`. Read with `cli.py` (`cmd_tick`), `extract.py` (`local_provider`,
`local_post`) and the round 1 report and fix hand-over. Probes below were run with a throwaway test file outside the
repo (the package's own fake clock, fake model, SQLite store and the real `Scheduler._flush_model`; no network; not
committed).

## Round 1 majors

- Major 1 (the worker held the tick's lock at most tick slots): **fixed** for a tick that reaches the lock within 60
  seconds of its cron minute. `tick_wait` (`night_batch.py:212-224`) refuses a page that could still run at the next
  :00/:15/:30/:45 (worst case: the reader's page time limit, clamped to 300 s, the same clamp `local_provider` gives
  the real HTTP limit) or in the minute after a slot. Whole night from 22:00, 400 pages waiting, page limits of 1, 5,
  30, 60, 240, 299 and 300 s: the lock is free at every one of the 33 slot times, every page ends by 06:00, and the
  worker still sends (400, 400, 400, 288, 96, 64, 64 pages). The new whole-night test and the slot-crossing test fail
  with `tick_wait` switched off (checked). Limit: see finding 2 (a tick slower than 60 s to reach the lock).
- Major 2 (two nightly caps): **fixed for the city file as shipped** (tick window 00:00-06:00) and for any tick window
  that starts between 22:00 and 06:00: the tick counts from the 22:00 before its window, the worker counts from 22:00,
  so both see each other's pages; a new night starts from zero; the previous night's pages are not counted. The new cap
  test uses the real `Scheduler._flush_model` and fails with `since` dropped (checked). **Not fixed** for a tick
  window that starts between 06:00 and 22:00: see finding 1.

## Findings

1. [major] `services/discovery/src/discovery/schedule.py:362-364` (`since` in `Scheduler._flush_model`), with
   `night_batch.py:257` (the worker counts from its own 22:00). The rule "the last 22:00 at or before the window's
   start" is wrong for any tick window that starts between 06:00 and 22:00, which the city file allows
   (`[schedule] window`, read by `ScheduleConfig.from_city` with no limit; `test_schedule.py:61` already uses a
   22:00-04:00 window). For a window starting at 20:00 or 10:00 the tick counts from 22:00 of the day BEFORE, so it
   counts the whole previous night against tonight's cap.
   - Probe, cap 3, window 20:00-06:00: the worker sends 3 pages at 22:20 on 2 December; on 3 December a tick at 20:30
     sends 0 and a tick at 01:30 sends 0 ("nightly page cap of 3 reached"). The tick reads nothing for a whole new
     night, with no alert.
   - Probe, cap 3, daytime window 10:00-14:00: after the same night, a tick at 10:30 sends 0.
   - Probe, cap 3, window 20:00-06:00, the other direction: a tick at 20:30 sends 3; the worker from 22:20 counts only
     from 22:00 and sends 3 more. 6 pages for a cap of 3: round 1's double cap, still there for this window.
   - Fix (one helper, used by both): count from the start of the night the window belongs to, never earlier than
     that night: in `_flush_model`, `evening = combine(window[0].date(), 22:00)`, minus one day only when
     `window[0].time() < 06:00`; `since = min(window[0], evening)` (so 20:00 gives 20:00, 10:00 gives 10:00, 00:00
     gives 22:00 the day before). For the worker, count from `min(22:00, the tick window's start)` when the city's
     tick window starts in the evening of the same night (the city's `ScheduleConfig` is at hand in `from_city`).
   - Check: one test with a 20:00-06:00 tick window and cap 3 (a full previous night, then a tick at 20:30 sends 3;
     then the worker at 22:20 sends 0), and one with a 10:00-14:00 window (a full previous night, a tick at 10:30
     sends 3), both through the real `Scheduler._flush_model`.

2. [minor] `services/discovery/src/discovery/night_batch.py:53` (`TICK_MARGIN_SECONDS = 60`) with `cli.py:283-287`
   (the tick tries the lock once, after building the scheduler). The yield rule assumes the tick reaches `flock`
   within 60 s of its cron minute. The tick first loads the city file, the opt-out list, connects to Postgres and
   builds the `Scheduler`; none of that is bounded. After a `tick` wait the worker starts its page at exactly
   slot + 60 s, so a tick that is consistently slower than that collides at almost every slot.
   - Probe, whole night: a tick reaching the lock 61 s or 65 s late finds it held at 29 of 33 slots (30 s pages) and
     32 of 33 slots (60, 240 and 300 s pages); at up to 59 s late, 0 of 33. Four collisions in a row raise the false
     `tick_gap` alert of round 1's major 1.
   - Normal start-up is a few seconds, so this is an edge case, not normal use. Fix: let the tick wait a short,
     bounded time for the lock (for example up to the worker's worst page plus a margin) instead of trying once; or
     have the tick take the lock first thing in `cmd_tick`, before building the scheduler; or widen the margin.
     Check: a whole-night test where the tick tries the lock 90 s after each slot and gets it every time.

3. [minor] `services/discovery/tests/test_night_batch.py:822-828` and `:152-161`. Test gaps in the fix: the
   whole-night test checks the lock only at the exact slot instant, not in the minute after it that the rule
   promises to keep free (finding 2 would have shown up); the window-edge cases moved from 22:00 and 00:00 to 22:01
   and 00:01, so nothing now checks what happens AT 22:00 and 00:00 (a `tick` wait, not `outside`); the cap tests use
   only the 00:00 tick window (finding 1). No test was weakened in a way that hides a fault: the changed timings (196
   pages, 2 tick waits, over 30 minutes) follow from the new rule. Fix: check `held` at slot + 0..59 s in the
   whole-night test, add 22:00:00 and 00:00:00 cases that expect `tick`, and the tests of finding 1.

## Checked and found in order

- Window: a run started at 22:00 waits to 22:01 and then sends; the end check `now + wait >= 06:00` stops the run
  cleanly; every page in the whole-night probes ends by 06:00 (last end 05:56:30 at 300 s pages).
- A legal setting that sends nothing at all: none for the worker. The page limit is clamped to 300 s, so at least two
  pages fit in every 15-minute slot (start from slot + 60 s to slot + 600 s).
- Load, one at a time, restart, address: unchanged. `tick_wait` runs before the lock, so the load is still read
  inside `refusal()` before every page; the one-page rule, the `submitted`-before-send marks and the loopback-only
  check are untouched.
- Other callers of `local_reader_budget`: only the worker (no `since`, so its window start 22:00, unchanged) and
  `Scheduler._flush_model`.
- Rules: no secrets, personal data or hard-coded paths in the diff; no workflow changed; commits carry no AI credit.

## Tests run

- `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`:
  `186 passed, 10 skipped in 5.26s` (the same count as the fix hand-over).
- Not run (skipped, no database in this session; they need `DISCOVERY_TEST_DATABASE_URL`, i.e. Postgres):
  `tests/test_schedule.py` tests at lines 89, 121, 130, 140, 152, 172, 192, 209 and 226, and
  `tests/test_extract_local.py:1153`.
- Throwaway probes (outside the repo, not committed): 11 passed for findings 1 and 2 and the page-limit sweep; 4 passed
  showing the fix's new tests fail with the fix switched off (`tick_wait` forced to 0; `since` dropped).
- Not run: the full discovery suite (the brief says only the diff's tests and neighbours); no lint or typecheck (the
  package has none set up).

Tests: pass
Verdict: fix needed
