Status: blocked
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high

What I did: A member's "We're here", "Yes, we went" and booking check-in now end the plan through `plans/happened.ts` and write their visit.
The member part is built, tested and committed. The light guest's "We're here", added to this part in chat, is NOT built: it needs two files outside my list.

## Blocked on
The orchestrator note gives this part the guest's "We're here ends the plan". There is no guest route for it yet (`oracle/plg3g2` has not added one).
The brief's file list does not include the two files it needs, and the brief says guest routes are off limits. I did not touch them.
Reply with one of: (a) add the two files to this part's list and I build it; (b) give it to another part, and this part can be marked finished.
`markHappened` already works without a user (tested), so the guest route is small.

Files needed and the exact change:
1. `packages/contracts/src/guests.ts`, in `guestRoutes`:
```ts
hereGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/here", access: "public", limit: "write", params: GuestLinkParams,
  response: GuestCard, status: 200, summary: "A guest's \"We're here\" (header x-guest-token). The plan has happened; no visit is kept." }),
```
2. `apps/api/src/modules/guests/routes.ts`: import `markHappened` from `../plans/happened` and add to `guestHandlers` (not compiled or tested):
```ts
hereGuestPlan: handler("hereGuestPlan", ({ deps, params, c }) =>
  deps.db.service(null, async (tx) => {
    const p = await loadPlan(tx, params.linkCode, true);
    const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
    if (!g) throw badToken();
    if (!DECIDED.includes(p.status) && p.status !== "happened") throw conflict("conflict", "This plan isn't decided yet.");
    if (g.state !== "in" || !g.joinApproved) throw conflict("conflict", "Only people who are in can say they're here.");
    await markHappened(tx, { planId: p.id, userId: null, evidence: "self" });
    return buildCard(tx, { ...p, status: "happened" }, g);
  })),
```
Tests go in `apps/api/test/guests/` (already allowed). The button on the guest web page is separate work; I did not look for its files.

## Files changed
- `apps/api/src/modules/plans/happened.ts` (new)
- `apps/api/src/modules/night/routes.ts`
- `apps/api/src/modules/bookings/self/routes.ts`
- `apps/api/test/contract/plans-happened.test.ts` (new)
- `apps/api/test/contract/bookings-self.test.ts` (one test added)
- `apps/api/test/contract/wiring2.test.ts` (one assertion moved, see "What is left or risky")

