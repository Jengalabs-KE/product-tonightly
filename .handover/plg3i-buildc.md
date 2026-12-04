Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: carried attempt 1 (a192e792) onto current main by hand: `plans/happened.ts` (`markHappened`, the one place that ends a night), and wired "We're here", "Yes, we went", booking check-in and a light guest's "We're here" to it.
Added the seventh guest route `hereGuestPlan`. Kept main's check-in guards (In, closed plan, time window) and the "I'm home safe" chat line and notification as they are. Wrote the database tests (not run here).
`happened.ts` also stops every pending loop timer of the plan (K13 walk-in offer and K22 expiry), not only K22.

Files changed:
- apps/api/src/modules/plans/happened.ts (new)
- apps/api/src/modules/night/routes.ts
- apps/api/src/modules/bookings/self/routes.ts
- apps/api/src/modules/guests/routes.ts
- packages/contracts/src/guests.ts
- packages/contracts/test/guests.test.ts (six routes became seven)
- apps/api/test/contract/plans-happened.test.ts (new)
- apps/api/test/contract/bookings-self.test.ts (one test added)
- apps/api/test/contract/wiring2.test.ts (one check moved, see below)
- apps/api/test/guests/guest-routes.test.ts (two tests added)
- apps/api/test/scenarios/driver.ts (the walk now cancels K22 at the check-in)
- apps/api/test/scenarios/shipped-app.test.ts (two `it.fails` became `it`)

Wiring files touched (minimal edits; the night module is B16's and `bookings/self` is G4's, decision D7):
- night/routes.ts: import, a `forUpdate` flag on `decidedPlan`, `markHappened` after "We're here" and after "Yes". The home-safe code is untouched.
- bookings/self/routes.ts: one import, and the `setPlanStatus(..., "happened")` line in `checkInBooking` replaced by `markHappened`. `COLUMNS`, `isSelfRoute` and `stopSelfChecks` were already exported on main. `CLOSED` and `setPlanStatus` are still used elsewhere in the file, so no import went unused.
- guests/routes.ts: one import and one handler (`hereGuestPlan`) at the end.
- contracts/src/guests.ts: one route at the end of `guestRoutes` and one rules-comment line.

