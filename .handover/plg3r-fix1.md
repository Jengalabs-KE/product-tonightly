Status: finished
Model and effort I ran as: sonnet, medium
What I did: `reopenLoop` now accepts `booked`: it cancels the self-route booking like `closePlan` (`changeBooking` to `cancelled_by_user`, log row) and returns the cancel text as `toSend`, then opens the vote as from `locked`.
The reopen contract response gains `toSend` (`ReopenPlanResponse`); the reopen handler passes it through. Nothing is sent to the venue; all in the one transaction.
Replaced the wrong test with four cases (booked self route, booking refuses, booked agent refuses, walk-in + organiser only).
Findings: major 1: fixed in code and tests; the database tests are NOT RUN here, so a server run is needed to confirm.
Files changed: apps/api/src/modules/plans/close.ts, apps/api/src/modules/votes/routes.ts, packages/contracts/src/plans.ts, packages/contracts/src/routes.ts, apps/api/test/contract/plans-cancel.test.ts, .handover/plg3r-fix1.md
Wiring files touched: apps/api/src/modules/votes/routes.ts (reopen handler returns toSend), packages/contracts/src/routes.ts (reopenPlan response schema)
Tests run and result:
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass
- eslint on the five changed source and test files: pass (no output)
- `TEST_DB_REUSE=1 vitest run test/route-table.test.ts test/coverage.test.ts`: pass, "Test Files 2 passed (2) / Tests 11 passed (11)"
- `pnpm --filter @tonightly/contracts exec vitest run`: pass, "Test Files 2 passed (2) / Tests 12 passed (12)"
- plans-cancel / plans / plan-rules / bookings-self database tests: NOT RUN: no Docker daemon (`/var/run/docker.sock` missing) and no local Postgres in this session, so `scripts/db-start.sh` and `apps/api/scripts/test-db.sh` cannot run. A server run is needed. Never counted as passed.
Self-check against the brief:
- Re-open from booked self route returns text, ends booking with log row, plan voting, new cutoff/K1/K2, no lock reason or decided place: coded and tested in plans-cancel.test.ts; not run.
- Nothing sent to the venue (booking messages and agent actions unchanged): asserted in test; not run.
- Agent booking refuses, nothing changes: test added; not run.
- From booking refuses, nothing changes: test added; not run.
- Walk-in gives no text; only organiser can re-open: test added; not run.
Known limits:
- The new tests have not run against a database. The walk-in test books with `saidYes: true` and expects status `booked`; if the self-booking route does not make a walk-in `booked`, that assertion needs a look on the server.
- A `locked` plan with a self booking waiting for the organiser's OK keeps today's refusal (409 "Cancel the booking first"); I found no plan text that changes it, and the existing test at plans-cancel.test.ts:146 still expects it.
- A checked-in `booked` plan refuses re-open ("You have checked in"), as cancel does.
- Re-open from a loop plan now always returns `toSend` (empty for a walk-in or no live table); older plans return no `toSend`.
What is left or risky: run the four database test files on the server. Mobile `Booking.tsx` / `Result.tsx` do not yet show the returned `toSend` text after re-open (app screens are outside this part).

## Founder said
nothing
