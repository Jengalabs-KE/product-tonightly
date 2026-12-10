Status: finished
Model and effort I ran as: opus, medium
Seat: mac-sprint-ps34 (Mac), branch mac/ps34-build-a1 from origin/oracle/ps34 cee1baed

## What I did
All five slices: decision rules plus a fixed-seed simulation (6000 groups, 0 hard limits broken); join-and-pitch, vote, Simply decide reject and confirm/book flow; T34/T35/T37 reminders, nudges, "Still coming?", headcount, pinned note and change alerts;
T43/T45 numbered venue request, time-out ladder, wrong-booking undo, server-enforced booking cap, no-show count and venue bookable line; T40 bill split with guests by link, "Paid in cash" and who has paid.
Commits: fe3ad3a3 (slice 1), 40bbdcde (2), 19fc1f7a (3), f4bfdcd0 (4), b51a3731 (5), then this hand-over.

## Files changed
- Engine: `packages/huddle-engine/src/v2/{flow,night}.ts` (new), `v2/decide.ts` (runner-up fix), `v2/ktable.ts` (FLOW_TIMES), `v2/index.ts`,
  `src/simulate-v2.ts` (new), `src/booking-trust.ts` (new), `src/index.ts`; tests `test/v2/{flow,night,simulate}.test.ts`, `test/booking-trust.test.ts`.
- API: `apps/api/src/modules/plans/{flow,night}.ts` (new), `plans/{loop,lock,routes,timers}.ts`, `votes/routes.ts`, `guests/routes.ts`,
  `bookings/self/trust.ts` (new), `bookings/self/routes.ts`, `squareup/routes.ts`.
- Agent: `services/agents/src/booking/ladder.ts` (new) and `ladder.test.ts`, `reply.ts` (numbered replies).
- Tests: `apps/api/test/integration/ps34-{group-flow,messages,booking-trust,bill-split}.test.ts` (new); `test/contract/{bookings-self,plans-cancel,plans-lifecycle}.test.ts`
  and `test/scenarios/driver.ts` adjusted for the new reminder and alert rows.
- Docs: `docs/product/04-group-decision.md` (two new sections: decision rules and simulation; after the decision).

## Wiring files touched
- `packages/contracts/src/{plans,routes,bookings,night}.ts`: additions only. New routes: rejectOption, nudgeFriends, answerStillComing, pinPlanNote,
  bookingTrust, undoSelfBooking, getGuestSquareUp, guestPaidSquareUp. New optional fields on PlanLoop, UpdatePlanBody, SquareUpLine; ShareAction gains `paid_cash`.
- `supabase/migrations/20261212210000_ps34_plan_rejects.sql`, `20261212210100_ps34_flow_messages.sql`, `20261212210200_ps34_squareup_cash_guests.sql`.
- `apps/api/src/worker/handlers.ts`: job `plan.still_coming`, TIMER_JOBS `reminder`. Timer kinds reuse `plan_nudge` and `reminder`, so the job_timers check is unchanged.
- `apps/api/src/app.ts`: not touched (the new handlers ride on the existing spreads).

## Tests run and result
- Engine (`pnpm --filter @tonightly/huddle-engine test`): `Tests  213 passed (213)`.
- Contracts: `Tests  26 passed (26)`.
- Agents, booking folder (`vitest run src/booking`): `Tests  1229 passed (1229)`.
- API, every file the diff touches (plans-cancel, plans-lifecycle, plans-timers, bookings-self, approvals-standing, wiring, wiring2, test/integration,
  sc-01, route-table, coverage, privacy/no-leak, test/guests), DB `tonightly_ps34`: `Tests  6 failed | 214 passed | 2 expected fail (222)`.
  Two of the six were mine: the tests fixed the reminder count at two, but after midnight only one fits before the cutoff. Fixed to allow one or two;
  re-run of those two files: `Tests  2 failed | 40 passed (42)`. What is left is the four below, all red on cee1baed.
