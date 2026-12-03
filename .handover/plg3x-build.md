Status: finished
Model and effort I ran as: sonnet, high
What I did: New `plans/booking-side.ts` holds the plan's side of booking. `loopView` now returns the hold offer with its K7 time and the head count against what the venue was given. `updatePlan` guards the cutoff with a live hold (K8) and saves a head-count change after the lock. Two new routes, "They cancelled on us" and "Problem at the door", send a booked plan back to `locked` (T25) through one exported function, `markTableLost`, for G7 and G8 to call later.
Files changed:
- apps/api/src/modules/plans/booking-side.ts (new)
- apps/api/src/modules/plans/loop.ts (`loopView` only, plus one import)
- apps/api/src/modules/plans/routes.ts (`updatePlan`, the handler list, one import line)
- packages/contracts/src/plans.ts (`PlanLoop.hold`, `PlanLoop.venueHeadCount`, `TableLostResponse`)
- packages/contracts/src/routes.ts (`tableLostByVenue`, `tableLostAtDoor`)
- apps/api/test/contract/plans-booking-side.test.ts (new)
- .handover/plg3x-build.md
Wiring files touched: packages/contracts/src/routes.ts (two routes); the `planHandlers` list in apps/api/src/modules/plans/routes.ts. `apps/api/src/app.ts` needed no change (it already spreads `planHandlers`).
Tests run and result:
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (no errors). I first built `@tonightly/huddle-engine` and `@tonightly/geo`, which the API imports.
- Same with `lint`: pass (eslint, no findings).
- `packages/contracts`, `npx vitest run`: pass. "Test Files 2 passed (2), Tests 12 passed (12)".
- `apps/api`, `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`: pass. "Test Files 2 passed (2), Tests 11 passed (11)". The coverage test confirms both new routes are called by my tests and have handlers. `TEST_DB_REUSE=1` skips the database build, which these two tests do not need.
- `apps/api/test/contract/plans-booking-side.test.ts`: NOT RUN. `plans-lifecycle.test.ts` and `bookings-self.test.ts`: NOT RUN. Reason: the cloud container has no Docker daemon (`docker ps` cannot reach `/var/run/docker.sock`), the Postgres 16 server here has no PostGIS (`apt-get install postgresql-16-postgis-3`: "Unable to locate package"), and the migrations need PostGIS and the Supabase schemas. I did not go past the 15 minutes the brief allows. These tests run on the server. The test file typechecks and lints.
Self-check against the brief:
- Hold offer, K7 5:50pm for a plan made 4pm for 8pm, none for 6:30pm (test "hold offer"): `holdOffer` in booking-side.ts uses `v2.k7HoldConfirmBy` (K1 + 20 min, inside K6). I checked the times by hand: made 4pm gives K1 5:30pm and K7 5:50pm, which is inside K6 (9:00 to 21:00 and not within 2 hours of 8pm). Made 6:30pm gives K1 6:50pm and K7 7:10pm, which is inside 2 hours of the table, so no offer. The test sets the plan's creation and table time to those values in Nairobi time. Not run, so not proven by a green test.
- One hold a night (test "one hold a night"): `has_hold` for this plan's live hold; `hold_tonight` for another plan of the same crew, or of the same organiser when there is no crew. A plan of another crew is not blocked, and a released hold stops blocking. Not run.
- K8 (test "K8"): `guardCutoff` is called from `updatePlan` when a deadline is sent. With a live hold (`intent = 'hold'`, state not final) a cutoff later than `confirm_by` minus 20 minutes gets a 409 that names the latest time. The latest time itself is accepted. With no hold, or a released one, the cutoff is free. Not run.
- Head count (test "head count"): after the lock, a body with only `headCount` is saved by the organiser or co-organiser (member 403, stranger 404, ended plan 409 `plan_closed`). The venue count is the party size of the plan's latest asked-for table that has not ended (a `confirmed` table counts). A difference of 1 gives `needsMessage: false`, 2 or more gives `true`, and before any table is asked for `venueHeadCount` is null. Two changes of 1 (6 to 7 to 8) end flagged. The test also checks that no booking message, agent action or booking log row is written. Other fields after the lock still get 409 as before. Not run.
- Table lost (test "table lost"): `tableLostByVenue` (organiser or co-organiser) and `tableLostAtDoor` (anyone who is in). On a `booked` plan: the booking becomes `cancelled_by_venue` through `changeBooking` (one log row, `what` is `they_cancelled_on_us` or `problem_at_door`), the plan goes to `locked`, the card label becomes "Cancelled" and the plan no longer says booked, the organiser and co-organiser each get a `plan_table_lost` notification row, and `walkInPlaceIds` returns up to 5 live walk-in places in the same city, nearest the lost place first. Any other plan state gets 409, so a second tap changes nothing. Not run.
- Hand-over written, `Status: finished`, pushed (this file).
Known limits:
- The API contract tests did not run here (see above). Expect to fix small things when they first run on the server, for example the made-up `venue_messaging_optins` rows in the test or a column name in the new SQL.
- The hold-offer number check uses `venue_messaging_optins.desk_confirmed_at` (G2 migration, on this branch), with `opted_out_at is null`, not paused and not `wrong_number`. Nothing sets `desk_confirmed_at` yet, so in real data no hold is offered until the desk records a number.
- K24 desk hours are left out. There is no flag that says a person stands in for the agent, so I did not invent one.
- Walk-in places are the nearest live `booking_method = 'walk_in'` places in the plan's city. They are not filtered by head count: no capacity data is used.
- The push goes to the organiser and the co-organiser even when one of them is the person who tapped, so both always get the row. The payload carries `urgent: true`; the notify service has to honour the bypass of the message cap and quiet hours (GD-16).
- Only after the lock may the co-organiser change the head count. Before the lock the existing rule stays (organiser only). A head-count change after the lock bumps `state_version`.
- The way back also stops these timers on the plan and booking if they exist: `still_on_check`, `booking_selfcheck`, `booking_complete`, `hold_confirm_by`.
- Commits: `booking-side.ts` was written whole, so it landed in the first commit with the hold offer; the next three commits only wire K8, the head count and the T25 routes into `routes.ts` and the contract.
What is left or risky:
- Notification type name: I used `plan_table_lost`, the name the brief gave. It is not in `services/notify/src/catalogue.ts` on this branch (`plan_lock_prompt` is not either). The review note says to use only type names plg3n1 adds. TODO plg3n2: add `plan_table_lost` to the catalogue (urgent, outside the message cap and quiet hours) or tell me the name to use. There is a TODO comment at the insert in `booking-side.ts`. I did not edit `services/notify`.
- G7 and G8: call `markTableLost(tx, planId, { cause: "venue_cancelled" | "door_problem", by: userId | null })` from `apps/api/src/modules/plans/booking-side.ts` for the venue's own cancel and a K14 release. It takes the plan row lock itself and throws 409 when the plan is not `booked`. G8 should also update `bookings.party_size` when a head-count change is sent, since the flag is measured from it.
- "Offered together: the next place, a call script": only the walk-in places are returned. The next place is the existing "Pick another" (`repickLoop`) route and the call script is G4's `cancelText`; I did not wire either into the response.
- The app and web clients need the new `PlanLoop.hold`, `PlanLoop.venueHeadCount` and the two routes. Both fields are optional in the contract, so old clients keep working.
Blocked on (only if blocked): nothing.

## Founder said
nothing
