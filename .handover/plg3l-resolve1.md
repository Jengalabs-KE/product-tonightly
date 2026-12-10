Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: resolved the three conflicts in loop.ts (commit 06bc0dfe); fixed the faulty fixture in plans-list.test.ts as the orchestrator asked (test only, no app code).
typecheck, lint and plans-list (19 of 19) pass after the fix.
Files changed: apps/api/src/modules/plans/loop.ts, apps/api/test/contract/plans-list.test.ts, .handover/plg3l-resolve1.md
Wiring files touched: none
File list: apps/api/test/**/plans-list.test.ts added by the orchestrator's instruction.

Final results, after the test fix:
- `pnpm --filter @tonightly/api typecheck`: pass (exit 0)
- `pnpm --filter @tonightly/api lint`: pass (exit 0)
- `vitest run test/contract/plans-list.test.ts`: `Test Files  1 passed (1)`, `Tests  19 passed (19)`
- The whole suite was not rerun after the fix (the orchestrator asked for plans-list only). Its last run, below, was red only on the 2 tests now fixed, and plans-lifecycle passed.
- Self-check: every "Done when" line is now met. "Only the organiser gets limitHiding" and the 9 database tests are proven by the 19 of 19 run; the whole-suite run is the one below.

What is left or risky:
- The contract (`PlanLoop`, packages/contracts/src/plans.ts) names no `limitHiding` field, so the API drops it.
- In `loopView` the one parameter is the required `callerId`.
- A fresh worktree needs `pnpm install --frozen-lockfile` and a package build; nothing from either is committed.

## Earlier record, before the test fix

Tests run and result (test database tonightly_plg3l_test, built from 59 migrations):
- `pnpm --filter @tonightly/api typecheck`: pass (after installing dependencies and building the workspace packages)
- `pnpm --filter @tonightly/api lint`: pass
- `vitest run test/contract/plans-list.test.ts`: FAIL
  - `Test Files  1 failed (1)`
  - `Tests  2 failed | 17 passed (19)`
- `vitest run` (whole apps/api): FAIL, only the same 2 tests
  - `Test Files  1 failed | 49 passed (50)`
  - `Tests  2 failed | 541 passed | 15 expected fail (558)`
  - This includes plans-lifecycle.test.ts, which passed.
- Proof run, with a temporary one-line test edit that was then reverted and is NOT committed:
  - `Test Files  1 passed (1)`
  - `Tests  19 passed (19)`

The 2 failures:
- "one cap hiding 4 of 6 places asks that person privately and gives the organiser the count, not the name" (plans-list.test.ts:258)
- "adding a place asks the person whose cap now hides most of the list" (plans-list.test.ts:285)
- Error in both: `AssertionError: expected [] to have a length of 1 but got +0`
- Why not the resolution: `openPlan` (plans-list.test.ts:146) passes `priceMinor: opts.priceMinor ?? 150000` to `seedPlaces`. A given price applies to every place (helpers.ts:172), so all places cost the same and a 150,000 cap hides none. A probe confirmed all six cost 1,500. The tests expect prices rising from 150,000. The failing step is `askLimitChecks` (list.ts), which the resolution does not touch. The line came with our branch's commit f72d7f63, whose database tests had not been run.

Self-check against the brief:
- No conflict marker left: yes, the `git grep` prints nothing.
- Both imports stay, `loopView` returns `card` and `limitHiding`: yes, typecheck passes and plans-lifecycle passes.
- Only the organiser gets `limitHiding`: NOT proven on the committed test. Those assertions come after the failing line 258. They pass in the proof run.
- The 9 database tests have run: yes, none skipped; 7 pass, 2 fail.
- Whole apps/api vitest run: yes, counts above.
- Hand-over says finished: no, blocked.

Known limits: the proof run covered plans-list only, not the whole suite.

What is left or risky:
- Proposed fix, in apps/api/test/contract/plans-list.test.ts line 146:
  `const places = await seedPlaces(env, 12, { priceMinor: opts.priceMinor ?? 150000 });`
  becomes
  `const places = await seedPlaces(env, 12);`
  The `priceMinor` option of `openPlan` and its two uses (lines 240 and 278) then do nothing and should be removed too (the proof run left them in place).
- The contract (`PlanLoop`, packages/contracts/src/plans.ts) still names no `limitHiding`, so the API drops it. The TODO in loop.ts still says so.
- In `loopView` I made the one parameter the required `callerId`; the `viewerId !== undefined` check went with it.
- This fresh worktree needed `pnpm install --frozen-lockfile` and a package build. Nothing from either is committed.

Blocked on: a yes to apply the test fix above (the brief's step 4 says not to change code for failures the resolution did not cause).

## Founder said
nothing
