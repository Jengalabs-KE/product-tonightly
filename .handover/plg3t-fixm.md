Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium

What I did: resolved both conflict blocks in handlers.ts keeping both sides (both imports, all four timer entries).
Built my own database from this tree (56 migrations), ran the named tests, typecheck and lint, then dropped it.
No other code changed.

Files changed: apps/api/src/worker/handlers.ts, .handover/plg3t-fixm.md

Wiring files touched: apps/api/src/worker/handlers.ts

Tests run and result (all in apps/api, through the heavy gate, 4 Dec 2026 about 04:50 to 04:56 EAT):

| command | test files passed/failed | tests passed/failed/skipped | result |
|---|---|---|---|
| `vitest run test/contract/plans test/contract/plan-rules.test.ts src/modules/ask/test` | 6/0 | 102/0/0 | green, but it ran NO ask tests (see Known limits) |
| `vitest run test/worker` | 2/0 | 24/0/0 | green |
| extra: `vitest run --config src/modules/ask/vitest.config.ts`, database reused after the two runs above | 1/2 | 40/8/0 | red (leftover data) |
| extra: the same command on a freshly rebuilt database | 3/0 | 48/0/0 | green |
| `pnpm run typecheck` | n/a | n/a | green (exit 0) |
| `pnpm run lint` | n/a | n/a | green (exit 0) |

Count lines, in the same order as the four vitest rows:
```
 Test Files  6 passed (6)
      Tests  102 passed (102)

 Test Files  2 passed (2)
      Tests  24 passed (24)

 Test Files  2 failed | 1 passed (3)
      Tests  8 failed | 40 passed (48)

 Test Files  3 passed (3)
      Tests  48 passed (48)
```

The 8 red tests on the reused database: six in `src/modules/ask/test/ask.test.ts` (answer order; breaker "tier S
tripped"; breaker "no model key"; "taken down after an answer was cached"; voice "upload link"; feedback "missing
becomes demand") and two in `level1-route.test.ts` (cards are hub records; model path). Errors were mostly
`expected 'no_results' to be 'options'`. All passed after a rebuild, with no code change.

Self-check against the brief:
- No conflict marker left: the step 2 `git grep` printed nothing.
- Both imports, four timer kinds, each with its handler: read in handlers.ts; `test/worker/worker.test.ts`,
  `plans-timers.test.ts`, `plans-repeat.test.ts` are in the green runs; typecheck green.
- Trending hourly job still registered: `test/worker/trending-job.test.ts` is in the green worker run.
- "Let Tilly pick" expectation from fix1 has now run: `plans-lifecycle.test.ts` is in the green 102.
- Plans, plan-rules, ask and worker tests pass: the two named commands are green; ask is green only through its own
  config on a fresh database.
- Hand-over holds the results table and says finished: this file.

Known limits:
- `apps/api/vitest.config.ts` includes only `test/**/*.test.ts`, so the brief's `src/modules/ask/test` argument
  selects nothing, without any warning. A plain `pnpm test` in apps/api skips these 48 tests for the same reason.
- The ask tests are not safe to run on a database other tests have already used.
- `pnpm install --frozen-lockfile` ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp) after adding the packages.
  I did not approve any build script; I ran pnpm with `--config.verify-deps-before-run=false`. Tests, typecheck and
  lint ran normally.

What is left or risky:
- Not changed (file outside my list): to run the ask tests with the rest, add `"src/modules/*/test/**/*.test.ts"` to
  `test.include` in `apps/api/vitest.config.ts`. The leftover-data failures would need checking first.

## Founder said
nothing
