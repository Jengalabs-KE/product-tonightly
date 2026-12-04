# pbp31 night batch runner: review round 1

Round: 1
Findings: 7
Blockers: 0
Majors: 2

Reviewed: `git diff 453b523c...6fd1a9a4` on `oracle/pbp31` (`services/discovery/src/discovery/night_batch.py`, `services/discovery/tests/test_night_batch.py`, `.handover/pbp31-build.md`), against the plan row (`plan/PLANSY-BUILD-PLAN-2026-12-03.md:830`): "runs only inside the window, stops at high load, resumes without reading an item twice, and sends nothing with zero spend on unless the address is local". Read with `extract.py`, `budget.py`, `schedule.py` and `cli.py`, which the worker uses unchanged. Findings 1 to 5 were reproduced with a throwaway test file outside the repo (the package's own fake clock, fake model and SQLite store; no network; not committed).

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes. The hand-over's self-check maps every item to named tests, and the tests exist.
- Full tests pasted: yes (`537 passed, 82 skipped`; `83 passed` for the new file). Lint: not mentioned (see finding 7).
- Builder's self-check: yes, with honest known limits.

## Findings

1. [major] `services/discovery/src/discovery/night_batch.py:223` (lock held for each page) with `:50` and `:267` (30 s rest). The worker holds the tick's own lock for most of every minute, and the tick (cron, every 15 minutes, `cli.py:287`) tries the lock once and gives up. With a 60 s page and the 30 s rest the lock is taken about 2 of every 3 seconds; with a slower page (up to 300 s is allowed) about 9 in 10. Because 900 s is a whole number of worker cycles when page time is steady, a tick that lands on a taken lock tends to land on it again 15 minutes later.
   - Result: from 22:00 to 06:00 most ticks do nothing. From 00:00 the night crawl itself (the main job of the tick) loses most of its runs; before 00:00 the re-checks, the live writer and monitoring are skipped.
   - After 60 minutes without a finished tick, the next tick that finds the lock taken runs `gap_check()` (`schedule.py:389-411`): it raises the `tick_gap` alert ("did not run for N hours") and exits 2, so the crash webhook fires, while nothing is hung.
   - Reproduced: a whole night from 22:00 with 400 pages waiting, recording when the lock is held. 60 s pages: 23 of the 32 tick times (:00, :15, :30, :45) land on a held lock, 6 in a row at worst (90 minutes, so `tick_gap` fires). 240 s pages: 29 of 32, 20 in a row (5 hours).
   - pex16 bounded the reader to 600 s of a 15-minute tick (`budget.py:204`) so the rest of the tick's work always runs; this worker undoes that bound. The hand-over names "roughly one tick in three lands on a free lock" as a known limit but not the starved crawl or the false alert.
   - Fix: make the worker yield to the tick. For example, do not take the lock for a page whose end (now + page time) would cross the next quarter-hour tick slot plus a margin (rest until the slot has passed and a tick has had the lock), or check the tick heartbeat and back off while a tick is due. Add a test that walks a whole night with steady 60 s and 240 s pages and asserts that the lock is free at every :00, :15, :30 and :45, and that `gap_check` would not fire.

2. [major] `night_batch.py:230` (the worker counts its cap from 22:00) with `schedule.py:357-359` (the tick counts from its own window start, 00:00). The nightly page cap of `[reader.local]` is not one cap. When both run, the worker can send the full cap between 22:00 and 24:00 and the tick, which does not see those pages, can send the full cap again after midnight: up to twice the cap a night in normal use. No money is spent, but the cap is the promised limit on the machine's work. The hand-over names this and the fix, and says it was outside the file list.
   - Reproduced: cap 3, the worker sends 3 at 22:30; a tick-style flush at 00:30 with the tick's 00:00-06:00 window sends 3 more. 6 pages for a cap of 3.
   - Fix: count the tick's local pages from 22:00 of the evening before its window (a `since` on `local_reader_budget`, or `window[0] - 2 h` in `Scheduler._flush_model`), and add a test where the worker uses the cap before midnight and a tick at 00:30 then sends nothing. The next round's file list must include `budget.py` or `schedule.py` for this.

3. [minor] `night_batch.py:221-230` (`step`: `waiting()`, `tick_lock(...)`, `local_reader_budget(...)` are outside the `try`). A database error in the waiting count or the cap count, or an error opening the lock file, is raised out of `step()` and `run()`, so the worker stops with a traceback and no summary. The docstring says `step()` "never raises for an ordinary problem", and only an error inside `flush` is turned into a waited-out `error` step (the test at `test_night_batch.py:776` covers only that). On Postgres the failed statement also leaves the connection in an aborted transaction. Reproduced: a `waiting()` that raises `RuntimeError("database is locked")` ends `run()` with that exception. Fix: put the whole body of `step()` after the address check inside the same `try`/`rollback`, and add a test with a failing `waiting()`.

4. [minor] `night_batch.py:200-201` and `:237` with `budget.py:249-250` (SQLite path only). The worker writes `updated_at` in the city's `server_timezone` (`sched.local`), while the tick's `Scheduler` writes it in the machine's own zone (`schedule.py:167`). On SQLite `updated_at` is text (`store.py:84`), so `updated_at >= since` compares strings, and rows written with a different offset are counted wrongly when the two zones differ (for example a machine on UTC with `server_timezone = "Africa/Nairobi"`: a tick row at 00:30 Nairobi is written as `21:30+00:00` and is not counted from `22:00+03:00`). Postgres is not affected (`timestamptz`). `main()` falls back to SQLite when no database URL is given. Reproduced: cap 3; a tick on a UTC clock sends 2 pages at 00:30 Nairobi; the worker (Nairobi zone) at 01:00 then sends 3, so 5 go for a cap of 3. Fix: write and compare in one zone (UTC) in the worker, or normalise before comparing; add a test with a UTC clock and a Nairobi `server_timezone`.

5. [minor] `night_batch.py:307-309` and `:174-175` (`main` arguments). Bad values are not checked when parsed: `--rest-seconds -1` or `--wait-seconds -1` make `time.sleep` raise `ValueError` after the first page has been sent or the first wait, and `--max-load 0` or a negative value raises `ValueError` from the constructor, each with a traceback. Reproduced: with a rest of -1 and the real `time.sleep`, one page is sent and `run()` then ends with `ValueError`. Fix: check them in `main` (rest and wait 0 or more, load above 0) and print one plain line; add a test.

6. [minor] `services/discovery/tests/test_night_batch.py`. The tests are good on the window, the load, the address, crashes and the worker's own cap (fake clock, fake transport, no network). Gaps: nothing tests that a tick can get the lock at its cron times (finding 1); the known double cap (finding 2) is not pinned by any test, not even a marked expected failure; no test for an error outside `flush` (finding 3) or a time-zone mismatch (finding 4); every test runs on SQLite (no Postgres variant, as the hand-over says). Fix: add the tests named in findings 1-5.

7. [low] `.handover/pbp31-build.md`. The hand-over pastes the tests but says nothing about lint. The package has no Python lint set up (no ruff, flake8 or mypy in `pyproject.toml`), so there was nothing to run, but the hand-over should say so in one line.

## Checked and found in order

- Window: 22:00 to 06:00 across midnight in the city's `server_timezone`; a page starts only if it ends strictly before 06:00; a run started outside the window sends nothing. Matches the plan row.
- Load: read before every page, inside `refusal()`, after the lock is taken; unreadable, NaN, negative, bool and text count as high; the worker waits, without the lock, and stops with the window.
- One at a time: each `flush` is allowed one page (`allowed`); the lock is the tick's own file (`var/tick-<city>.lock`, the same name as `cli.py:287`); no other caller of `Extractor.flush` exists outside the lock.
- Nothing read twice: the row is marked `submitted` with a `local-` id and committed before the send; a page cut off by a crash is set `failed` by the next flush and never sent again; an unanswered page goes back to `pending` and keeps its place under the cap (pex16's rule).
- Address: `this_machine_only` refuses any host but 127.0.0.1, ::1 and `localhost`, even one in `own_hosts`, and `is_free_own_server` is asked too, before every page, whatever `zero_spend` says. No company budget is built; cost stays 0 whatever the server reports.
- Rules: no secrets, no personal data (made-up page texts and a `made-up.example` host), no hard-coded paths outside the package, no workflow changes, nothing installed or scheduled.

## Tests run

- `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py`: `83 passed in 1.09s`.
- `python -m py_compile` on both changed files: no errors.
- Not run: `pnpm install` and `pnpm --filter <package> typecheck`. `services/discovery` is a Python package with no `package.json`, so it is not a pnpm workspace package and has no typecheck or lint script. The full discovery suite was not run (the brief says only the diff's tests). No Postgres run: there is no database in this session, and the new test file has no Postgres variant.
- Throwaway reproduction checks for findings 1-5 (outside the repo): `6 passed in 0.58s`.

Tests: pass
Verdict: fix needed
