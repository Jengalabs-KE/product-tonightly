Status: finished
Model and effort I ran as: sonnet, high
What I did: Added "Ask for another place" on a locked plan: make an ask, list asks (organiser and co-organiser see all, anyone else only their own), Keep. The lock now stores K16 in `repick_close_at`; each ask gets a K17 `repick_ask_lapse` timer with a worker handler; a Keep or a swap tells the asker through `plan_repick_answer`.
Files changed:
- apps/api/src/modules/plans/repick.ts (new): createAsk, listAsks, keepAsk, lapseAsks, groupAsks, the three handlers
- apps/api/src/modules/plans/loop.ts: reads `repick_asks_on`, `repick_close_at` and the lock time into the engine plan (was `repickAsksOn: true` fixed); `lockLoop` sets `plans.repick_close_at` with `v2.k16RepickCloseAt` (also on a swap); `bookingFacts` and `repickCloseAtFor`; `repickLoop` now tells each member asker (`plan_repick_answer`, answer "swapped") and closes the ask timers
- apps/api/src/modules/plans/routes.ts (wiring): `...repickAskHandlers`
- apps/api/src/worker/handlers.ts (wiring): `plan.repick_ask_lapse` job and `repick_ask_lapse` in `TIMER_JOBS`
- packages/contracts/src/plans.ts (wiring): reason chip, ask, group, list schemas
- packages/contracts/src/routes.ts (wiring): `createRepickAsk` (POST /plans/:planId/repick-asks), `listRepickAsks` (GET), `keepRepickAsk` (POST /plans/:planId/repick-asks/:askId/keep)
- services/notify/src/catalogue.ts (wiring): `later: true` off `plan_repick_ask` and `plan_repick_answer`
- services/notify/test/config-catalogue.test.ts, services/notify/test/api-written-types.test.ts: follow the catalogue change; the scan must find both types
- apps/api/test/contract/plans-repick-asks.test.ts (new, needs the database)
- apps/api/test/plans-repick-pure.test.ts (new, no database)
- .handover/plg3s2b-build.md
Wiring files touched: apps/api/src/modules/plans/routes.ts, apps/api/src/worker/handlers.ts, packages/contracts/src/plans.ts, packages/contracts/src/routes.ts, services/notify/src/catalogue.ts
Tests run and result:
- `apps/api/test/contract/plans-repick-asks.test.ts` (21 tests) and `plans-lifecycle.test.ts`: NOT RUN, needs the database. This container has only plain Postgres 16 (no PostGIS, no vector, no Supabase roles, Docker daemon absent), so `apps/api/scripts/test-db.sh` cannot build the test database. They are written and typecheck and lint clean; they are not counted as passed.
- `TEST_DB_REUSE=1 vitest run test/plans-repick-pure.test.ts test/route-table.test.ts`: pass, 2 files, 20 tests (includes this part's 10 pure tests)
- `TEST_DB_REUSE=1 vitest run test/coverage.test.ts test/fix1-wire.test.ts`: pass, 2 files, 9 tests (every new route is called by a test, every route has a handler)
- `services/notify` vitest: pass, 11 files, 221 tests (includes `api-written-types.test.ts`)
- `packages/contracts` vitest: pass, 3 files, 23 tests
- eslint: clean for apps/api, packages/contracts, services/notify. tsc --noEmit: clean for apps/api, packages/contracts, services/notify.
- `pnpm turbo run ...`: could not run (the turbo binary in this container gives "Exec format error"), so I ran lint, typecheck and test per package with pnpm instead. `apps/web` and `apps/mobile` typecheck fail in this container on missing workspace packages (`@tonightly/fixtures`, `@tonightly/analytics` not built); not related to this change, which only adds routes.
Self-check against the brief:
- Simple mode loser may ask; organiser may not; shape D refuses: coded (engine `repickEligibility` plus API checks, 403 for the organiser, 409 for shape D with "An RSVP plan has one place"); tested in the contract file, not run.
- One ask per person, two per plan, late joiner's limit ask free: the API refuses any second ask by a person (the unique index would also have caught a free one as a database error); the engine counts only non-free asks toward two. The late limit is computed from the person's own profile scored on the winner; tested with a budget cap, not run.
- Nothing before the lock or after K16; out or not approved refused: coded, tested, not run. Not approved gives 404 (the codebase hides the plan); out gives 409.
- The lock sets `repick_close_at`: coded in `lockLoop`, 90 minutes, 3 hours with a confirmed booking, none on shape D; the K16 numbers themselves are asserted in the pure test (run, passes); the stored value is tested in the contract file, not run.
- Asks within 15 minutes show as one; K17 lapses; Keep closes: `groupAsks` pure test run and passes; the rest tested in the contract file, not run.
- On Keep the asker gets `plan_repick_answer` (outside the cap in notify's catalogue): coded and tested, not run. The same for a swap.
- A member who is neither organiser nor co-organiser cannot read another person's ask: they get only their own (and the database's row-level policy says the same); tested, not run.
- Deposit paid refused with a clear 409 message: coded (inline copy of `private.g2_plan_deposit_paid`'s test), tested, not run.
- Asks turned off refused: reads `plans.repick_asks_on`; tested, not run.
- Every type the API writes is known to notify: `services/notify/test/api-written-types.test.ts` passes (221 tests), and now also asserts the scan finds both re-pick types.
- Hand-over finished and pushed: this file; check `git log` of the branch.
Known limits:
- The database tests were never run (above). I read the migrations and the helpers closely, but a column or constraint I assumed may make one fail the first time. The likeliest: the confirmed-booking rows the tests insert (column list taken from other tests), and the late joiner's `plan_private_needs` row.
- The late joiner's limit is only a limit the scorer knows (budget cap, "not tonight" tags, age, opening hours). Allergy and diet limits count only as the scorer reports them.
- A lapse is silent: the asker is not told, and sees "lapsed" on next open (the brief names only the Keep answer; a swap is also told).
- Keep also closes the other asks shown with it as one (within 15 minutes of the first of the group).
- The list returns a person's own asks to any member, so the asker can read the answer on next open. Only the organiser and co-organiser get everyone's asks, names and the groups.
- K16 is set at the lock only. It is not moved when a table is confirmed or a deposit is marked paid later: the ask route does check both facts live, so asks are refused correctly, but `repick_close_at` and the K17 timers keep the lock-time value.
What is left or risky:
1. Migration (proposed name `20261208xxxxxx_g2_05_plg3s2b_repick_ask_guard.sql`, not written): `private.g2_repick_ask_guard` should also refuse an ask before the lock (plan status not in locked, booking, booked) and from a member who is not `in` or not `join_approved`. Today the API checks both; the database accepts them.
2. Bookings module (G4, files under apps/api/src/modules/bookings): when a table is confirmed, and when "Deposit paid" is set, recompute `plans.repick_close_at` with `repickCloseAtFor` (export is in plans/loop.ts) so K16 moves to 3 hours before, or closes at once.
3. Guest route (known gap, not fixed): plan/12 1.4 lets a light guest send one re-pick ask. This part's file list has no guest route. `plan_repick_asks.guest_id` and the engine already allow it; it needs a route in `packages/contracts/src/guests.ts` and the guest module that calls `createAsk` with a guest id. Guest askers cannot be notified (no account), they would see the answer on their page.
4. No route turns asks off or on: `plans.repick_asks_on` is read here but only SQL sets it. It needs a field in `UpdatePlanBody` (`packages/contracts/src/plans.ts`) and a branch in `updatePlan` (`apps/api/src/modules/plans/routes.ts`).
5. Swap (runner-up or the asker's preferred place), Quick re-pick and the "other" answer are plg3s3. They can use `plan_repick_answer` as is; `keepAsk` in repick.ts is the pattern.
6. The plan view (`loopView`) does not carry K16; `listRepickAsks` returns `closeAt` and `asksOn` for the screen.
7. `pnpm turbo` and the Postgres tests need the server (`jenga-cloud`) with Docker: run `pnpm --filter @tonightly/api test:db` there, then `vitest run test/contract/plans-repick-asks.test.ts test/contract/plans-lifecycle.test.ts`.

## Founder said
nothing