- Lint and typecheck: contracts, huddle-engine, agents, api all clean (exit 0).

Already red on the starting commit cee1baed (baseline run of those files: `Tests  4 failed | 79 passed (83)`), not gating:
- plans-cancel "a checked-in plan and the end states refuse…": `expected 200, got 409 … "Check-in opens an hour before the table time."`
- plans-cancel "refuses on shape D…": `expected [ 'plan_expire', 'plan_rsvp_by', …(2) ] to deeply equal [ 'plan_rsvp_by' ]`
- plans-timers K13 "a plan locked inside 2 hours…": `expected 1796764659982 to be less than or equal to 1796764659896` (clock skew)
- plans-timers K13 "a table that moved later…": `expected { action: 'offered' } to match object { action: 'early' }`
- shapes-bc.test.ts (not touched, not re-run): 11 failures on cee1baed, "K13 is 2 hours before the table".

## Self-check against "Done when"
- Groups of 1, 3, 12 reach "It's on" with a confirmed booking by Simply decide and by the full vote: ps34-group-flow, six cases, pass.
- Vote decides only when all voted or time ends; join and pitch closes at the organiser's time: ps34-group-flow (pitchUntil, votes refused during pitch) and engine flow tests.
- A reject brings the second best; none left ends in `offer_new_options` with `open_vote` / `just_pick`: ps34-group-flow and engine flow tests.
- Every result has winner, reason, runner-up; only the organiser confirms or overrides (member lock 403): ps34-group-flow; the simulation checks it on every run (H3).
- Simulation from seed `ps34`, 6000 groups, 0 hard-limit breaks, every run ends with a next action (H4): engine simulate test; report in docs/product/04.
- T34/T35/T37: reminders once, only to those who owe; "no" changes headcount and offers a resize; note and change alerts reach Going and Maybe only: ps34-messages and engine night tests.
- T43/T45: never booked without the venue's reply (ladder L4 test over 8 hours of waiting; the self route says "Confirmed by you"); the ladder moves on at each time-out (ladder tests);
  undo works (ps34-booking-trust); the cap and the bookable line are enforced and served by the server (ps34-booking-trust).
- T40: shares add to the bill to the shilling with service charge and VAT in proportion (by-item, and an odd equal split); nobody but the payer marks someone else paid (403s): ps34-bill-split.
- Slices not done: none; all five are in.
- This hand-over says `Status: finished` and is committed.

## Known limits
- The ladder (`ladder.ts`) is a view over the state machine's own windows; the agent runtime does not yet call `ladder()` or read the venue's bookable line before sending.
  On this branch no API path starts an agent request, so the bookable line is served (`GET /plans/:planId/bookings/trust?placeId=`) and the cap and no-shows are enforced
  on the organiser's own bookings, but nothing yet stops an agent send to a venue that is not bookable.
- The venue's reply time comes from `booking_events`, which stamps its own time; the API test can only check the rate, so the timing rule is tested in the engine.
- A plan made late in the day gets one reminder instead of two (by design: past or too-close slots are left out).
- The guest's Square up shows members by user id (no names) and guests by first name. Named guests have no link token, so the collector marks them paid.
- `"2"` alone from a venue is not read by rules; it goes to the model reader, which asks which time.
- No new screens (as briefed): the app does not yet show the trust line, undo, cash or the guest Square up.

## What is left or risky
- Wire `ladder()` and `venueReplyRecord` into the agent's send path when the agent route lands in the API.
- App screens for the new routes (outside this brief).
- An early test run of mine went to the shared default DB `tonightly_api_test` before I set `TEST_DATABASE_URL`; it left a few made-up test rows there.
- A detached scratch worktree of cee1baed (used for the baseline run) is registered from my scratch folder; left in place ("remove nothing"). `git worktree prune` clears it once the scratch folder is gone.
- `flock` is not installed on this Mac; I used a small perl stand-in on the same lock file (note `flock-on-mac.md` in the shared notes folder).

## Founder said
nothing
