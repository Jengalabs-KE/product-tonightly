Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5, claude-sonnet-5-5), medium
What I did: Copied fix3's route test change. The Ask test helpers now switch a made-up model host on by default; the two no-key cases keep `env: {}`. Ran every suite, typecheck and lint on the server: all green.
Files changed: apps/api/src/modules/ask/test/helpers.ts, apps/api/src/modules/ask/test/ask.test.ts, apps/api/src/modules/ask/test/level1-route.test.ts, .handover/plask-fix3b.md
Wiring files touched: none

No product code changed. No assertion was removed, weakened or changed. `reset` in ask.test.ts now takes `{ noModelKey }` instead of the `liveWeb` argument, which no caller passed; live web stays on as before.

## Findings
| Finding | State | Proof |
|---|---|---|
| c2 1 / r2 1: route skips askLevel1; old suite red | Closed. Route code was already on the branch; the tests now set the model mode they mean | Ask suite 48/48 |
| c2 2 / r2 2: DB suites and typecheck never run | Closed | Ask 48/48, API 198/198, typecheck and lint clean |
| r2 3: "outside of town" | Closed earlier (c2 confirms) | services/agents 402/402 |

## Tests run and result
All through `~/Work/repos/Jengalabs-KE/agency-plan/orchestrator/bin/heavy --`, on the tree committed as c2959f1.

Set-up: `pnpm install --frozen-lockfile`: installed, then exit 1 as expected:
```
Progress: resolved 1192, reused 1192, downloaded 0, added 1192, done
Error: ERR_PNPM_IGNORED_BUILDS
  × installing dependencies
  ╰─▶ Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5
```
`pnpm turbo run build --filter=@tonightly/api^...`: pass
```
 Tasks:    2 successful, 2 total
Cached:    2 cached, 2 total
  Time:    245ms >>> FULL TURBO
```

`env TEST_DB_NAME=tonightly_plask3b pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`: pass
```
 RUN  v5.1.2 /home/ubuntu/Work/state/wt/plask-fix3b-a1/apps/api

Built tonightly_plask3b from 43 migrations.

 Test Files  3 passed (3)
      Tests  48 passed (48)
   Start at  23:05:13
   Duration  31.21s (tests 75%, transform 18%, import 7%)
```

`env TEST_DB_NAME=tonightly_plask3b_api TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_plask3b_api pnpm --filter @tonightly/api test`: pass
```
$ vitest run

 RUN  v5.1.2 /home/ubuntu/Work/state/wt/plask-fix3b-a1/apps/api

Built tonightly_plask3b_api from 43 migrations.

 Test Files  19 passed (19)
      Tests  198 passed (198)
   Start at  23:05:53
   Duration  135.06s (tests 88%, import 9%, transform 3%)
```

`pnpm --filter @tonightly/api typecheck`: pass (exit 0)
```
heavy: all 2 heavy test slots are in use; waiting (not failing). [slot details left out]
heavy: got slot 1 after 4 s
$ tsc --noEmit
```

`pnpm --filter @tonightly/api lint`: pass (exit 0)
```
$ eslint .
```

`pnpm --filter ./services/agents test`: pass (services/agents not changed, so no typecheck or lint there)
```
$ vitest run

 RUN  v5.1.2 /home/ubuntu/Work/state/wt/plask-fix3b-a1/services/agents


 Test Files  16 passed (16)
      Tests  402 passed (402)
   Start at  23:08:54
   Duration  7.65s (transform 41%, tests 39%, import 18%, worker 2%)

    Isolate  16 workers spawned · ~408ms startup each (spawn + environment, per file)
             at least ~1.77s faster with isolate: false — reuses workers across files instead of one per file
```

`git diff --stat a493649 HEAD` (before this hand-over update):
```
 .handover/plask-fix3b.md                           |  5 ++++
 apps/api/src/modules/ask/test/ask.test.ts          |  6 ++---
 apps/api/src/modules/ask/test/helpers.ts           | 21 ++++++++++++++---
 apps/api/src/modules/ask/test/level1-route.test.ts | 27 ++++++++++++++++++++--
 4 files changed, 51 insertions(+), 8 deletions(-)
```

## Self-check against the brief
- Whole Ask suite passes, both level1 files included: yes, 3 files, 48/48.
- No model key: hub cards, no budget row, visitor's 11th Ask says 10: yes, level1-route.test.ts (`askEnv({ liveWeb: false, noModelKey: true })`).
- Model host on takes the model path: yes, level1-route.test.ts, "takes the model path: one model call for the Ask, booked on the run".
- "No model key at all" test really runs with `env: {}`: yes. ask.test.ts:198 `await reset({}, { noModelKey: true });`, which reaches helpers.ts:60 `env: r.noModelKey ? {} : MADE_UP_HOST,`. Every later `describe` calls `reset(RECORDED)` first, so none is left in no-key mode.
- API suite, typecheck, lint clean; services/agents pass: yes, output above.
- No file outside the list changed: yes, diff above.
- Hand-over says finished and is committed: yes.

## Known limits
- "out-of-town trip", "outta town" and "far from town" still read as the city centre (c2 minor).
- On the rules route a member's quota line can still show `livePerDay: 5` when the live web is on (c2 minor).
- `services/agents/src/live/config.ts` accepts only `http` as a live model host (seen by fix3, outside this part).
- The brief gives no Part-Token, so the commits carry none.
- Test databases `tonightly_plask3b` and `tonightly_plask3b_api` are still on the local stack.

## What is left or risky
Nothing for this part. Not pushed (server session).

## Founder said
nothing
