Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: the worker no longer starts a page that could still run at the next tick slot (:00 :15 :30 :45) or in the minute after it, so the lock is free at every slot (`tick_wait` in `night_batch.py`, new step kind `tick`).
Major 2: the tick now counts its local pages from 22:00 of the evening before its window (`since` on `local_reader_budget`, set in `Scheduler._flush_model`), so worker and tick share one nightly cap.
Each major has a test written first (seen to fail), then the fix.
Files changed:
- services/discovery/src/discovery/night_batch.py
- services/discovery/src/discovery/budget.py (wiring)
- services/discovery/src/discovery/schedule.py (wiring)
- services/discovery/tests/test_night_batch.py
- .handover/pbp31-fix1.md
- no migration
Wiring files touched: budget.py (`since` argument on `local_reader_budget`, major 2); schedule.py (`_flush_model` computes `since`, major 2)
Tests run and result:
- `uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`: pass, `186 passed, 10 skipped in 5.34s`
- `uv run --directory services/discovery pytest`: pass, `544 passed, 82 skipped` (build had 537 passed, 82 skipped; 7 new tests)
- The package has no lint or typecheck set up (no ruff, flake8 or mypy).
- Seen to fail first: the cap test returned `submitted == 3` after midnight before the fix; both whole-night tests failed with the yield rule switched off.
Self-check against the brief:
- Whole night, 60 s and 240 s pages, 400 waiting, lock free at every :00 :15 :30 :45, pages still sent: `test_a_whole_night_leaves_the_lock_free_at_every_tick_time` (both page times; asserts no page interval covers a slot, so no tick finds a held lock and `gap_check` has nothing to fire on; asserts at least 150 / 60 pages sent).
- Window, load, loopback, one-at-a-time, restart rules as before: the existing tests in `tests/test_night_batch.py` pass. Changed only where the yield rule changes a timing: `EVENING` moved from 22:30 to 22:32 (22:30 is a tick slot); window cases 22:00 and 00:00 became 22:01 and 00:01; the zone test sends at 19:02 UTC instead of 19:00 (22:02, not 22:00 Nairobi); `test_a_run_stops_when_the_window_closes` expects 196 pages (was 210); `test_the_worker_rests_after_each_page...` expects 2 extra tick waits and over 30 minutes.
- Cap used by the worker before midnight stops a 00:30 tick: `test_the_cap_used_by_the_worker_before_midnight_stops_a_tick_after_midnight` (real `Scheduler._flush_model`).
- Tick alone gets its full cap, a new night starts a new count: `test_the_tick_alone_gets_the_full_cap_and_a_new_night_starts_a_new_count`.
- Whole discovery run passes: see counts above.
Known limits:
- The worst case of a page is the reader's page time limit (`timeout`, up to 300 s), not the real page time, so a slow limit costs the worker pages even if real pages are fast.
- The tick slots are fixed at every 15 minutes in the city's clock (assumes cron `*/15` as in `cli.py`); a different cron line needs `TICK_EVERY_MINUTES` changed.
- A tick that takes longer than the worker's wait still makes the worker meet a held lock; that is handled as before (waits).
- Minors 3 to 6 and the low (7) of the review are left as they are, as asked. SQLite string comparison of `updated_at` (finding 4) is unchanged.
- No Postgres run (no database here).
What is left or risky: nothing beyond the limits above.

## Founder said
nothing
