Status: finished
Model and effort I ran as: sonnet, medium
What I did: Finding 1: `loadLoop` now puts the capped cutoff (K7 minus 20 min, via `v2.cutoffOf`) on `plan.cutoffOverride` when a hold is live, so the engine's lock step, the timers and the view share one cutoff. Finding 2: `loopView` now carries `loop.walkIn { placeIds, lostBookingId }` while the plan is `locked` after a loss. Tests for both are written; the database tests could not run here.
Findings: 1: fixed in code, test written, NOT RUN (no database). 2: fixed in code, tests written, NOT RUN (no database).
Files changed: apps/api/src/modules/plans/loop.ts, apps/api/src/modules/plans/booking-side.ts (new `walkInOffer`), packages/contracts/src/plans.ts (`PlanLoop.walkIn`, optional and nullable), apps/api/test/contract/plans-booking-side.test.ts, .handover/plg3x-fix1b.md
Wiring files touched: packages/contracts/src/plans.ts (only; `routes.ts` not touched)
Tests run and result:
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (after `pnpm install --frozen-lockfile --ignore-scripts` and building huddle-engine, geo, contracts; plain install stops on the esbuild build-script check).
- `pnpm --filter @tonightly/contracts --filter @tonightly/api lint`: pass (`eslint .`, no output).
- packages/contracts `npx vitest run`: pass. `Test Files  2 passed (2)`, `Tests  12 passed (12)`.
- apps/api `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  11 passed (11)`.
- apps/api `test/contract/plans-booking-side.test.ts`, `plans-lifecycle.test.ts`, `bookings-self.test.ts`, `plans.test.ts`: NOT RUN. This container has the Postgres 16 server tools (`initdb`) but no PostGIS or pgvector package (`apt-cache policy postgresql-16-postgis-3` finds nothing), and no Docker. I did not build them from source. Not counted as passing.
Self-check against the brief:
- Lock job after the window moves, live hold: test "lock job: ..." (K2 at the capped time locks). Written, NOT RUN. By reading: `lockStep` and `isAtLockConfirm` now see the capped cutoff through `plan.cutoffOverride`.
- Deadline job at the capped K1 prompts the organiser: test "deadline job: ...". Written, NOT RUN.
- Custom deadline before the hold: test "custom deadline set before the hold: ...". It checks the stored deadline stays as set, the view cutoff is capped, and the job locks. Written, NOT RUN. `settleLoop` never writes a custom deadline, and the override is set in memory only.
- No hold or released: test "no hold, or a released one: ...". Written, NOT RUN. With no live hold nothing is set.
- Shape D with a live hold: `cutoffOf` returns undefined for shape D, so nothing is set; existing shape D tests untouched. NOT RUN.
- Walk-ins on the plan view after a member's door tap and after `markTableLost` with `by: null`: both existing tests now assert `loop.walkIn`. Plus a case with no confirmed booking (`lostBookingId` null). Written, NOT RUN.
- No walk-in list for a plan that lost no table, left `locked`, or has a newer booking attempt: test "a plan that lost no table carries none, ...". Written, NOT RUN.
- I checked `lockOnLeader` and `decidePlan`/`decideLoop`: both go through `loadLoop`, so they use the capped cutoff now.
Known limits:
- The new K8 tests use a plan whose clock is "now" (made 60 min ago, table about 2 hours away) in a whole-hour zone where it is about noon, so they hold at any time of day. They have never run. If one fails on jenga-cloud, check the zone sign (`Etc/GMT` names are reversed) first.
- `walkIn` is on the plan view for anyone who can read the plan, not only the organiser. The places are public venues; the notification itself still goes to the hosts only.
- A plan with no organiser and no co-organiser writes no `plan_walkin_offer` row, so it shows no list. Not a case today.
- A "newer booking attempt" is any booking row created after the walk-in offer row.
- `loopView` has no `callerId` here (main's change, finding 3). I did not merge main.
What is left or risky: the four database files must run on jenga-cloud before this part is accepted. oracle/plg3n1 must reach main before this part (the notify catalogue lacks `plan_table_lost` and `plan_walkin_offer`). Findings 3 to 11 are untouched.

## Founder said
nothing
