Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Resolved the three merge conflicts as the brief says (loop.ts imports, routes.ts handlers, contracts routes.ts). No markers remain.
Read how move meets main's repick code: found one gap (below), did not fix it.
Built a local Postgres test database with stand-in schemas and ran the listed tests, typecheck and lint.

Files changed:
- apps/api/src/modules/plans/loop.ts (imports: `organiserLimitLine` from ./list, `agreeSlot, worksBySlot` from ./slots, `LOOP_TIMER_KINDS, loopStartOf, scheduleNightTimers` from ./timers)
- apps/api/src/modules/plans/routes.ts (`...moveHandlers,` and `...repickAskHandlers,` both in planHandlers, with comments)
- packages/contracts/src/routes.ts (`cancelPlan` answers `Pn.CancelPlanResponse`; `movePlan` route kept after it)
Wiring files touched: apps/api/src/modules/plans/routes.ts, packages/contracts/src/routes.ts

Tests run and result:
- `git grep -nE "^(<<<<<<<|=======|>>>>>>>)" -- apps packages services`: prints nothing.
- `pnpm --filter @tonightly/contracts exec vitest run`: PASS. "Test Files 3 passed (3) / Tests 26 passed (26)".
- `pnpm --filter @tonightly/api exec vitest run <the 8 files>`: "Test Files 2 failed | 6 passed (8) / Tests 4 failed | 158 passed (162)".
  - PASS: plans-move, plans-repick-asks, plans-slots, plans-list, plans-lifecycle (including Let Tilly pick), wiring2, and the other tests in plans-cancel and wiring.
  - FAIL (4), all four also fail on plain main e85520b, run the same way in a separate worktree, with none of my changes:
    1. plans-cancel "a checked-in plan and the end states refuse..." — check-in answers 409 "Check-in opens an hour before the table time."
    2. plans-cancel "re-open the vote ... refuses on shape D" — pending timers are ['plan_expire','plan_rsvp_by','walkin_offer'], test expects ['plan_rsvp_by'].
    3. wiring "Nearby holds the place next to you; Events tonight ..." (feeds)
    4. wiring "takes chips and filters as comma lists" (search)
  - I did not find the cause of 1 and 2. They are not caused by this merge (same result on main). A guess for 1: the test depends on the clock (this container's date is 8 Dec 2026). Not checked.
  - 3 and 4: the container's PostGIS cannot load, so spatial functions are stubs (see below).
- `pnpm --filter @tonightly/contracts typecheck`: pass (exit 0, no errors).
- `pnpm --filter @tonightly/api typecheck`: pass (exit 0, no errors, none in loop.ts).
- `eslint .` in apps/api and in packages/contracts: pass (exit 0, no output).

How the database was built (for whoever repeats this): no Docker here, so `test-db.sh` could not run (`TEST_DB_REUSE=1` used). Local Postgres 16 with hand-written stand-ins for auth, storage, realtime, vault. The container's PostGIS fails to load ("undefined symbol: heap_datum_check"), so geography/geometry/sparsevec are text domains with stub st_* functions and stub `&&` / `<#>` operators, gist indexes became btree, and `set hnsw.*` lines were dropped (pgvector 0.6 in the container). These stubs are in my scratchpad only, not in the repo. Because of them, any test of real spatial or sparse-vector ranking is not trusted here.
Workspace packages `huddle-engine` and `geo` were built with `tsc -p tsconfig.build.json` (turbo could not start: "Exec format error").

Self-check against the brief:
- No conflict markers remain: the `git grep` above prints nothing.
- loop.ts compiles with the four imports: api typecheck exit 0; plans-slots and plans-move pass.
- moveHandlers and repickAskHandlers both registered: plans-move and plans-repick-asks pass (all their tests green).
- cancelPlan answers CancelPlanResponse and movePlan is in the contract: contracts tests pass; plans-move passes; the plans-cancel tests that touch the cancel response pass. The 2 plans-cancel failures are the same on main (see above).
- Hand-over says Status: finished and is pushed.

Known limits:
- 4 listed tests fail as above. They fail on main too, so the "must pass" line for plans-cancel and wiring is not met in this container. I could not tell whether they pass in the normal Docker/Supabase set-up. Please re-run those two files there.
- The database is a stand-in; PostGIS and sparse-vector code were not truly exercised.

What is left or risky:
- Gap between move and main's repick code (read only, not fixed): `movePlan` in apps/api/src/modules/plans/move.ts (the `update public.plans set ...` at line 176, and the member reset at lines 186-194) never touches `plans.repick_close_at`, the open rows in `plan_repick_asks`, or the `repick_ask_lapse` timer. `checkPlan` (move.ts, line 80-82) lets a plan in `locked`, `booking` or `booked` move. So a locked plan that is moved keeps `repick_close_at` and any open asks from the old day. `lockLoop` (loop.ts line 301) stores `repick_close_at`; `reopen` in close.ts line 142 resets it to null, but move does not. Suggested fix, in move.ts (outside this part's file list): on a move, set `repick_close_at = null`, close open asks (status 'lapsed', as repick.ts line 331 does), and stop the `repick_ask_lapse` timer. Also check whether the lock-time slot agreed by `agreeSlot` (slots.ts) needs to be cleared when the day moves; move.ts already empties `plan_availability`. I did not trace slots.ts further.

## Founder said
nothing