Tests run and result:
- `packages/contracts`: `npx vitest run test/guests.test.ts test/contracts.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  17 passed (17)`
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  10 passed (10)` (needed `@tonightly/huddle-engine` and `@tonightly/geo` built first; I built them)
- `pnpm --filter @tonightly/api typecheck`: pass (no output after `tsc --noEmit`)
- `pnpm --filter @tonightly/api lint`: pass (no output after `eslint .`)
- `pnpm --filter @tonightly/contracts typecheck`: pass
- `pnpm --filter @tonightly/contracts lint`: pass
- Module load check, run by hand with tsx: `plans/happened`, `bookings/self/routes`, `plans/loop`, `night/routes`, `guests/routes` each load as the first import with no error. See "What is left or risky" for `plans/timers`.
- GitHub Actions: not run. No full suite.

Database tests: written, none run, each: not run, needs the database
- apps/api/test/contract/plans-happened.test.ts (new): not run, needs the database
- apps/api/test/contract/bookings-self.test.ts (one test added): not run, needs the database
- apps/api/test/guests/guest-routes.test.ts (two tests added): not run, needs the database
- apps/api/test/contract/wiring2.test.ts (one check moved): not run, needs the database
- apps/api/test/scenarios/driver.ts and apps/api/test/scenarios/shipped-app.test.ts, used by the scenario tests sc-01, sc-04, sc-05, sc-06, sc-19, shapes-bc and shipped-app: not run, need the database. Not on the brief's list; I changed them because the new behaviour makes them fail otherwise (see below). Please include them in the DB gate.
- Named in the brief, not changed by me, but they cover code I changed: test/contract/bookings-self-checkin.test.ts, test/contract/night-homesafe.test.ts, test/contract/plans-lifecycle.test.ts: not run, need the database. By reading, they should still pass: check-in guards are unchanged; home-safe tests only call `nightHere` on a `booked` plan, which now ends as `happened`, and home-safe accepts `happened`.

Self-check against the brief (code reading; the database tests were not run):
- "We're here" on `locked` (also `booking`, `booked`) with no booking ends `happened`, writes one `self` visit, leaves no `plan_expire`: `nightHere` calls `markHappened`; `endNight` sets the status, bumps `state_version` once and marks every pending loop timer fired; `recordVisit` inserts when a decided pitch exists. Test: plans-happened "on a %s Plan with no booking".
- Second tap writes no second row; another member writes their own: `recordVisit` has a `not exists` on (plan, user); a happened plan runs no `endNight` again. Test: "a second tap ..." and "taps at the same moment" (the plan row lock makes them take turns).
- "Yes, we went" does the same: `nightWent` calls `markHappened` when `went` is true. It reads the plan under lock only for yes. Test: "Yes the next morning ...".
- "No, we didn't go" changes neither: no lock, no call. Test: "No changes neither the Plan nor visits".
- A plan not decided refuses both: `decidedPlan` still throws 409 first. Test: "a %s Plan refuses both routes" (voting, cancelled, expired).
- Unanswered self-route booking closed `completed`, `user_reported`, self-checks stopped: `endNight` does it (`stopSelfChecks`, then `changeBooking`). Test: "an unanswered self-route booking is closed".
- Booking check-in still ends the plan, now with a visit: `checkInBooking` calls `markHappened` with evidence `booking`. Tests: bookings-self "ends the night with a visit row ...", plans-happened "a booking check-in on a locked Plan ...".
- Light guest in and approved on a decided plan: `hereGuestPlan` checks decided (or already happened), `state = in`, `joinApproved`; calls `markHappened` with no user, so no visit; others get 409; no token 401; link gone 404. Tests: guest-routes "a guest's We're here" (two tests).
- Main's check-in guards and home-safe unchanged: I did not edit those lines (diff shows only the one replaced line and an import). Tests unchanged.
- Seventh guest route in the contract: `hereGuestPlan` added; `guests.test.ts` expects 7. Run here: pass.
- Hand-over `Status: finished` and pushed: yes (this file).

Changes caused by main's new behaviour (found by reading the tests against the code):
- plans-happened "a confirmed table ..." (attempt 1 expected a later check-in to work): main's check-in now refuses a finished plan (409 plan_closed). I changed the test to expect that, and added a test where a member's booking check-in ends a locked plan with a `booking` visit and no pending `plan_expire` (slots set to now, for the check-in window).
- scenarios/driver.ts: after a check-in K22 is now stopped by the night itself, so the walk cancels K22 (as `tests/scenarios/sc-21-30.test.ts` does: `go("T11").cancel("K22")`) and `bookAndGo` no longer fires K22.
- scenarios/shipped-app.test.ts: "We're here moves the plan to happened" and "the check-in writes a visits row" were recorded gaps (`it.fails`). They are fixed now, so they became normal tests. The booking-route-not-mounted gap stays `it.fails`.
- wiring2 "the night": the "Did you go? too early is 409" check moved before the "We're here" tap, because the plan has happened after the tap and the route accepts it then (its existing rule).

Known limits:
- The visit is for the plan's decided pitch even if the booking was at another place; none decided: plan ends, no row.
- A member's first visit row stays; a later booking check-in does not change `self` to `booking`.
- "No" after "Yes" leaves the visit row and the plan `happened`.
- A booking closed by "We're here" has no arrival time ("Ended"); a later check-in on it is refused.
- Only unanswered self-route attempts are closed. Agent attempts, drafts waiting for the organiser's OK and confirmed tables are left as they are.
- One visit per member per plan rests on the plan row lock; the database has no unique rule.
- A guest's tap is not recorded against the guest.
- No notification is added or sent. The `plan_happened` pilot event (in the pilot events migration) is not sent from here; it was not in this part's files.

What is left or risky (open points from attempt 1, checked against current main; no rule added):
1. RSVP plan, decided from the start: anyone with the link can join (guest `takesIn` accepts decided plans) and at once tap "We're here", ending the plan for everyone, even days before. Main's booking check-in has a time window; the guest route and member night routes do not. Still true on main.
2. The member night routes have no time guard (`nightHere`, `nightWent` yes). Main's check-in allows 60 minutes before to 4 hours after the table time. One early tap now ends the plan: it can no longer be cancelled, and unanswered self bookings close as `completed`.
3. The member night routes accept any approved member, also one who is out, invited or maybe (`requireMember` only checks `join_approved`). Main's check-in requires `In`. T11 says "anyone in". A guest route does require in and approved.
4. The guest web page (`apps/web/app/(guest)/_lib/guest/`) has no "We're here" button, and the route list in its `contract.ts` header names neither `here` nor `claim`. Not touched (off limits).
5. `apps/api/src/modules/plans/timers.ts` fails to load when it is the very first import (`Cannot access 'LOOP_TIMER_KINDS' before initialization`, because `loop.ts` uses it at load time inside an import cycle with `bookings/self/routes`). I checked that this also happens on the base commit 62b018c without my change, so it is not from this part, and I did not fix it (needs `loop.ts`, off limits). Nothing in the app loads it first today. My new import of `plans/timers` from `happened.ts` does not make it worse (every other entry point loads).
6. Seen, not changed: `src/app.ts` does not mount the self booking routes, so booking check-in is reachable only in tests (the shipped-app scenario still records this).

## Founder said
Nothing typed in this session.
Carried from attempt 1 (quoted in my brief, so already known to the orchestrator): 4 Dec 01:01 EAT and 01:45 EAT, "this part owns the guest's 'We're here ends the plan'" and "add packages/contracts/src/guests.ts and apps/api/src/modules/guests/routes.ts ... build the guest We're here route". I followed both: the guest route and its contract line are built; no notification types are added or used.
