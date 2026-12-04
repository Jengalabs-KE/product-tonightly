# plg3m2 targeted check 2 (part chkm): the fixm conflict resolution

Check: 2
Fixed: 2
Still open: 0
Tests: pass

Reviewer: a fresh session (opus, effort high) that did not write this code.
Scope: `git diff 2a5b8fb6 oracle/plg3m2` (resolution commit cebd4efe), tree at b8c890c.
Verdict: clean. No blocker, major, minor or low issue found in the resolution.

## What fixm fixed (2)

1. `apps/api/src/modules/plans/routes.ts`: `planHandlers` now spreads both `...forkHandlers` and
   `...tillyPickHandlers(createLoopPlan)`. Markers gone.
2. `packages/contracts/src/plans.ts`: `PlanLoop` keeps both `thenNote` and `card`. Markers gone.

## Findings by check

1. **No markers.** `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)"` prints nothing on the tree.
   Note: the markers did not start in 2a5b8fb6. They came from 802a5bfa, an earlier "merge main into
   plg3m2" that left them on purpose; 2a5b8fb6 carried them forward. The real plg3m2 tip is da05a53
   (after fix1), so I compared against that, not 802a5bfa.
2. **Main survives in full.** `git diff dc508680 b8c890c -- apps packages` touches only the six files
   plg3m2 changed. Its added and removed lines are, line for line, the same as plg3m2's own patch
   (`git diff ad6fffae da05a53 -- apps packages`, where ad6fffae is where plg3m2 left main). A `diff`
   of the two line lists is empty. So nothing of main is lost and nothing extra was joined in.
   plg3m3's `repeatDraft` handler, `applyRepeat` and `applyPreset`, `repeat_of_plan_id` in
   `createLoopPlan`, the `repeatDraft` route, and the plg3d Tilly pick handlers are all present.
3. **The fork-leave change survives.** fork.ts and plans-fork.test.ts are byte-identical to da05a53.
   routes.ts keeps the `./fork` import, `...forkHandlers`, `setThenNote` before `requireOpen` in
   `updatePlan`, `leaveFirstGate` after every join refusal in `joinPlan`, and `afterMemberLeaves` in
   `removeMember`.
   **The gap fixm named:** main did not change `removeMember` between plg3m2's base and dc508680
   (`git diff 7cc048bb dc508680 -- apps/api/src/modules/plans/routes.ts` has no hunk there). The block
   plg3m2 moved out of `removeMember` and the body of `afterMemberLeaves` in fork.ts match line for
   line. The only difference is that fork.ts calls `enqueue(tx, "plan.check_lock", ...)` inline with
   the same dedupe key and priority as `queueLockCheck`, which routes.ts still exports and uses in two
   other handlers. Nothing was joined without a marker in that area.
   `forkPlan` writes its own insert and does not call `createLoopPlan`, so main's change to that
   function (repeat and preset fill) does not reach it.
4. **No duplicate handler keys.** `forkHandlers` holds only `forkPlan`. `tillyPickHandlers` holds
   `tillyPick` and `confirmTillyPick`. None of these is defined again in `planHandlers`, or in any
   other module spread into `allHandlers` (app.ts) or into `HANDLERS` (whatsapp/call.ts). The ask
   module's `tillyPicks` is a different key in its own route table. route-table.test.ts, which fails
   on a duplicate route, passes.

Also checked: `thenNote` sits next to `card` in `PlanLoop` rather than inside it. That is right: the
four card lines are the plan/12 5.3 transparency lines, and the "then:" line is not one of them.

## Open items

None.

## Tests

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`; `tsc -p tsconfig.build.json`
in packages/huddle-engine and packages/geo. Database: a local Postgres 16 cluster on port 54422
(no Docker daemon here), PostGIS 3.4 from apt, pgvector 0.8.0 built from source, stand-in auth,
realtime, storage and vault schemas, all 52 migrations applied with no error.
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test TEST_DB_REUSE=1`.
Every run wrapped in `timeout 900`. No GitHub Actions run.

- `pnpm --filter @tonightly/contracts typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/contracts lint`: pass (`eslint .`, no errors)
- `pnpm --filter @tonightly/contracts test`: pass. "Test Files 3 passed (3), Tests 18 passed (18)"
- `pnpm --filter @tonightly/api typecheck`: pass (no errors)
- `pnpm --filter @tonightly/api lint`: pass (no errors)
- apps/api, the eight named files: pass. "Test Files 8 passed (8), Tests 102 passed (102)".
  Per file: plans-fork 17, plans-repeat 16, plans 10, plans-lifecycle 21, plans-card 13,
  plans-repeat-time 11, route-table 10, coverage 3.

Beyond the brief (fixm's other open gap, the apps that import contracts):
- `apps/mobile` typecheck: pass. `services/notify` typecheck: pass. `apps/web` typecheck: pass.
  Each first needed its workspace packages built (analytics, fixtures, core, payments, tokens,
  ui-web); before that they failed only on "Cannot find module" for those unbuilt packages, not on
  anything in contracts.

A first run of the DB tests failed 78 of 102 because my stand-in `auth.users` lacked `instance_id`,
`aud`, `role` and `raw_app_meta_data` (which `private.create_auth_anchor` writes). After adding them
and rebuilding the database, all 102 passed. That was my test database, not the code.
