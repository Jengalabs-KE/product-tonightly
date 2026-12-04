# Hand-over: pbp31 rev2 (review round 2)

Status: finished

Model: opus (Opus 5.5), effort: high.

Base: oracle/pbp31 at f10ba12b. Report: `.review/pbp31-r2.md`.

## Result

- Findings: 3 (blockers 0, majors 1, minors 2). Verdict: fix needed. Tests: pass.
- Round 1 major 1 (worker held the tick's lock): fixed, as long as the tick reaches the lock within 60 s of its cron
  minute (minor 2 covers a slower tick).
- Round 1 major 2 (two nightly caps): fixed for the shipped 00:00-06:00 tick window and any window starting between
  22:00 and 06:00. Not fixed for a tick window starting between 06:00 and 22:00 (new major 1: the tick counts the whole
  previous night and sends nothing; the double cap is still there in the other direction).

## What ran

- `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`:
  `186 passed, 10 skipped in 5.26s`. The 10 skipped need Postgres (not run).
- Throwaway probes outside the repo (not committed): findings 1 and 2 reproduced; the fix's new tests fail with the fix
  switched off.
- Not run: the full suite, lint, typecheck (none set up), no Postgres.

## Founder said

nothing
