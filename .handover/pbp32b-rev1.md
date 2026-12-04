# Hand-over: pbp32b rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/pbp32b-rev1-a1-9mukcy, from oracle/pbp32b at 0aae4ca1

## Result

Report: `.review/pbp32b-r1.md`. 6 findings: 0 blockers, 1 major, 3 minors, 2 lows. Verdict: fix needed.

- Major 1: the jump hold holds nothing when an item's score 24 hours before is 0 or missing. That is the
  usual jump (a new item, or one below the list), so once `pbp33` stores the flag and `pbp133` turns the
  score rule on, such an item would be published automatically. The fix is small. Whether every new item is
  held may be Nilay's call (decision 22).
- Minor 2: grace is only a helper nothing calls. The `pbp33` row does not name grace, the jump hold or the
  three new settings, so they could be dropped.
- Minors 3 and 4: a share setting below 0.5 is not enforced; no test for a jump on an already published item.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok.
- Built `@tonightly/geo` and `@tonightly/fixtures`.
- ranking `test/trending.test.ts` + `test/trendingJob.test.ts`: `Tests  54 passed (54)`.
- analytics `test/plan.test.ts`: `Tests  12 passed (12)`.
- `pnpm --filter @tonightly/ranking typecheck` and `pnpm --filter @tonightly/analytics typecheck`: pass.
- Not run: `packages/ranking/test/db/trending.test.ts` and `packages/ranking/sql-tests/*` (no Postgres or
  Docker here). I checked the database test's expected orders by hand against the new cap. They should still
  hold, but run the tests on the server before merge.
- `git merge-tree` of oracle/pbp32b with current main (e5260c04): clean.

No code changed. This part wrote only the report and this hand-over.

## Founder said

Nothing.
