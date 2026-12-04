# Review: plg3i, targeted check 2 (after round 2)

Reviewer: a fresh session (opus, effort high) that did not write this code and did not do rounds 1 or 2.
Checked: only the fix `git diff ec1d0ff3 69baf0c2` on `oracle/plg3i`, with `.review/plg3i-r2.md` and `.handover/plg3i-fix2.md`.

Check: 2
Fixed: 0
Still open: 1
Tests: fail

(First pass, by reading only. "Tests: fail" means "not yet run by me". Updated below as tests run.)

## What the fix changed

Two lines in `apps/api/test/guests/guest-routes.test.ts` (99 and 105): `tableAt(plan.id, "1 hour")` for the "not in"
and "not approved" guests, after `decide()` and before the tap. Plus the hand-over `.handover/plg3i-fix2.md`. No product
code changed.

## Finding 1 (major, database tests not run)

Not yet verified by me. Building a stand-in Postgres 16 now.

## Finding 2 (minor, "not in" and "not approved" passed for the wrong reason)

By reading: fixed. `tableAt(..., "1 hour")` puts the proposed window start 1 hour ahead and clears the agreed window, so
the night opened 1 hour ago and `nightHasOpened` lets the tap through (`apps/api/src/modules/guests/routes.ts:333`).
Only the in/approved check (`routes.ts:331`) can then refuse. Not yet shown by a run with that check removed.
