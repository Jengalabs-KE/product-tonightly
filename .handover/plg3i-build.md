Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high

What I did: "We're here", "Yes, we went", booking check-in and a light guest's "We're here" now end the plan through `plans/happened.ts`.
A signed-in member gets one visit row; a light guest gets none. Committed, not pushed (server part).

## BEFORE MERGE: one test outside my list is now red
`packages/contracts/test/guests.test.ts` expects five guest routes; there are now six. This is caused by this part.
`pnpm --filter @tonightly/contracts test`: `Tests 1 failed | 11 passed (12)`, `to have a length of 5 but got 6`.
I did not touch the file (not on my list). The exact change:
- line 5: `"are five public routes in the contract, none with a user token"` to `"are six public routes ..."`
- line 7: `expect(names).toHaveLength(5);` to `expect(names).toHaveLength(6);`

## Files changed
- `apps/api/src/modules/plans/happened.ts` (new)
- `apps/api/src/modules/night/routes.ts`
- `apps/api/src/modules/bookings/self/routes.ts`
- `apps/api/src/modules/guests/routes.ts` (added to the list in chat)
- `packages/contracts/src/guests.ts` (added to the list in chat): new route `hereGuestPlan`, `POST /guest/plans/:linkCode/here`
- `apps/api/test/contract/plans-happened.test.ts` (new)
- `apps/api/test/contract/bookings-self.test.ts` (one test added)
- `apps/api/test/contract/wiring2.test.ts` (one assertion moved, see "What is left or risky")
- `apps/api/test/guests/guest-routes.test.ts` (two tests added)

