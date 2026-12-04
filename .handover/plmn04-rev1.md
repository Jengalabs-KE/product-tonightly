# plmn04-rev1 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/plmn04-rev1-a1-7doq54 (started from the tip of oracle/plmn04, 701eb8f)

## What I did
I reviewed `git diff origin/main...origin/oracle/plmn04` (timers.ts and `.handover/plmn04-fix1.md`) against plan/12, the migrations and the self-booking routes. The report is `.review/plmn04-r1.md`. This was a review only; I fixed nothing.

Result: Round 1, 4 findings, 0 blockers, 2 majors, Tests: pass, Verdict: fix needed.

## The four fix-brief findings
1. K22 skips bookings waiting for the organiser's OK: claimed fixed, but NOT fixed. A waiting booking is in `draft` or `counter_offered`, never in `handed_off`, so the changed query selects the same rows as before. This is review finding 1, a major.
2. Booking-log `cause = 'user'` on the K22 expiry: left and named; the reason holds (`changeBooking` is off the list). Still true on main.
3. No walk-in offer after `booked` falls back to `locked` past the K13 time: left and named; the reason holds (`cancelSelfBooking` is off the list). Still true on main.
4. `alreadySent` table scan: fixed correctly. The `on conflict` clause matches `notifications_dedupe_idx` exactly. Side effects are review findings 3 (minor: once per organiser, not once per plan) and 4 (low: rows sent before the change have no key).

Review finding 2 (major): round 1 was not earned. There is no test for either fix, and typecheck was never shown passing.

## Tests run
- Typecheck in apps/api: PASS once the workspace packages are built (exact steps are in the report).
- `apps/api/test/contract/plans-timers.test.ts`: NOT RUN. This session has no Docker, so there is no database. It goes to the server DB gate.

## Next
A fix round (fix2) for review findings 1 and 2, with the K22 waiting-booking test and a dedupe-key test in `apps/api/test/contract/plans-timers.test.ts`. The fix brief must allow that path. Findings 3 and 4 are optional.

## Founder said
(nothing)
