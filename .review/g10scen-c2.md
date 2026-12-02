Check: 2
Fixed: 1
Still open: 0
1. [fixed] 1 tests/vitest.config.ts:13, tests/package.json:20 The tests package now runs the scenarios (include "scenarios/**/*.test.ts", tsconfig includes "scenarios"). It has @tonightly/fixtures and @tonightly/huddle-engine as workspace:* devDependencies, and the fixtures config no longer includes them. I proved both halves of round 2's finding with turbo on the branch:
   (a) Selection: a one-line edit to packages/huddle-engine/src/v2/index.ts, then `turbo run test --filter='...[HEAD]' --dry`, selects api, huddle-engine, mobile and tests. A scenario edit selects tests. A fixtures edit selects tests as well as fixtures' other dependents.
   (b) Cache: tests#test hash fc91fc0e64ea2ed3 when clean. It becomes 93109bcd21e1d341 after an engine edit, 33974dbe69a8a26c after a fixtures edit and 3a2899192b322eb4 after a scenario edit. A real run after the edit is a cache miss each time.
   Round 2's own probe now fails: I cached a pass, added `it("probe", () => expect(1).toBe(2))` to sc-01-10 and ran `turbo run test --filter=@tonightly/tests`. It reported "cache miss, executing" and "1 failed | 194 passed", and the lean `...[HEAD]` run failed the same way. The fix builder could not run turbo; this closes that known limit.
Tests: pass

Notes (not findings)
- Checks run on the branch at 1af1db2 (cloud box, Node 22, pnpm 12.23.0):
  - `pnpm install --frozen-lockfile`: lockfile accepted. pnpm 12 then exits non-zero only because the esbuild and sharp build scripts are not approved; every package installed.
  - `vitest run` in tests: 8 files passed; 194 passed, 4 expected fail, 48 todo.
  - `turbo run test --filter=@tonightly/tests`: 3 of 3 tasks passed (fixtures build, engine build, tests test).
  - `vitest run` in packages/fixtures: 2 files, 37 passed (the scenarios no longer run twice).
  - `tsc --noEmit` for tests and for tests/scenarios: clean. `eslint .` in tests: clean.
- Running turbo on this cloud box: through `pnpm exec`, turbo spawns the pnpm 12 managed binary under ~/.local/share/pnpm/.tools. That file is a text placeholder, so the spawn fails with "Exec format error". The same error stopped the fix builder. Running `node_modules/.bin/turbo` with npm_execpath and PNPM_HOME unset and /opt/node22/bin first on PATH works. This is the box, not the branch.
- Round 2's minors and its low are also handled, each with a test or a dropped line: the README rewrite, the hold release on T10, T13, T20 and T21 with three new walk tests, `to()` refusing to pass a pending timer with the K14 scripts firing it first, and the empty-timer checks dropped.
- One new minor (doc only): tests/scenarios/harness/engine.ts:2-4 still says the tests package "has no workspace dependency on it yet". tests/vitest.config.ts:4-5 still says the fixtures dependency comes later. Both are out of date now. Leave this for OPEN-ITEMS.md; it does not start a round.
- No product code changed: from main the branch touches only tests/, packages/fixtures (scenario fixtures and the test config), pnpm-lock.yaml, .handover and .review.
