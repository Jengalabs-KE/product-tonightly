# pguest2: check 2 (the fix of round 2's major)

Check: 2
Fixed: 1
Still open: 0
Tests: fail

(Draft: tests not run yet. `Tests` stays `fail` until they have run and passed.)

Reviewer: a fresh session that did not write this code. Model: opus, effort: high.
Read: `git diff 7470c1d1..origin/oracle/pguest2` (tip c23460c2, code commit aca34a6a) and the code around it.

## The major: fixed (on this branch)

Round 2's finding 1: a friend who opens an RSVP link read "Answers are closed" with no button.

On this branch it now works end to end:

- **API.** `createLoopPlan` makes an RSVP plan with `settings.loop = "v2"` and locks it at once
  (`apps/api/src/modules/plans/routes.ts:562`). `joinGuestPlan` now lets a join through when the plan is
  open, or when it is a group-loop plan in `locked`, `booking` or `booked`
  (`apps/api/src/modules/guests/routes.ts:181`), the same rule as members' `joinPlan` (`plans/routes.ts:299`).
  `asGuest` now refuses only a happened plan (`guests/routes.ts:162`); cancelled, expired and draft are
  already 404 in `loadPlan`. So in, out and a name work after the lock, as members' `setMyState`.
  `voteGuestPlan` refuses a vote unless the plan is open and not RSVP (`guests/routes.ts:200`).
- **API test.** `test/guests/guest-routes.test.ts` makes the RSVP plan through the real `createPlan`
  route (`loopPlan("rsvp")`), checks it comes back `locked`, joins, answers in and out, and has a vote
  refused while the decided place stays.
- **Page.** `takesAnswers` (`apps/web/app/(guest)/_lib/guest/present.ts:12`) is true for open and for
  locked, booking and booked plans, so "It's on" / "You're invited." shows "I'm coming".
- **Mock and stand-in.** The mock's `RSVPNIGHT` is back to `locked`. The fake API has a locked RSVP
  plan (`REALRSVP01`). Browser tests tap "I'm coming" on both and check the calls (`POST /join`, `PUT /answer`).

The wider rule does not open anything it should not (checked in code):
- vote after the lock: refused (409 `plan_closed`), on RSVP plans always; no guest route changes the place;
- join past a full plan: still `plan_full` (count of members plus guests, under the plan row lock);
- link switched off: join is 404 before the status check;
- approval needed: a late joiner gets `join_approved = false` and is not counted, the same as before the fix
  (and the same as members);
- cancelled, expired: 404 from `loadPlan`; happened: 409 on join, answer and name;
- no token or a wrong token: 401 before any status check.

## Findings (new, from the fix)

(Being written; see the next push.)
