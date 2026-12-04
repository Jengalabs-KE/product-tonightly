Round: 1
Findings: 11
Blockers: 0
Majors: 2

Part: plg3x (G3 plan lifecycle: the plan side of booking). Diff reviewed: `git diff origin/main...origin/oracle/plg3x` (branch tip 4c1767e, main 78d1ac2). Judged against plan/12 (T22, T25, K1, K2, K6, K7, K8, 1.4) and the hand-overs `.handover/plg3x-build.md`, `.handover/plg3x-fix1.md` and `plg3x-rev1.md`. The earlier report (findings 1 to 11, written for 166ca15d) is in git history. Reviewer: a fresh session that did not write this code (opus, effort high).

## Old majors

| # | Old major | Now | Evidence |
|---|---|---|---|
| 1 | Round not earned: no database test had run | Fixed, with a limit | fix1 pastes `Test Files 3 passed (3)`, `Tests 62 passed (62)` for the three contract files, on a Postgres 16 with PostGIS and pgvector and every real migration, with stubbed `auth`, `storage`, `realtime` and `vault` schemas. It also checked that 6 of the new tests fail on the old code. Not the real Supabase stack, but the tables, SQL and constraints the change uses are the real ones. Accepted. This review could not re-run them (see Tests). |
| 2 | K8 got round by moving the time | Still open (finding 1) | The cap now reaches the stored deadline, the timers and the view, but not the engine's lock decision. At the capped K1 and K2 the engine does nothing, the timers are used up, and the plan stays open past the hold's confirm-by. |
| 3 | Hold offer never looked at the clock | Fixed | `holdOffer` returns `outside_window` when `now >= K7` or `now > table - 2h` (`booking-side.ts:113`). The 09:00 to 21:00 part at viewing time is left out on purpose: K7 itself is checked against 09:00 to 21:00, and a request asked for before 09:00 can still be sent before K7, so leaving it out gives no wrong offer. Judged acceptable; no finding. |
| 4 | Walk-in places reached only the caller | Still open (finding 2) | fix1 writes `plan_walkin_offer` rows with the place ids in `payload`, but nothing a client can call returns that payload: the Activity list returns title, body and url only, and the plan view does not carry the places. |

## Findings

1. [major] apps/api/src/modules/plans/loop.ts:369 K8 is still got round by moving the time (old major 2). fix1 caps the cutoff in `loopTimes` (stored deadline, K1 and K2 timers, view), but `evaluateLoop` decides with `v2.lockStep(loop.input, place)`, and `lockStep` and `isAtLockConfirm` call `cutoffOf(plan)` with no hold (`packages/huddle-engine/src/v2/plan.ts:269,292`). `loadLoop` sets `plan.cutoffOverride` only for a custom deadline. Checked with the built engine (scratch script, Nairobi time): plan made 4pm, table moved from 8pm to 9pm, live hold confirm-by 5:50pm. Timers and view say cutoff 5:30pm; the engine uses 6:00pm. `lockStep` at 5:30pm (capped K1), 5:45pm (capped K2) and 5:50pm (confirm-by) all return `{"action":"none"}`. `scheduleLoopTimers` already replaced the 6:00pm and 6:15pm timers, so no lock prompt and no lock ever comes: the plan is still open when the hold's confirm-by passes, which K8 exists to stop. A custom deadline set before the hold (fix1's known limit) has the same gap, because `cutoffOverride` is the stored, uncapped deadline. Suggested fix: in `loadLoop`, when a live hold exists, set `plan.cutoffOverride = v2.cutoffOf(plan, holdConfirmBy)` (or `min(cutoffOverride ?? K1, K7 - 20 min)`), so the engine, the timers and the view use one cutoff. Add a test that moves the window with a live hold, then runs the `plan.lock_confirm` job at the capped K2 and expects the plan `locked`.

2. [major] apps/api/src/modules/plans/booking-side.ts:261 The walk-in places still reach only the caller (old major 4). The ids are written only into `notifications.payload`. `services/notify/src/api.ts` `listActivity` returns `title`, `body`, `url`, never the payload, and `loopView` does not carry the places. The notify part's text for both rows (on `oracle/plg3n1`: "Walk-in places are on the plan", link `/walk-in`) promises a list no route returns. So after a member's "Problem at the door", or a `markTableLost(..., { by: null })` call from G7 or G8, the organiser is told to look at walk-in places and cannot see them. T25: "Offered together: ... walk-in places." Suggested fix: put the walk-in place ids on the plan view while the plan is `locked` after a loss (for example `loop.walkIn: { placeIds, lostBookingId }`, computed from the latest `cancelled_by_venue` booking, or stored on the plan), so the `/walk-in` link has something to show. Test that the organiser's plan view lists them after a member's door tap and after `markTableLost` with `by: null`.

