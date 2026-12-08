# Hand-over: ps114 rev1 (review round 1)

Status: finished
Model: opus (claude-opus-5-5), effort: high

## Founder said

(nothing)

## What I did

Reviewed `oracle/ps114` (head 6fbfa9c) against `cee1bae`, read `.handover/ps114-build.md`, ran the targeted tests and probed the new code with made-up Asks, numbers and names. The report is `.review/ps114-r1.md`.

Result: 12 findings, 0 blockers, 3 majors. Verdict: fix needed. Tests: pass.

The three majors are all wrong confident reads, where the model is now skipped and nothing corrects the rules:
1. Negations read as the opposite ("no sushi", "not sushi tonight", "dont want sushi", "si pizza", "pizza place not in westlands").
2. A budget with no "ksh" or "each" cue is dropped ("pizza up to 2000", "pizza max 2000", "sushi within 1500").
3. A Swahili diet limit is dropped ("bila nyama pizza"; also "pizza no pork").

## Tests run (in a worktree of origin/oracle/ps114)

`pnpm install --frozen-lockfile` installed every package but exited 1 on ignored build scripts (esbuild, sharp); the tests ran fine after it.

- `pnpm --filter @tonightly/agents exec vitest run test/pii.test.ts test/no-personal-data.test.ts test/rules-first.test.ts test/call-cap.test.ts test/finder/explore-finder.test.ts test/finder/level1.test.ts test/go-live.test.ts test/rules-share.test.ts`
  `Test Files  8 passed (8)` / `Tests  273 passed (273)`
- `pnpm --filter @tonightly/agents eval:suites`
  `Test Files  1 passed (1)` / `Tests  6 passed (6)`
- `pnpm --filter @tonightly/agents typecheck`: `tsc --noEmit`, no errors.
- `pnpm --filter @tonightly/agents lint`: `eslint .`, no errors.
- API ask tests (`npx vitest run --config src/modules/ask/vitest.config.ts` in apps/api): NOT run. This container has the psql client but no Docker daemon, so there is no Postgres for `test/global-setup.ts`. Report finding 10 asks for them to be run on the server.

Each run was wrapped in `timeout 900`. My probe test files lived only in the scratch worktree and were not committed.

## Changes because of the founder

None. He did not write in this session.
