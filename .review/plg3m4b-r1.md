# Review: plg3m4b, round 1 (draft, tests not run yet)

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] .handover/plg3m4b-build.md:10 Round 1 was not fully earned (decision 144 (6)): the builder did not run the database tests the diff touches (plans-handover.test.ts, plans-fork.test.ts); its hand-over says so. Lint and typecheck output and the self-check are there. Fix: run the targeted tests and paste the output in the hand-over before asking for review.
2. [minor] apps/api/src/modules/plans/fork.ts:122 A co-organiser who leaves (not the organiser) still makes the deadline timer stale: trigger g2_co_organiser_left bumps plans.state_version, the loop deadline handler compares expected_version, and afterMemberLeaves moves timers only on an organiser hand-over. Not new on main, but it is the same path. Fix: move the open timers whenever the version moved during the leave, not only on a hand-over.
3. [minor] apps/api/src/modules/plans/handover.ts:23 bookings.organiser_id keeps naming the leaver (pre-existing; the scope trigger refreshes it only on an update of plan_id or requested_slot, not on any write). With a live hold on a crewless plan, the leaver cannot hold a table on their own new plan that night (unique index bookings_one_hold_per_organiser_night), the new organiser can hold a second table that night, and a later re-slot of the hold can fail on that index. Fix: the migration the builder proposed (plans after update of organiser_id sets bookings.organiser_id, with a clear error on a clash).
4. [minor] apps/api/src/modules/plans/handover.ts:23 "Standing" is a third hand-kept copy of the end states. It flags `approved` and `sending` (nothing at the venue yet) and `handed_off` (self-booked; the app cannot send the promised change message). Fix: one shared list, and decide per state whether the line applies.
5. [minor] apps/api/src/modules/plans/handover.ts:43 Nobody is told (plan/12 row 37: "who is told: members; the venue"). The new organiser gets no notice, yet the leaver's standing approvals stop, so a live hold's confirm or release now waits for a tap nobody asks for. Without a booking there is no change line at all. Fix: a notice to the new organiser (and a change line) in this part or a named later part.
6. [minor] apps/api/test/contract/plans-handover.test.ts:1 No test that the leaver's and the promoted co-organiser's standing approvals stop, and no test of the version bump on the cancel path beyond the count. Fix: add one approval test.
Tests: fail
Verdict: fix needed
