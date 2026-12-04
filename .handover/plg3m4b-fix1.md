# Hand-over: plg3m4b fix1

Status: finished
Model and effort I ran as: sonnet, medium
What I did: `afterMemberLeaves` (fork.ts) now moves the plan's open timers to the plan's current version after the delete, whenever the version moved during the leave (this covers the co-organiser leaving). Timers already stale before the leave (below the version read under the lock) stay stale.
Added three tests in `plans-handover.test.ts`: co-organiser leaves with open timers (versions follow, plan still locks via the deadline and confirm timers); a stale timer stays stale; the leaver's and the promoted co-organiser's standing approvals stop.
Files changed: apps/api/src/modules/plans/fork.ts, apps/api/test/contract/plans-handover.test.ts, .handover/plg3m4b-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/api typecheck` (tsc --noEmit): pass, no output.
- `pnpm --filter @tonightly/api lint` (eslint .): pass, no output.
- `vitest run test/contract/plans-handover.test.ts test/contract/plans-fork.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts`: NOT RUN, needs the database. This container has no Docker, and its Postgres 16 has no PostGIS or pgvector, which the migrations need. The three new tests are therefore written but never run. Not counted as passed. Run them in the batched server database run.
Self-check against the brief:
- Open `plan_deadline` and `plan_lock_confirm` timers carry the current version after the co-organiser leaves, and the plan locks: code done; test written, not run (needs the database).
- A timer already stale before the leave stays stale: code done (only timers at or above the version read under the lock move); test written, not run.
- Standing approvals of the leaver and the promoted co-organiser stop: test written, not run. The trigger `g2_co_organiser_left` already does it; the test only proves it.
Known limits: The new tests have not been run, so a wrong column or state value in the test's booking inserts would show only on the first database run. The co-organiser's approval is `booking_cancel_on_swap` (the only standing action a co-organiser may hold, by the insert trigger), put on an ordinary booking so it does not need a second hold on the plan.
What is left or risky:
- Minor 3 (bookings.organiser_id keeps naming the leaver): needs a migration. Not done.
- Minor 4 (one shared list of "standing" end states): needs product decision per state. Not done.
- Minor 5 (nobody is told: notice to the new organiser, change line for members): product work. Not done.
- Minor 7 (nobody left with a standing booking: the plan is cancelled, the booking stays live, and its `booking_selfcheck` timers, which target the booking, keep running): not fixed. It needs `handover.ts` to also close timers of the plan's bookings, or a later part to own it. Same as on main.

## Founder said
nothing