Wiring files touched:
- `night/routes.ts`: calls `markHappened` from "We're here" and from "Yes"; locks the plan row for those two taps. The night module is workstream B16's (open decision D7).
- `bookings/self/routes.ts` (G4's, also edited by plg3t): one import, `export` added to `stopSelfChecks`, and the status line in `checkInBooking` replaced by the `markHappened` call. Three small places.
- `guests/routes.ts`: one import and one handler at the end of `guestHandlers`.
- `contracts/src/guests.ts`: one route at the end of `guestRoutes`, and the rules comment.

## Tests run and result
Database: the local Supabase Postgres, in my own database `tonightly_plg3i`, freshly built, then run with `TEST_DB_REUSE=1`; dropped afterwards.
- `pnpm turbo run lint typecheck --filter=...@tonightly/contracts` (contracts, api, mobile, notify, web): `Tasks: 16 successful, 16 total`
- Whole API suite, `pnpm --filter @tonightly/api test`, final code:
  `Test Files 1 failed | 29 passed (30)`, `Tests 3 failed | 343 passed (346)`
  This includes plans-happened, bookings-self, plans-lifecycle, route-table, wiring2 and the guest tests, all passing.
  The 3 failures are in `test/contract/linkouts.test.ts` (counts 7 for 6, 21 for 30, 21 for 25). They are not from this part:
  the same 3, with the same numbers, happened with the two original route files restored (before the guest route). Not fixed.
- `pnpm --filter @tonightly/contracts test`: 1 failed, 11 passed (see "BEFORE MERGE").
- Not run: mobile, web and notify tests (only lint and typecheck for them; this part adds one route and changes none).
- GitHub Actions: not run.

Mistake to know about: at about 01:21 EAT on 4 Dec, my comparison run left out `TEST_DB_REUSE=1`, so the test set-up
dropped (with force) and rebuilt the SHARED default test database `tonightly_api_test`. Another session
(`pdes90-fix1-a1`) had started a `linkouts` test run at 01:20:19 and was probably using it. If that session or any other
saw odd failures around 01:21, it should re-run them. I saw no sign of other data being touched.

## Self-check against the brief
- "We're here" on a `locked` plan with no booking: happened, one `self` visit, no pending `plan_expire`: yes. plans-happened "We're here on a %s Plan" (locked, booking, booked).
- Second tap writes no second row; another member writes their own: yes. "a second tap writes no second row", and "taps at the same moment".
- "Yes, we went" does the same: yes. "Yes the next morning does the same as We're here".
- "No" changes neither plan nor visits: yes. "No changes neither the Plan nor visits".
- A plan that is not decided refuses both routes: yes. "a %s Plan refuses both routes" (voting, cancelled, expired).
- Unanswered self-route booking closed `completed`, `user_reported`, self-checks stopped: yes. "an unanswered self-route booking is closed" (both taps).
- Booking check-in still ends the plan, now with a visit row: yes. bookings-self "ends the night with a visit row".
- Hand-over says `finished` and is pushed: finished and committed; not pushed (server part, never push).
- Added in chat, guest "We're here" ends the plan with no visit row: yes. guest-routes "a guest's We're here" (two tests).

## Known limits
- The visit is for the plan's decided pitch, as the brief says, even if the booking was at another place.
- A member's first visit row stays as it is: a later booking check-in does not change its evidence from `self` to `booking`.
- "No" after "Yes" leaves the visit row and the plan `happened`.
- A booking closed by "We're here" has no arrival time: it shows "Ended", and a later check-in on it is refused (409).
- Only self-route attempts nobody answered are closed. Agent attempts, drafts waiting for the organiser's OK and
  confirmed tables are left as they are.
- One row per member per plan relies on the plan row lock; the database has no unique rule for it.
- A guest's tap is not recorded against the guest, so "who is here" does not show them.
- The guest web page has no "We're here" button yet; its route list (`apps/web/app/(guest)/_lib/guest/contract.ts`) does not name the new route.

## What is left or risky
- The red contracts test (top).
- RISK, review as major: on a decided RSVP plan the link still takes joins. So anyone holding the link can join and at once
  tap "We're here", ending the plan for everyone, even days before. (From reading the code; no test of this path.)
  A time guard (for example, only from a few hours before the table time) would close it. Needs a decision.
- No time guard for members either (T11 gives none; none added). One early "We're here" ends the plan: it can no longer be
  cancelled, a pending booking can no longer be answered or approved, an unanswered one is closed as `completed`, guest
  answers on an RSVP plan close, and the visit is dated the day of the tap.
- T11 says "anyone in". A guest must be in and approved. The member night routes accept any approved member, also one who
  said "out" or has not answered, and such a tap now ends the plan. I added no check there; say if there should be one.
- Behaviour change: after "We're here", "Did you go?" is accepted before the table time, because the plan has happened
  (the route's existing rule). The `wiring2` test expected a refusal there; I moved that check to before the tap.
- `plans/happened.ts` and `bookings/self/routes.ts` import each other. It is safe because neither uses the other at
  load time (noted in the file). I did not run a test that loads the bookings file first; the order is not expected to matter.
- Seen, not changed: `src/app.ts` does not mount the self booking routes, so booking check-in is reachable only in tests.
- Notifications (review major 2): this part adds and sends none, so there is no type to use and no plg3n2 TODO.

## Founder said
- 2026-12-04 01:01 EAT (time I logged it; typed into this chat, signed "Orchestrator"), word for word:
  "Orchestrator, from the G3 plan review (major 3): this part owns the guest's 'We're here ends the plan'; plg3g2 will not build it. Also major 2: use only notification types plg3n1 adds to the notify catalogue; otherwise leave a TODO naming plg3n2."
- What I changed because of it: the guest part became this part's work. Nothing changed for notifications.
- 2026-12-04 01:45 EAT (time I logged it; same chat, signed "Orchestrator"), word for word:
  "Orchestrator: yes, add packages/contracts/src/guests.ts and apps/api/src/modules/guests/routes.ts to this part and build the guest We're here route as your hand-over describes (plg3g2 left it to you on purpose), with a test; then update the hand-over to Status: finished. Use TEST_DB_REUSE=1 for DB tests."
- What I changed because of it: added those two files to this part, built the guest route as described, with tests; DB tests ran with `TEST_DB_REUSE=1`; status is now `finished`.
