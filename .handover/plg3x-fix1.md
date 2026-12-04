Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 2, 3 and 4 in `loop.ts` and `booking-side.ts`, each with tests. Built a local Postgres 16 here (PostGIS, pgvector 0.8, stubbed Supabase schemas, all 48 migrations) and ran the database tests (major 1).
Findings:
- Major 1: fixed. The three contract files ran and pass (counts below). Running them showed three flaws in the builder's test file (walk-in places left by other tests crowded the nearest five; the `booking_method` column read as snake_case; one K8 expectation) and I fixed them.
- Major 2: fixed. `loadLoop` now reads the live hold's `confirm_by` (`Loop.holdConfirmBy`). `loopTimes(plan, holdConfirmBy)` passes it to `v2.cutoffOf`, so `settleLoop` (stored deadline, K1/K2 timers), `scheduleLoopTimers` and `loopView` all keep K8. This covers a moved `proposedWindow`, `confirmWindow`, new `slots` and `openVote`. A custom deadline stays stored as set (the route guard checks it) but the timers and the view are capped. No hold, or a released one: unchanged.
- Major 3: fixed. `holdOffer` returns `outside_window` when `now >= K7` or `now` is later than the table minus 2 hours. No contract change (the reason already exists).
- Major 4: fixed. `loseTable` now writes a `plan_walkin_offer` in-app row (payload `planId`, `bookingId`, `placeIds`) for the organiser and co-organiser, whoever tapped and when `by` is null.
Files changed: apps/api/src/modules/plans/loop.ts, apps/api/src/modules/plans/booking-side.ts, apps/api/test/contract/plans-booking-side.test.ts, .handover/plg3x-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (needed `pnpm install --frozen-lockfile` first; this container had no `zod` in services).
- `pnpm --filter @tonightly/contracts --filter @tonightly/api lint`: pass.
- contracts `npx vitest run`: pass. `Test Files 2 passed (2)`, `Tests 12 passed (12)`.
- api `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`: pass. `Test Files 2 passed (2)`, `Tests 11 passed (11)`.
- api `npx vitest run test/contract/plans-booking-side.test.ts test/contract/plans-lifecycle.test.ts test/contract/bookings-self.test.ts` (own database on port 54422, `TEST_DB_REUSE=1`): pass. `Test Files 3 passed (3)`, `Tests 62 passed (62)` (plans-booking-side 23, plans-lifecycle + bookings-self 39).
- Also run, pass: `test/contract/plans.test.ts test/integration test/worker`: `Test Files 3 passed (3)`, `Tests 29 passed (29)`.
- I checked the new tests fail on the old code: 6 of the 23 failed on the pre-fix `loop.ts` and `booking-side.ts` (the slots one failed once its setup moved the table to 9pm).
Self-check against the brief:
- K8 holds when the time moves: tests for `proposedWindow`, `confirmWindow` and `slots` each assert the view's cutoff, stored deadline and K1 timer (K2 for the first) at 5:30pm, not 6:00pm.
- No hold or released: the same describe has the follow-the-time case (6:00pm).
- Hold offer closes: shape D before K7 offers; after K7 it is `outside_window` while the plan is still `locked`.
- Walk-ins reach the hosts: both cases (member "Problem at the door"; `markTableLost` with `by: null`) check the rows for the organiser and co-organiser only.
- Major 1: counts above. Hand-over pushed.
Known limits:
- The hold offer checks the "within 2 hours of the table" part of K6 and "K7 not passed", not the 09:00 to 21:00 part for the moment of viewing. Reason: that part depends on the real clock and would offer or not by time of day. A request sent outside the hours is G8's to hold until the window opens. The time-of-day part for K7 is still checked by the engine.
- The test database here is a hand-made one (stubbed `auth`, `storage`, `realtime`, `vault`), not the real Supabase stack. The tables and migrations are the real ones. Run the three files once on jenga-cloud against the real stack to be sure.
- This container's env var `TEST_DATABASE_URL` points at an unrelated database; I overrode it on the command line.
- A custom deadline stored before a hold exists stays stored as set. If a hold is created later (G8), G8 should cap it. The timers and the view are capped already.
What is left or risky:
- `services/notify/src/catalogue.ts` does not know `plan_table_lost` or `plan_walkin_offer`. I did not edit it. The integrator should merge after the notify part that adds them (plg3n1/plg3n2), or the rows stay unsent.
- Minors and lows 5 to 11 of the review are not part of this round and are untouched.
- Moving the walk-in places onto the plan view (`loopView`) is not done; the in-app row carries them.

## Founder said
nothing
