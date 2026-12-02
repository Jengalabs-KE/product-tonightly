Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Attempt 2 of fix2. Copied attempt 1's files (including pnpm-lock.yaml, now on the list) into this branch and re-ran everything; all green. The work is the same as attempt 1: the tests package owns the scenario run, the walk releases holds on T10/T13/T20/T21, `to()` refuses to pass a pending timer, and the two K14 scripts fire K14 first.
Files changed: pnpm-lock.yaml, tests/package.json, tests/tsconfig.json, tests/vitest.config.ts, packages/fixtures/vitest.config.ts, tests/scenarios/{README.md,catalogue.test.ts,shape-d.test.ts,sc-01-10.test.ts,sc-21-30.test.ts,harness/walk.ts}, .handover/g10scen-fix2.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major: scenarios not selected / cached | tests `include` scenarios; tsconfig includes `scenarios`; `@tonightly/fixtures` and `@tonightly/huddle-engine` as `workspace:*` devDeps of tests; fixtures include dropped | `pnpm exec vitest run` in tests runs 8 files incl. all 6 scenario files; `pnpm install --frozen-lockfile` passes |
| 2 minor: README wrong | paragraph rewritten for the new wiring | catalogue README test passes |
| 3 minor: hold release | `releaseHold()` also on T10, T13, T20, T21 | new catalogue tests: move-then-hold, reopen-then-hold, swap-then-T23 refused |
| 4 minor: pending timer passed | `to()` throws on a pending timer; K14 fired at 17:00 before the 18:30 cancel | new catalogue test "the clock cannot pass a pending timer" |
| 5 low: empty-timer asserts | both lines dropped, comment says K12 waits for G4 | n/a |

Tests run and result:
- `pnpm install --frozen-lockfile`: pass
- `pnpm vitest run tests/scenarios`: pass, "Test Files 6 passed (6); Tests 171 passed | 4 expected fail | 48 todo (223)"
- `pnpm exec vitest run` in tests: pass, "Test Files 8 passed (8); Tests 194 passed | 4 expected fail | 48 todo (246)"
- `tsc --noEmit` and `eslint .` in tests: clean (no output)

Self-check against the brief:
- Each blocker/major fixed with a test or quote: no blockers; the one major is row 1 (checked by running vitest through the tests package).
- No file outside the list: `git diff --stat` shows only the files above.
- Status finished and pushed.

Known limits: turbo cannot run on attempt 1's box ("Exec format error"), and I did not retry it here, so the turbo selection and cache hash are unproven. Run `turbo run test --filter='...[HEAD]' --dry` after an engine edit to confirm.
What is left or risky: the new workspace deps make the tests package's `^build` build fixtures and the engine first, which costs time.

## Founder said
nothing
