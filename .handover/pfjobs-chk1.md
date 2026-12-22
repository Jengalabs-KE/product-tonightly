# Hand-over: pfjobs-chk1

Status: finished
Run: pfjobs-chk1-a1
Model: Opus 5.6, effort high (as the brief sets it)
Branch: oracle/pfjobs-chk1-a1 (committed, not pushed)

## Result

**Minors only. The major of round 2 is closed.** When the only failing source is switched off, the next tick in the night window is good: one FAIL, one RECOVERED, and a later failure alerts again. The old code, replayed the same way, stays failed.

Three new findings, none of which needs to hold up the source jobs. Full report: `.review/pfjobs-c1.md`.

1. Minor: a source switched off in the day clears only at midnight.
2. Low, new with the fix: a run by hand for an earlier night can close tonight's alert too early.
3. Low, older than the fix: a good run of a later source closes the alert although another source was given up; it opens again at 06:00.

## Done

- 13 cases replayed through the real job runner, scheduler, database and alert book, on the fixed code and on the code before it.
- `tests/test_schedule.py`: 16 passed. `tests/test_cli.py`: 33 passed. Nothing skipped.
- No code changed. Staging not touched.

## Differences from the brief

- The end commit `c44c230144` does not exist. I checked `c44c230147`, the fix2 merge and the head of this branch.
- `fastsetup db create` refuses this project ("needs no test database"). I built a private database on the local dev Postgres with `apps/api/scripts/test-db.sh` and copied it for the replays. All of them are dropped.

## Left

Round 2's findings 2 to 8 are still open and were not checked again.

## Founder said

(nothing)
