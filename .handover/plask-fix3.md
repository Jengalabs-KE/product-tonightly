Status: blocked
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Ran on the server the tests and typecheck that were never run. Added a route test for the model-switched-on path. 11 old tests in ask.test.ts are red, and the file that fixes them is not on my list.
Files changed: apps/api/src/modules/ask/test/level1-route.test.ts, .handover/plask-fix3.md

## Blocked on
`apps/api/src/modules/ask/test/helpers.ts` (and one line in `level1-route.test.ts`, which is mine) must change. `helpers.ts` is not on "Files this part may touch" (`ask/test/level1*.ts` only), and neither is `ask.test.ts`.

Why the 11 fail: `askEnv` builds the runtime with `env: {}`, so no model host is switched on and `POST /ask` now takes the rules route (that is round 2 finding 1, working as asked). `ask.test.ts` still expects the paid model path.

Proof they have no other cause: I forced `level1Route` to "model" for one run (temporary, undone, not committed): `ask.test.ts` gave 33 passed (33).

No file in my list can fix it properly. The only way would be product code that treats an injected test model as a real host, which would hide the fix under test.

**Please add `apps/api/src/modules/ask/test/helpers.ts` to my files.** The change I would make (not run yet):
- `askEnv` / `rebuild` take `noModelKey?: boolean`.
- Default `env`: `{ TILLY_MODEL_PROVIDER: "http", TILLY_MODEL_SMALL: "made-up", TILLY_MODEL_BASE_URL: "http://model.invalid/v1", TILLY_MODEL_API_KEY: "made-up" }`. The fixture model still replaces the host, so nothing is called. With `noModelKey`, `env: {}`.
- `level1-route.test.ts`: `askEnv({ liveWeb: false, noModelKey: true })`.
- The "no model key at all" test in `ask.test.ts` (line 197) would then run with a host switched on and empty recordings. To keep it a true no-key test it needs `noModelKey` too: one line in `reset`/that test, so `ask.test.ts` would be needed as well.

These settings are accepted and take the model path: my new test uses them and passes.

## Findings (review round 2)
| Finding | State | Test |
|---|---|---|
| 1 major: route skips askLevel1 | Code was already on this branch (fix2b). Now proven on the server. Old suite still red (above). | level1-route.test.ts: 3 passed (hub cards with no key, visitor's 11th Ask says 10, new: host on takes the model path) |
| 2 major: DB suites and typecheck never run | Run. API typecheck clean, API suite 198/198. Ask suite 37 passed, 11 failed. | output below |
| 3 major: "outside of town", "nje ya town" | Fixed earlier (c2 confirms) | services/agents 402 passed |

## Tests run and result (all through bin/heavy)
Set-up: `pnpm install --frozen-lockfile` installed 1192 packages, then exited with ERR_PNPM_IGNORED_BUILDS (expected here). `pnpm turbo run build --filter=@tonightly/api^...` (2 successful). The 21 typecheck errors fix2b saw were these unbuilt workspace packages.

API typecheck, `pnpm --filter @tonightly/api typecheck` (exit 0):
```
$ tsc --noEmit
```
API lint, `pnpm --filter @tonightly/api lint` (exit 0):
```
$ eslint .
```
API suite, `env TEST_DB_NAME=tonightly_plask3_api TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_plask3_api pnpm --filter @tonightly/api test`:
```
Built tonightly_plask3_api from 43 migrations.

 Test Files  19 passed (19)
      Tests  198 passed (198)
   Start at  22:24:20
   Duration  155.59s (tests 88%, import 11%, transform 1%)
```
(A first run set only TEST_DB_NAME and failed with `database "tonightly_api_test" does not exist`: my command, not the code. Set both.)

Ask suite, `env TEST_DB_NAME=tonightly_plask3 pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`: **RED**
```
 ❯ src/modules/ask/test/ask.test.ts (33 tests | 11 failed) 15380ms
     × run, understood, searching ours, options, answer, and logs the run
     × goes to the web when our data is short, and the search spend lands on the breaker
     × after 5 live Asks the person gets our data and an honest note
     × over $0.50 of Tilly this month: data and cache only
     × two live Asks at the same moment with one left: only one searches
     × tier S tripped: no model call, the Ask is read by rules, our data answers
     × search tripped: the model still reads the Ask, but nothing is searched or read
     × spend crosses 70% (one alert) then the cap (trip), then Asks are data-only
     × a place taken down after an answer was cached is not shown again
     × every answer carries the run's id as runId (what B15's phone reads) and requestId (B04's name)
     × get 10 Asks a day from our data, never a paid search

 Test Files  1 failed | 2 passed (3)
      Tests  11 failed | 37 passed (48)
```
My two level1 files alone:
```
 Test Files  2 passed (2)
      Tests  15 passed (15)
```
services/agents, `pnpm --filter ./services/agents test` (not changed by me):
```
 Test Files  16 passed (16)
      Tests  402 passed (402)
```

## Self-check against the brief
- Each blocker and major has a fix and a test: yes, see the table. Not done overall, because the Ask suite is red.
- No file outside the list changed: `git status` showed only level1-route.test.ts before this hand-over.
- Status finished and pushed: no. Blocked; committed, not pushed (server session).

## Known limits
- The brief mentions a Part-Token but gives none, so my commits carry none.
- The new test has no separate fails-before run: it covers a path that had no route test.
- My test databases `tonightly_plask3` and `tonightly_plask3_api` are still on the local stack, for the re-run.

## What is left or risky
- The helpers.ts change above, then the Ask suite again.
- Seen, not fixed (outside this part): `services/agents/src/live/config.ts:47` accepts only `http` as a live model host. `TILLY_MODEL_PROVIDER=openai-compat` throws there ("joins when B47's adapter is merged").
- c2 minor, not touched: the rules route can still show `livePerDay: 5` to a member when the live web is on.

## Founder said
nothing
