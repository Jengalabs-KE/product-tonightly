Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: New route `movePlan` (`POST /plans/:planId/move`) and `plans/move.ts`: the organiser moves a live group-loop plan to a new date and window; everyone but the organiser is asked again; places, votes and the booking rules follow plan/12 2.5.
A live self booking is never moved silently: the first call returns the change text and changes nothing; `venueSaid: "yes"` moves plan and booking together; `"no"` changes nothing.
No migration and no G2 change. Brief's step 1 re-read: `git fetch origin oracle/g3split` worked. The newer G3-PARTS text matches the brief, with one addition: the part "writes only `plan_place_changed`", so I write that type (see below).
Files changed:
- apps/api/src/modules/plans/move.ts (new)
- apps/api/src/modules/plans/routes.ts (wiring only)
- packages/contracts/src/plans.ts (`MovePlanBody`, `MovePlanResponse`)
- packages/contracts/src/routes.ts (`movePlan`)
- apps/api/test/contract/plans-move.test.ts (new)
- .handover/plg3m1b-build.md
Wiring files touched: apps/api/src/modules/plans/routes.ts (two lines: `import { moveHandlers } from "./move";` and `...moveHandlers,` in `planHandlers`, the same way `forkHandlers` is wired); packages/contracts/src/routes.ts (one route entry).
Tests run and result:
- Test database: local Postgres 16 on port 54422, database `tonightly_api_test`; PostGIS from apt; pgvector 0.8.0 built from source; stand-in `auth`, `realtime`, `vault` schemas and roles; all 59 migrations applied. Set-up kept outside the repo.
- `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/plans-move.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-timers.test.ts test/contract/bookings-self.test.ts test/route-table.test.ts test/coverage.test.ts`: pass. `Test Files  7 passed (7)`, `Tests  96 passed (96)` (11 of them in plans-move.test.ts).
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. `Test Files  3 passed (3)`, `Tests  23 passed (23)`.
- `pnpm --filter @tonightly/api lint` and `typecheck`: pass. `pnpm --filter @tonightly/contracts lint` and `typecheck`: pass. `@tonightly/admin` and `@tonightly/notify` typecheck: pass.
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: could not run here (turbo fails with "Exec format error" on this box), so I ran the same scripts per package, as above.
- `@tonightly/web` and `@tonightly/mobile` typecheck fail here with errors about unbuilt sibling packages (`@tonightly/ui-web/v2`, `@tonightly/analytics`: no `dist` on a fresh clone). None mention plans or the new route; my contract change only adds exports and one route. Not caused by this part.
Self-check against the brief:
- "open plan moves": test of that name. Pitch and vote counts are equal before and after; the new cutoff is in the future and later than the old one; exactly one `plan_deadline` and one `plan_lock_confirm` are pending, both after every old timer's time and before the new table time (the old ones are marked `replaced`); one `date` change row; one `moved` plan message.
- "everyone is asked again": co-organiser, an In friend, an Out friend and a light guest are all `invited` with no `answered_at`; the organiser stays `in`; the old day's `cant` rows in `plan_availability` are gone; the friend's own view shows `myState` = `invited`.
- "locked and rsvp plans move": a locked shape A plan stays `locked` on the same pitch with no K1 or K2; a shape D plan stays `locked` with a later `rsvp_by` and one K4 timer due at it.
- "night timers move": K13 is at table minus 2 h and K22 at table plus 48 h, for the new table time; the old two are replaced.
- "booked gives the text": no `venueSaid` gives `moved: false` and text with the code, "for 4" and the table name. A snapshot of plan, members, bookings, booking log, timers and counts of notifications, booking messages, agent actions and bookings is identical before and after.
- "venue answers": `"no"` leaves the same snapshot; `"yes"` moves the plan window and the booking's `requested_slot` and `confirmed_slot`; the state and plan status stay `booked`; exactly one new booking log row (`what` = `moved`, `confirmed` to `confirmed`).
- "handed off booking": same flow on a `handed_off` booking with plan `booking`; `confirmed_slot` stays null; K13 follows the new table time.
- "refusals by booking": an agent booking, a hold, a walk-in, a booking waiting for the organiser's OK and a checked-in booking each give 409 with and without `venueSaid`, and a full snapshot is unchanged.
- "only the organiser": co-organiser and member get 403, a stranger gets 404, nothing changes, and the organiser can then move.
- "refusals by plan": cancelled, expired and happened give 409 `plan_closed`; a pre-loop plan gives 400; shapes B and C give 409 with "time choices"; nothing changes.
- "windows and old cutoff": a window already over, one over 18 hours, a date that is not the window's day, and the same time as now are each 400 with nothing changed; an organiser's own cutoff (set with `updatePlan`) is dropped by the move and K1 takes over (`custom_deadline` gone; deadline equals the new `plan_deadline` timer).
- Hand-over says `Status: finished` and is pushed.
Known limits:
- Brief's design, because no schema change is allowed: one route, `venueSaid` for the second call. Response is the plan view plus `messageToSend` and one extra field, `moved` (true only when the Plan now has the new day), so the app can tell "waiting for the venue" from "moved".
- `venueSaid` with no live booking is refused (400) rather than ignored, so a "no" is never taken as a move.
- Named guests the organiser added (no link, so they cannot answer) keep their `in` state; the brief said guests are asked again, but with no way to reply they would only drop out of the head count. Light guests and claimed names (anyone with a link) are set to `invited`.
- `plan_availability` rows are deleted entirely (not only `cant`), so no answer about the old day shows as "answered".
- A new window that makes the cutoff K1 fall in the past on a very near day gets no K1 timer (as `scheduleLoopTimers` already does); the stored deadline is then in the past. Same as creating a plan that close to the time.
- The date must equal the window start's date in the city's time or in UTC.
- Notification: the group (members except the organiser) gets `plan_place_changed` with payload `{ planId, change: "date", planDate }`, sent only when the Plan really moves (not on the text-only call). The words say "The plan changed" and, on an open plan, fall back to "The place changed. See the plan." TODO(plg3n2): a date-change type with its own words; I did not invent a name.
What is left or risky:
- `plans/timers.ts` (off limits): K13 and K4 send once per plan (`alreadySent`), so a walk-in offer or RSVP prompt already sent for the old day is not sent again for the new one. Fix there: key `alreadySent` on the table time or on a move counter (for example `payload ->> 'tableTime'`) instead of the plan id alone.
- G4's K12 "Did they say yes?" checks (`booking_selfcheck`, set in `bookings/self/routes.ts`, off limits) stay at their old times after a `venueSaid: "yes"` move of a `handed_off` booking. No handler for that kind exists yet, so nothing fires wrongly today; when it does, it should read the booking's new slot (and stop and re-arm on the `moved` log row).
- Shapes B and C refuse with a plain message. The spec does not say what happens to time slots on a move; that needs a product decision (clear slots and ask again, or shift them by the same days).
- A `confirmed` booking's venue answer is the organiser's word ("They said yes"); nothing checks it with the venue, as in G4's other self-route taps.
- `booking_events.cause` for the move row is `user` (as `changeBooking` writes it).
Blocked on (only if blocked): n/a

## Founder said
nothing