3. [minor] apps/api/src/modules/plans/loop.ts:17 The branch does not merge cleanly with main. `git merge-tree` reports content conflicts in `apps/api/src/modules/plans/loop.ts` (the import line and the end of `loopView`: main adds `card: await planCard(tx, loop.row, callerId)` and a `callerId` argument) and `packages/contracts/src/plans.ts` (main adds `PlanCard` and `PlanLoop.card`). Both are additive: keep both sides. `routes.ts` (Tilly's pick) and `contracts/src/routes.ts` merge cleanly, and main's Tilly pick only makes a new plan, so it does not move a plan's time round K8. Suggested fix: the merge keeps both sides; take `callerId` into `loopView` (it also makes finding 5 easy).

4. [minor] apps/api/src/modules/plans/booking-side.ts:250 On current main the T25 push is never sent. `services/notify/src/catalogue.ts` on main has neither `plan_table_lost` nor `plan_walkin_offer`, and the worker marks a row of an unknown type `failed` with `unknown type` (`service.ts`, `decideStep`). `oracle/plg3n1` adds both (with `planCap: "outside"` and `ignoresQuiet: true` for `plan_table_lost`) but is not on main. Suggested fix: merge `oracle/plg3n1` into main before this part, and say so in the hand-over and STATUS.md; then drop `urgent: true` from the payload (the catalogue flags do the bypass) and use the shared `PLAN_NOTIFICATION_TYPES` ids.

5. [minor] apps/api/src/modules/plans/booking-side.ts:103 Privacy: `hold_tonight` tells every member of plan B that the organiser (or the crew) holds a table tonight on another plan, one they may not be in (old minor 7). Suggested fix: once `loopView` takes `callerId` (main), give the `hold_tonight` reason only to the organiser and co-organiser; others get `not_open` or no hold block.

6. [minor] apps/api/src/modules/plans/booking-side.ts:290 "Problem at the door" has no time guard (old minor 6). Anyone who is in can tap it at noon for an 8pm table: the confirmed table is marked `cancelled_by_venue`, the plan drops to `locked`, and the venue was told nothing. Main now has a check-in window (`CHECK_IN_OPENS_BEFORE_MS`, 60 minutes before the table, in `bookings/self/routes.ts`). Suggested fix: allow the door route only inside that same window; earlier, refuse with "Use They cancelled on us".

7. [minor] apps/api/src/modules/plans/booking-side.ts:223 "Problem at the door" after someone checked in leaves the table on record. `loseTable` looks only for `state = 'confirmed' and arrived_at is null`. On main, "We're here" moves the booking to `completed` with `arrived_at`. If one friend checked in and then the door says no, the plan goes back to `locked` but the booking stays `completed` (checked in), the push carries `bookingId: null`, and the night later counts as a visit. Suggested fix: on the door route, also take the plan's latest `completed` booking with `arrived_at` inside the check-in window, or refuse with a clear message once someone has checked in.

8. [minor] apps/api/src/modules/plans/booking-side.ts:226 A loss reported by the system is logged as a user change (old minor 8). `changeBooking` always writes cause `user` to the booking log; `plan_changes` says `system` when `by` is null. Suggested fix: let `changeBooking` take the cause and pass a system cause from `loseTable` when `by` is null.

9. [minor] apps/api/src/modules/plans/booking-side.ts:224 T25's "Offered together: the next place, a call script, walk-in places" is one-third met (old minor 9). Only walk-in ids are returned; the next place and G4's call text are not. Suggested fix: add the next-place pitch id and the call-script pointer to `TableLostResponse`, or record it as open work for G6 in STATUS.md.

10. [low] apps/api/src/modules/plans/booking-side.ts:1 The file layout differs from G3-PARTS (plg3x2 names `plans/table-lost.ts` and its own test file); everything is in `booking-side.ts` and one test file (old low 10). Suggested fix: one line in the hand-over or STATUS.md for the integrator.

11. [low] apps/api/src/modules/plans/booking-side.ts:249 The card message says "The plan is back to choosing." The plan is `locked` on the same place, and main's card now says "Waiting on <organiser> to book." (old low 11). Suggested fix: "The table is gone. Pick another place or walk in nearby."

## Checks for this round (decision 144 (6))

- Definition of done with a test per edge case: present in the build brief (pasted in this review's brief), each tested in `plans-booking-side.test.ts`. fix1 added tests for the moved time, the closing hold offer and the walk-in rows.
- Builder ran tests and lint and pasted the output: yes, in `plg3x-build.md` (typecheck, lint, contracts, route-table, coverage) and `plg3x-fix1.md` (the three database files, 62 of 62, plus 29 more).
- Self-check against the brief with known limits: present in both hand-overs.

## What is right (checked, no finding)

K7 is K1 plus 20 minutes (shape D: K4 plus 20) through `v2.k7HoldConfirmBy`; one hold per plan and per crew (else organiser) per night; the route guard on a new deadline with a live hold (K8 at the route); head count after the lock limited to organiser or co-organiser, ended plan refuses, flag measured from the count the venue was given; the table-lost routes lock the plan row, refuse anything but `booked`, a stranger gets 404. Nothing is sent to a venue. No personal data in fixtures, no secrets, no hard-coded paths, no workflow change, no vendor name.

## Tests

Run in this session (after `pnpm install --frozen-lockfile` and building `@tonightly/huddle-engine`, `@tonightly/geo`, `@tonightly/contracts`):
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/contracts --filter @tonightly/api lint`: pass (`eslint .`, no findings).
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`: pass, `Test Files 2 passed (2)`, `Tests 11 passed (11)`.
- Engine check for finding 1 (scratch script against the built `huddle-engine`, not committed): cutoff with hold 5:30pm, engine cutoff 6:00pm; `lockStep` returns `{"action":"none"}` at 5:30pm, 5:45pm and 5:50pm.
- `apps/api`: `test/contract/plans-booking-side.test.ts`: NOT RUN. Tried with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL` pointed at a local port: `connect ECONNREFUSED`, 23 of 23 failed at setup. This container has no Docker daemon (`docker ps`: no `/var/run/docker.sock`) and no PostGIS or pgvector package (`apt-cache policy postgresql-16-postgis-3` finds nothing); building them from source as fix1 did would pass the 15-minute limit. `plans-lifecycle.test.ts` and `bookings-self.test.ts`: NOT RUN, same reason.

Not run is not counted as passed. fix1's 62 of 62 stands as the builder's evidence, but this round cannot end on it, and the two majors need code changes anyway.

Tests: fail
Verdict: fix needed
