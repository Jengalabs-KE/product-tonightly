# Hand-over: ps22 rev2 (review round 2)

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/ps22-rev2-a1-7559u1

Report: `.review/ps22-r2.md`. Verdict: fix needed (0 blockers, 1 major, 2 low). Tests: pass.

## What I found

- Round 1 major: **fixed** for its named cases. Probed with the real `scoreTrending`: saves doubled with Takes flat gives lift 1.825 (was 1.00), Trending; saves-only history with doubled saves and 2 Takes gives 2.012 (was 0.235), above a flat place at 1.00, Trending. Flat stays 1.00.
- New major (finding 1): with the share cap gone from the lift, one Plan now owns the score. One Plan of 8 + 1 save at a quiet place gives lift 2.444, #1 in Trending, above a place that truly doubled (1.912); before the fix 0.80, Reliable. It also makes round 1 findings 4 and 6 worse. Suggested fix: bound the Plan kind in the lift (best: per-Plan counts from the database), with tests.
- Two low wording items (a stale test comment, an option comment).
- Red first: the two new tests fail on the old capped function; checked.

## Tests run

- `pnpm install --frozen-lockfile` (exit 1 on ignored build scripts, expected).
- ranking vitest `test/trending.test.ts test/trendingJob.test.ts`: 77 passed.
- Same with the old `trending.ts`: 6 failed (red-first check), file restored.
- ranking typecheck (after building fixtures and geo) and lint: pass.
- Owed to the server gate: pgTAP `ps22_001_trend_signals_test.sql` and ranking database tests (no SQL changed in the fix).

## Founder said

(nothing)
