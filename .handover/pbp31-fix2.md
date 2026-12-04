Status: finished
Model and effort I ran as: sonnet, medium
What I did: One helper `night_count_start` (budget.py) gives the start of the night a window belongs to. `Scheduler._flush_model` uses it for the tick; the worker uses it with the tick window's start, passed from `from_city` (`tick_window_start`).
Two new tests go through the real `_flush_model`: 20:00-06:00 and 10:00-14:00 windows, cap 3, full previous night. The 20:00 test also checks the worker at 22:20 sends 0.
Files changed: services/discovery/src/discovery/budget.py, night_batch.py, schedule.py; services/discovery/tests/test_night_batch.py; .handover/pbp31-fix2.md
Wiring files touched: schedule.py, budget.py (as the brief allows)
Tests run and result: `uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`: pass. `188 passed, 10 skipped` (database tests skip without Postgres).
Self-check against the brief:
- 20:00-06:00, cap 3, full previous night, tick 20:30 sends 3: done (test_an_evening_tick_window_shares_one_cap_with_the_worker).
- Same night, worker at 22:20 sends 0: done (same test; a tick at 01:30 also sends 0).
- 10:00-14:00, tick 10:30 sends 3: done (test_a_daytime_tick_window_gets_the_full_cap_after_a_full_night; the worker at 22:20 then sends 0).
- Default 00:00-06:00, worker before midnight stops a 00:30 tick: still passes.
- Lock free at every tick slot: still passes.
- Hand-over pushed: see git log.
Known limits: The new tests were seen failing only through the missing `tick_window_start` argument (TypeError), not through wrong counts, because I wrote the argument into the shared test helper first. A tick window that starts at or after 22:00 counts from its own start only when that is earlier than 22:00 (the worker counts from 22:00 then, which is the same night). Rounds 2 minors (findings 2 and 3) not touched, as briefed.
What is left or risky: The `main` entry of the worker uses `from_city`, so it gets the tick window start; code that builds `NightBatch` directly must pass `tick_window_start` itself, or the worker counts from 22:00 as before.

## Founder said
nothing