Wiring files touched:
- `night/routes.ts`: calls `markHappened` from "We're here" and from "Yes"; locks the plan row for those two taps. The night module is workstream B16's (open decision D7).
- `bookings/self/routes.ts` (G4's, also edited by plg3t): one import, `export` added to `stopSelfChecks`, and the status line in `checkInBooking` replaced by the `markHappened` call. Three small places.

## Tests run and result
Database: the local Supabase Postgres, in my own database `tonightly_plg3i` (dropped afterwards).
- `pnpm --filter @tonightly/api typecheck`: pass. `pnpm --filter @tonightly/api lint`: pass. (Both re-run after the last edit.)
- `vitest run` on plans-happened, bookings-self, plans-lifecycle, route-table, wiring2, fresh database, final code:
  `Test Files 5 passed (5)`, `Tests 83 passed (83)`
- Whole API suite, `pnpm --filter @tonightly/api test`, fresh database (before a comment-only edit):
  `Test Files 1 failed | 29 passed (30)`, `Tests 3 failed | 341 passed (344)`
  The 3 failures are in `test/contract/linkouts.test.ts` (counts 7 for 6, 21 for 30, 21 for 25). They are not from this part:
  the same 3, with the same numbers, happen with the two original route files restored. Not fixed.
- GitHub Actions: not run.

Mistake to know about: at about 01:21 EAT on 4 Dec, my comparison run left out `TEST_DB_REUSE=1`, so the test set-up
dropped (with force) and rebuilt the SHARED default test database `tonightly_api_test`. Another session
(`pdes90-fix1-a1`) had started a `linkouts` test run at 01:20:19 and was probably using it. If that session or any other
saw odd failures around 01:21, it should re-run them. No other data was touched.

## Self-check against the brief
- "We're here" on a `locked` plan with no booking: happened, one `self` visit, no pending `plan_expire`: yes. plans-happened "We're here on a %s Plan" (locked, booking, booked).
- Second tap writes no second row; another member writes their own: yes. "a second tap writes no second row", and "taps at the same moment".
- "Yes, we went" does the same: yes. "Yes the next morning does the same as We're here".
- "No" changes neither plan nor visits: yes. "No changes neither the Plan nor visits".
- A plan that is not decided refuses both routes: yes. "a %s Plan refuses both routes" (voting, cancelled, expired).
- Unanswered self-route booking closed `completed`, `user_reported`, self-checks stopped: yes. "an unanswered self-route booking is closed" (both taps).
- Booking check-in still ends the plan, now with a visit row: yes. bookings-self "ends the night with a visit row".
- Hand-over says `finished` and is pushed: NO. It says `blocked` (guest part above). Committed, not pushed (server part).

## Known limits
- The visit is for the plan's decided pitch, as the brief says, even if the booking was at another place.
- A member's first visit row stays as it is: a later booking check-in does not change its evidence from `self` to `booking`.
- "No" after "Yes" leaves the visit row and the plan `happened`.
- A booking closed by "We're here" has no arrival time: it shows "Ended", and a later check-in on it is refused (409).
- Only self-route attempts nobody answered are closed. Agent attempts, drafts waiting for the organiser's OK and
  confirmed tables are left as they are.
- One row per member per plan relies on the plan row lock; the database has no unique rule for it.

## What is left or risky
- The guest "We're here" (above).
- No time guard (T11 gives none; none added). One "We're here" days before the table time ends the plan for everyone:
  it can no longer be cancelled, a pending booking can no longer be answered or approved, an unanswered one is closed as
  `completed`, guest answers on an RSVP plan close, and the visit is dated the day of the tap. Worth a decision.
- T11 says "anyone in". The night routes accept any approved member, also one who said "out" or has not answered, and
  such a tap now ends the plan. I added no check; say if there should be one.
- Behaviour change: after "We're here", "Did you go?" is accepted before the table time, because the plan has happened
  (the route's existing rule). The `wiring2` test expected a refusal there; I moved that check to before the tap.
- `plans/happened.ts` and `bookings/self/routes.ts` import each other. It is safe because neither uses the other at
  load time (noted in the file). I did not run a test that loads the bookings file first; the order is not expected to matter.
- Seen, not changed: `src/app.ts` does not mount the self booking routes, so booking check-in is reachable only in tests.
- Notifications (review major 2): this part adds and sends none, so there is no type to use and no plg3n2 TODO.

## Founder said
- 2026-12-04 01:01 EAT (time I logged it; typed into this chat, signed "Orchestrator"), word for word:
  "Orchestrator, from the G3 plan review (major 3): this part owns the guest's 'We're here ends the plan'; plg3g2 will not build it. Also major 2: use only notification types plg3n1 adds to the notify catalogue; otherwise leave a TODO naming plg3n2."
- What I changed because of it: the guest part now counts as this part's work, so the status is `blocked`, not `finished` (see "Blocked on"). Nothing changed for notifications.
- 2026-12-04 01:45 EAT (time I logged it; same chat, signed "Orchestrator"), word for word:
  "Orchestrator: yes, add packages/contracts/src/guests.ts and apps/api/src/modules/guests/routes.ts to this part and build the guest We're here route as your hand-over describes (plg3g2 left it to you on purpose), with a test; then update the hand-over to Status: finished. Use TEST_DB_REUSE=1 for DB tests."
- What I changed because of it: added those two files to this part, building the guest route; DB tests run with `TEST_DB_REUSE=1`.
