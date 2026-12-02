Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Moved the scenario run to the tests package (fixtures and huddle-engine as workspace deps) so engine, fixtures and scenario edits select it and enter its turbo hash. Walk now releases holds on T10/T13/T20/T21 and refuses a clock move past a pending timer; K14 scripts fire K14 first.
Files changed: tests/vitest.config.ts, tests/tsconfig.json, tests/package.json, packages/fixtures/vitest.config.ts, tests/scenarios/{README.md,catalogue.test.ts,shape-d.test.ts,sc-01-10.test.ts,sc-21-30.test.ts,harness/walk.ts}, pnpm-lock.yaml (6 lines, outside the list: unavoidable, `--frozen-lockfile` fails without it after the two new workspace devDependencies)

| Finding | Change | Test |
| --- | --- | --- |
| 1 major: scenarios not selected / cached | tests include `scenarios/**`; tsconfig includes `scenarios`; tests devDeps `@tonightly/fixtures`, `@tonightly/huddle-engine` (workspace:*); fixtures include dropped | `pnpm exec vitest run` in tests runs 8 files incl. all 6 scenario files; `pnpm-lock.yaml` regenerated |
| 2 minor: README wrong | paragraph rewritten for the new wiring | catalogue test on README still passes |
| 3 minor: hold release | `releaseHold()` also on T10, T13, T20, T21 | 4 new catalogue tests: move-then-hold, reopen-then-hold, swap/re-pick-then-T23 refused, register freed by move |
| 4 minor: pending timer passed | `to()` throws "cannot pass pending timers"; sc-01-10 and shape-d fire K14 at 17:00 before the 18:30 cancel | new catalogue test "the clock cannot pass a pending timer"; both K14 scripts passed only after the fix (failed before) |
| 5 low: empty-timer asserts | both `expect(w.pendingTimers()).toEqual([])` lines dropped; comment says K12 waits for G4 | n/a |

Tests run and result:
- `pnpm install --frozen-lockfile`: pass (after lockfile update)
- `pnpm vitest run tests/scenarios`: pass, "Test Files 6 passed (6); Tests 171 passed | 4 expected fail | 48 todo (223)"
- `pnpm exec vitest run` in tests: pass, "Test Files 8 passed (8); Tests 194 passed | 4 expected fail | 48 todo (246)"
- `pnpm exec vitest run` in packages/fixtures: pass, "Test Files 2 passed; Tests 37 passed"
- `tsc --noEmit` in tests and in fixtures: clean; `eslint .` in tests: clean

Self-check against the brief:
- Each blocker/major has a fix and test: no blockers; the one major is the table row 1 (wiring checked by running vitest through the tests package, which now picks up the scenarios).
- No file outside the list: only pnpm-lock.yaml (see above).
- Status finished and pushed.

Known limits: turbo's binary cannot run on this box ("Exec format error"), so I could not run `turbo run test --filter` or `--dry` to confirm the selection and cache hash. It follows from the dependency graph (workspace deps) but is unproven here; the reviewer or the server should run `turbo run test --filter='...[HEAD]' --dry` after an engine edit. The tests package has no `dependsOn ^build` problem seen in turbo.json, but the new deps make `^build` of the engine and fixtures run before tests there.
What is left or risky: the `^build` dependency now builds fixtures and the engine before the tests package runs (test task `dependsOn: ^build`); the tests import by path, so the builds are not needed but cost time.

## Founder said
nothing
