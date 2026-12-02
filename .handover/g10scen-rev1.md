# Hand-over: g10scen rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/g10scen-rev1-a1-a3kgwi (cloud). Reviewed `oracle/g10scen` at 1bb8005 against `main` at 59b2c21.
Report: `.review/g10scen-r1.md`. Verdict: fix needed (0 blockers, 1 major, 7 minors, 2 lows). Tests: pass.

## What I reviewed
- The diff `59b2c21...oracle/g10scen`: packages/fixtures (scenario fixtures and their test), tests/scenarios (harness, the 45 SC tests, the catalogue test, README), and `.handover/g10scen-suite.md`.
- Each SC test against its row in plan/12 section 4, against plan/12 1.3 to 1.9, 2.3 and 2.5, and against the G0 spec in docs/product/04.
- No product code changed: only `.handover/`, `packages/fixtures/` and `tests/scenarios/`. No secrets, real personal data or hard-coded paths. `main` is untouched.

## Was round 1 earned (decision 144 (6))
- Brief "Done when": the g10scen brief is not in this repo (it lives with the orchestrator), so I could not read it. I checked against the builder's quoted brief items and plan/12 7.2 instead. I did not count this as a finding.
- Tests and lint: the builder pasted results for the scenario suite, the fixtures tests, the tests unit tests, tsc and eslint on the changed files. They did not run the lean turbo check over the packages that depend on fixtures. I ran those checks myself (below), and they pass.
- Self-check and known limits: present.

## Checks I ran (all on the branch as it is)
- `pnpm vitest run tests/scenarios`: 5 files passed; 141 tests passed, 45 todo.
- fixtures: lint, typecheck and test all exit 0 (37 tests passed).
- tests package: lint, typecheck and test all exit 0 (23 tests passed).
- huddle-engine: lint, typecheck and test all exit 0 (174 tests passed).
- `tsc -p tests/scenarios/tsconfig.json`: exit 0. `eslint tests/scenarios packages/fixtures`: exit 0.
- The packages that depend on fixtures, after building their dependencies: ranking, web, mobile, admin and notify typecheck all exit 0. Ranking tests: 85 passed. Notify tests: 134 passed.
- `pnpm turbo run lint typecheck test --filter='...[59b2c21]'` could not run in this container: turbo cannot start its tasks here ("Exec format error"). That is why I ran each package by hand.
- `pnpm install --frozen-lockfile` exits 1 only on the ignored build scripts (esbuild, sharp). The packages linked.
- A temporary probe (deleted, never committed) confirmed the engine output behind finding 2: rows 20, 19 and 6.
- No CI was run (rule 11).

## Main points
- Major: no `pnpm test`, `pnpm check`, CI or turbo task runs `tests/scenarios`, so the G10 gate is never checked automatically. The fix needs `tests/vitest.config.ts` and `tests/tsconfig.json`, which are outside the suite part's files.
- For rows 20, 19 and 6, the engine's output differs from the row, and the SC tests pass without checking it.
- The walk oracle has gaps: the active attempt stays set after a swap or re-pick from `booking`, T23 needs no hold, and timer values are not checked.

## Founder said
(nothing)
