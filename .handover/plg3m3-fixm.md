Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved the three conflict markers in plans/routes.ts, keeping both sides (tip was c5b8394f, markers only there, as expected).
  `createLoopPlan` is now exported, takes `input` and `concierge?`, runs applyPreset/applyRepeat first, and the concierge check runs on the resolved `shape` and `body`.
  The insert has both `id` and `repeat_of_plan_id`, uses `${occasion}`, and the value count and order match.
Files changed: apps/api/src/modules/plans/routes.ts, .handover/plg3m3-fixm.md
Wiring files touched: none
Tests run and result:
- `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)"`: prints nothing
- `pnpm --filter @tonightly/api --filter @tonightly/contracts typecheck`: pass (no errors)
- `pnpm --filter @tonightly/api --filter @tonightly/contracts lint`: pass (no errors)
- api vitest plans-repeat-time, route-table, coverage: pass. `Test Files 3 passed (3)`, `Tests 24 passed (24)` (run with TEST_DB_REUSE=1, since these need no database)
- contracts vitest: pass. `Test Files 3 passed (3)`, `Tests 18 passed (18)`
- Database tests (plans, plans-repeat, plans-lifecycle, plans-card, plan-rules): pass. `Test Files 5 passed (5)`, `Tests 84 passed (84)`, run against the local stack at 127.0.0.1:54422 with TEST_DB_FROM_TEMPLATE=1 and TEST_DB_REUSE=1
Self-check against the brief:
- No conflict marker is left: the `git grep` prints nothing.
- Presets and "same as last time" still fill the body and record `repeat_of_plan_id`, and a second live repeat gets 409: plans-repeat.test.ts (DB) and plans-repeat-time.test.ts pass. The lock and the insert stay in one `deps.db.service` transaction (the createPlan call is unchanged).
- Tilly's pick still proposes and confirms with the claimed plan id: plans-lifecycle.test.ts passes. `tillyPickHandlers(createLoopPlan)` is kept.
- `repeatDraft` and the Tilly pick routes are both mounted: route-table.test.ts and coverage.test.ts pass.
- Typecheck and lint pass for api and contracts.
- Database tests pass (see counts above).
Known limits: I did not run the full api test suite, only the commands in the brief.
What is left or risky: nothing

## Founder said
nothing
