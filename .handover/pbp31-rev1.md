# Hand-over: pbp31 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pbp31-rev1-a1-yrevfk (from oracle/pbp31 at 6fd1a9a4)
Report: `.review/pbp31-r1.md`

## Result

7 findings: 0 blockers, 2 majors, 4 minors, 1 low. Verdict: fix needed.

1. major: the worker holds the tick's lock for most of each minute, so most 15-minute ticks find it taken and skip their work (the night crawl from 00:00), and after an hour the tick raises a false `tick_gap` alert and exits 2.
2. major: the nightly page cap is not one cap: the tick counts from 00:00 and does not see the worker's 22:00-24:00 pages, so up to twice the cap can go. The fix needs `budget.py` or `schedule.py` in the next round's file list.
3-6. minor: errors outside `flush` crash the worker; mixed time-zone offsets break the cap count on SQLite; bad command-line values crash with a traceback; missing tests for the above.
7. low: the build hand-over does not say that the package has no lint.

## What ran

- `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py`: `83 passed in 1.09s`.
- `python -m py_compile` on the two changed files: no errors.
- Throwaway reproduction checks for findings 1-5, in the session's scratch folder, not committed: `6 passed in 0.58s`.
- Not run: `pnpm install` and a pnpm typecheck (`services/discovery` is Python with no `package.json`, so there is no pnpm package to check); the full suite (the brief says diff tests only); Postgres tests (no database here).

## Founder said

(nothing)
