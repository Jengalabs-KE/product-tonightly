Check: 1
Fixed: 1
Still open: 0
Tests: pass

# pbp31 night batch runner: targeted check 1 (after round 2)

Checked: `git diff 9f232a1f..34f3e64a` on `oracle/pbp31` (fix commit 5e3e301): `budget.py`, `night_batch.py`,
`schedule.py` under `services/discovery/src/discovery/`, and `services/discovery/tests/test_night_batch.py`. Read with
`extract.py` (`_send_local`, the `counted` set) and `schedule.py` (`ScheduleConfig.from_city`, `night_of`,
`window_bounds`). Only the round 2 finding this check was given is judged. Round 2 minors 2 and 3 were outside the fix
brief, were not touched, and are not re-judged here.

## Findings

- Round 2 finding 1 [major] (`schedule.py:362-364`, `since` in `Scheduler._flush_model`; the worker counting from its
  own 22:00): **fixed**.
  - Evidence, code: one helper, `night_count_start` (`budget.py:254-268`), used by both sides. The tick
    (`schedule.py:362`) counts from `min(window start, 22:00 that day)`, or 22:00 the day before when the window
    starts before 06:00. `window_bounds` returns the window's nominal start (not "now"), so a tick at 01:30 in a
    20:00-06:00 window still counts from 20:00. The worker (`night_batch.py:259-260`) counts from 22:00, or from the
    tick window's start when that starts at or after 06:00 and before 22:00 on the same day. `from_city` passes the
    city's tick window start (`night_batch.py:204-206`); a worker built directly without it keeps the old 22:00 count.
  - Evidence, the round 2 probes re-run on the fix (real `Scheduler._flush_model`, cap 3, a full previous night):
    20:00-06:00 window, a tick at 20:30 sends 3, the worker at 22:20 sends 0, a tick at 01:30 sends 0. 10:00-14:00
    window, a tick at 10:30 sends 3, the worker at 22:20 sends 0. These are the repo's two new tests and they pass.
  - Evidence, the new tests now fail on counts with the old rule put back (the fix hand-over could show this only
    through a TypeError): with the round 2 tick rule patched back into `schedule`, a tick at 20:30 (20:00 window) and at
    10:30 (10:00 window) sends 0; with the worker rule patched back to "its own 22:00", the worker at 22:20 sends 3
    after the tick's 3 (the double cap).
  - Evidence, the helper over more windows (throwaway probes): the tick side and the worker side give the same count
    start for the same night for tick window starts 00:00, 05:59, 06:00, 10:00, 20:00, 22:00 and 23:00. Through the real
    `_flush_model` and the worker, cap 3, a full previous night: windows 05:00-12:00, 06:00-14:00, 12:00-23:00,
    23:00-07:00 and 21:00-02:00 each give tick + worker = 3 for one night, and the next night gets 3 again.
  - Evidence, the `from_city` wiring (the repo tests build `NightBatch` directly): `from_city` gives
    `tick_window_start` 20:00, 10:00 and 00:00 for those city windows, and a `from_city` worker at 22:20 after a 20:30
    tick that sent 3 refuses with "nightly page cap of 3 reached".

## Breaks nothing (checked)

- The default city file (tick window 00:00-06:00): both sides still count from 22:00 the evening before, as in round
  2; the round 2 cap tests still pass unchanged.
- No other caller of `night_count_start`; `local_reader_budget` is unchanged; `tick_wait`, the lock, the load check,
  the one-page rule and the loopback check are untouched.
- No secrets, personal data, hard-coded paths or workflow changes in the diff; the fix commits carry no AI credit.

## Notes (not blockers, not majors; no fix asked by this check)

- [nit] `extract.py:642-646` with `night_batch.py:259-260`. `_send_local` decides which put-back pages "already hold a
  place" from `budget.window[0]` (the worker's 22:00), while the worker's `sent` now counts from the tick window's start
  when that is earlier (20:00, 10:00). A page the tick sent at 20:30 and got no answer for counts in `sent` and, when
  the worker sends it again, takes one more place. This can only send fewer pages than the cap, never more. The same
  gap already existed for the 00:00 window (count from 22:00, `counted` from 00:00).
- [nit] Test gap: the two new tests build `NightBatch` directly with `tick_window_start`; no repo test runs `from_city`
  with a tick window other than 00:00. Probes show the wiring works.
- [note] With a daytime tick window (for example 10:00-14:00) the worker that night counts the tick's daytime pages:
  one cap per tick window plus the following night, not one per night for each. This goes a little past round 2's
  suggested "evening of the same night" rule, but both sides agree on where each count starts, so no page is counted
  twice or missed. It is a product choice for Nilay if daytime windows are ever used; the shipped city file does not.

## Tests run

- `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`:
  `188 passed, 10 skipped in 5.24s` (the skips are database tests that need Postgres; none in this session).
- Throwaway probes (outside the repo, not committed): 27 passed, covering the old-rule failures, the helper table, the
  `from_city` wiring and the five extra windows above.
- Typecheck and lint: none set up for this package (no mypy, pyright or ruff config in `services/discovery/pyproject.toml`).
