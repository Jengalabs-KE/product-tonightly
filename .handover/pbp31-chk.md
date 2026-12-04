# Hand-over: pbp31, targeted check 1 (attempt 1)

Status: finished
Model: opus, effort: high
Branch: claude/pbp31-chk-a1-nfwrnc, from oracle/pbp31 at 34f3e64.

What I did: one targeted check of the fix since round 2 (`git diff 9f232a1f..34f3e64a`). Report only, no code changed.
Result: round 2 finding 1 (major, two nightly caps for a tick window that starts between 06:00 and 22:00) is fixed.
Fixed 1, still open 0. Tests pass. Report: `.review/pbp31-c1.md`.
Evidence in short: the repo's new tests pass and fail on counts with the old rule put back; throwaway probes over seven
window starts and five more windows show the tick and the worker share one cap per night; the `from_city` wiring works.
Notes left for the orchestrator (no fix asked): two nits (put-back pages can take a second place, only ever sending
fewer pages; no repo test of `from_city` with a non-default window) and one product note (a daytime tick window shares
its cap with the following night's worker).
Not touched: round 2 minors 2 and 3 (outside the fix brief).
Tests run: `timeout 900 uv run --directory services/discovery pytest tests/test_night_batch.py tests/test_schedule.py tests/test_extract_local.py`:
188 passed, 10 skipped (database tests, no Postgres here). No typecheck is set up for this package.
Files changed: `.review/pbp31-c1.md` (new), `.handover/pbp31-chk.md` (new).

## Founder said

nothing
