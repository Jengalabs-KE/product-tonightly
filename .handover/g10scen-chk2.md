# Hand-over: g10scen-chk2 (targeted check after round 2)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/g10scen-chk2-a1-lqvdoh
Report: .review/g10scen-c2.md

What I did: I read only the fix diff since round 2 was collected (09ee2b3..1af1db2) and its tests. Round 2 had one major and no blockers. The major is fixed: scenario wiring under the tests package. I proved it with turbo on this box (the fix builder could not run turbo). An engine, fixtures or scenario edit now selects the tests package and changes its cache hash. Round 2's failing probe now fails the run instead of replaying a cached pass.

Result: Fixed 1, Still open 0, Tests pass.

Checks run: `vitest run` in tests (8 files, 194 passed, 4 expected fail, 48 todo); `turbo run test --filter=@tonightly/tests` (3 of 3 tasks); turbo dry-run selection and hash probes, plus real cache-miss probes for engine, fixtures and scenario edits; `vitest run` in fixtures (37 passed); `tsc --noEmit` for tests and scenarios; `eslint .` in tests. All clean.

Known limits: on this cloud box, `pnpm exec turbo` fails with "Exec format error", because pnpm 12's managed binary is a placeholder file. Running node_modules/.bin/turbo directly, with npm_execpath and PNPM_HOME unset, works. I could not run the database tests (no Docker here), but this fix touches none.

Left: one new doc-only minor for OPEN-ITEMS.md. Two code comments still say the workspace dependency comes later: tests/scenarios/harness/engine.ts:2-4 and tests/vitest.config.ts:4-5.

## Founder said
(nothing)
