Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: fixed both failing tests. The test was wrong in both cases; no product code changed.
They are two separate causes: only the shape D test is about the extra timer jobs.
Files changed: apps/api/test/contract/plans-cancel.test.ts, .handover/plcancel-fix1.md
Wiring files touched: none

## Cause

Both tests were already stale when they reached main in 801de84d (plg3r). The plg3r branch forked from
ad6fffae. Its last check commit, d4326e6d, has neither `scheduleNightTimers` nor the check-in time rule
in `apps/api/src`. Main had both before 801de84d landed. So the branch's "tests pass" did not cover them.
I read this from git; I did not run the old trees.

1. 'refuses on shape D, which has one place and no vote'
   - Failure: `expected [ 'plan_expire', 'plan_rsvp_by', …(1) ] to deeply equal [ 'plan_rsvp_by' ]`
     (two extra jobs, `plan_expire` and `walkin_offer`).
   - Landing that added them: 2e20227f (plg3t, "Plans: lock, helper and walk-in timers").
   - The test was wrong. plan/12 1.1: shape D "is locked the moment it is shared". T17 and K22: a `locked`
     plan expires 48 hours after the table. K13: walk-in offer 2 hours before the table, from `locked` or
     `booking`. plans-lifecycle.test.ts (lines 98 and 500) and plans-timers.test.ts (line 291) already
     expect exactly `plan_expire`, `plan_rsvp_by`, `walkin_offer`.
   - Fix: the test now expects that exact list.

2. 'a checked-in plan and the end states refuse'
   - Failure: check-in returned `409 conflict "Check-in opens an hour before the table time."`
     (not a timer problem).
   - Landing that added the rule: d25dd845 (plself2, "API: self-booking check-in rules").
   - The test was wrong. It booked a table for tomorrow evening and checked in at once.
     bookings-self-checkin.test.ts expects that to be refused.
   - Fix: the test moves the booking's `requested_slot` and `confirmed_slot` to now before check-in.
     Its assertions are unchanged.

## Tests run and result
On the session's own database (tonightly_plcancel_fix1, dropped afterwards), all through the heavy gate.
- Before: `pnpm --filter @tonightly/api test test/contract/plans-cancel.test.ts`: `Tests  2 failed | 18 passed (20)`
- After: `pnpm --filter @tonightly/api test test/contract/plans` (every contract/plans*.test.ts, including
  plans-cancel): `Test Files  10 passed (10)`, `Tests  174 passed (174)`
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no errors)

## Self-check against the brief
- 'end states refuse' passes: in the 174 passed run.
- 'shape D' passes: in the same run.
- Landing, which side was wrong and why: under "Cause".
- If the code changed, a test fails without it: does not apply, no code changed.
- All plans contract tests pass on the DB: 10 files, 174 tests.
- Hand-over finished and committed: this file.

Known limits: the full API suite was not run (the brief says never). The shape D test checks the kinds of
pending timers, not their due times; plans-lifecycle.test.ts checks the walk-in due time.
What is left or risky: for the orchestrator, not fixed here: plg3r landed with two red tests, so a landing
check should run a part's tests on current main, not only on its branch.

Note: the brief's Step 0 names branch `oracle/plcancel`; I stayed on `oracle/plcancel-fix1-a1`, as its first
paragraph says. Nothing pushed.

## Founder said
nothing
