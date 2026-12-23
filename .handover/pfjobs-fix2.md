Status: finished
Model and effort I ran as: Sonnet 5.6, medium
What I did: Fixed finding 1 of `.review/pfjobs-r2.md`: `Scheduler._night` now resolves `night_failed:<city>` once no source is due and none failed three times this night.
Added four tests on the real alert book. Findings 2 to 8 are untouched.
Files changed:
- services/discovery/src/discovery/schedule.py
- services/discovery/tests/test_schedule.py
- .handover/pfjobs-fix2.md
Wiring files touched: none

Tests run and result:

Setup: `pnpm install`, `pnpm db:start`, `TEST_DB_NAME=tonightly_pfjobs_fix2 bash apps/api/scripts/test-db.sh`: "Built tonightly_pfjobs_fix2 from 125 migrations."
Docker was not running in this session, so I started `dockerd`. The first `pnpm db:start` failed ("network supabase_network_tonightly not found"); I created that network with the same localhost bind the script uses, and the second run passed.

New tests BEFORE the fix, in `services/discovery` with `DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pfjobs_fix2`:
`uv run pytest tests/test_schedule.py -k "failed_night or killed_tick" -q`: FAIL (2 failed, 2 passed)

    F..F                                                                     [100%]
    FAILED tests/test_schedule.py::test_a_failed_night_closes_once_its_only_source_is_switched_off
    FAILED tests/test_schedule.py::test_a_killed_tick_then_a_switch_off_does_not_stay_failed

The two that passed before the fix are the "keeps the alert open" cases. They guard against the fix closing too much.

The same command AFTER the fix: pass

    ....                                                                     [100%]

Full set, same database URL:
`uv run --python 3.12 pytest tests/test_schedule.py tests/test_cli.py tests/test_review_round1.py tests/test_extract_local.py -p no:warnings`: pass, nothing skipped

    210 passed in 38.33s

(The brief's command without `--python` picked Python 3.13 here and also gave 210 passed.)

Kit tests: not run (not part of this part's tests; os-core was not attached).

Self-check against the brief:
- Review input resolves `night_failed`: `test_a_failed_night_closes_once_its_only_source_is_switched_off`, failed before the fix, passes after.
- A later failure raises and notifies a new alert: same test, second half (a second row, open, with `notified_at` set).
- A source still to be retried keeps the alert open: `test_a_failed_night_stays_open_while_a_source_is_to_be_retried`.
- A source that failed three times this night keeps the alert open: `test_a_failed_night_stays_open_after_a_source_failed_three_times`.
- A killed tick followed by a switch-off does not stay failed: `test_a_killed_tick_then_a_switch_off_does_not_stay_failed`, failed before the fix, passes after.
- Hand-over says finished and is pushed: this file.

Known limits:
- The alert closes only at a tick inside the night window (00:00 to 06:00), as the brief expects.
- A killed tick followed by a switch-off: the tick that finds the interrupted run still reports `night_failed` (so it exits 3, one FAIL). The next tick is clean.
- A source that failed three times and is then switched off keeps the alert open for the rest of that night. It closes at the first window tick of the next night.
- The new tests make the run fail with a stand-in `run` that starts the sources and then raises. The scheduler, database and alert book are real. The CLI exit code and the job runner were not exercised by the new tests.

What is left or risky: nothing for finding 1. Findings 2 to 8 remain open, as the brief says (finding 3, a run that starts no source counting as good, is in the same method family and is unchanged).

## Founder said
nothing
