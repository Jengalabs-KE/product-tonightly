Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Made the change attempt 1 proposed. `askEnv`/`rebuild` now take `noModelKey`; by default a made-up model host is switched on (the fixture model replaces it, nothing is called). Ask rules-route tests use `noModelKey: true`.
Files changed: apps/api/src/modules/ask/test/helpers.ts, apps/api/src/modules/ask/test/ask.test.ts (1 line: the "no model key at all" test rebuilds with noModelKey), apps/api/src/modules/ask/test/level1-route.test.ts (1 line), .handover/plask-fix3.md

## Findings (review round 2)
| Finding | Change | Test |
|---|---|---|
| 1 major: route skips askLevel1 | Code already on branch (fix2b). Test helpers now match it: model path only when a host is on | level1-route.test.ts: no key -> hub cards, 11th Ask says 10; host on -> model path |
| 2 major: DB suites and typecheck never run | Run on the server, all green (below) | outputs below |
| 3 major: "outside of town", "nje ya town" | Fixed earlier (c2 confirms) | services/agents 402 passed (attempt 1) |
| the 11 red ask.test.ts tests | helpers.ts default env switches a made-up host on | Ask suite 48/48 |

## Tests run and result (all through bin/heavy)
Set-up: `pnpm install --frozen-lockfile` (ends with the expected ERR_PNPM_IGNORED_BUILDS note), `pnpm turbo run build --filter=@tonightly/api^...` (2 successful). My first typecheck/test run in this folder failed only because the install had not linked services/agents deps (zod); after install: clean.

Ask suite: `env TEST_DB_NAME=tonightly_plask3 pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`
```
 Test Files  3 passed (3)
      Tests  48 passed (48)
```
API typecheck, `pnpm --filter @tonightly/api typecheck`: exit 0 (`$ tsc --noEmit`, no errors).
API lint, `pnpm --filter @tonightly/api lint`: exit 0 (`$ eslint .`, no output).
API suite, `env TEST_DB_NAME=tonightly_plask3_api TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_plask3_api pnpm --filter @tonightly/api test`:
```
 Test Files  19 passed (19)
      Tests  198 passed (198)
```
services/agents: not changed by me; 402 passed in attempt 1.

## Self-check against the brief
- Each blocker and major has a fix and a test: yes, table above; Ask suite was 11 red, now 48/48.
- No file outside the list changed: `git status` shows only the three test files and this hand-over (all on the list).
- Status finished: yes; committed, not pushed (server session).

## Known limits
- No Part-Token was given, so commits carry none.
- No separate fails-before run for the new tests: the 11 red were the before state (attempt 1 output).
- Test databases tonightly_plask3 and tonightly_plask3_api remain on the local stack.

## What is left or risky
- Seen, not fixed (outside this part): `services/agents/src/live/config.ts:47` accepts only `http` as a live model host; `openai-compat` throws.
- c2 minor, not touched: the rules route can still show `livePerDay: 5` to a member when the live web is on.

## Founder said
nothing
