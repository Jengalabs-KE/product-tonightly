# Review: plg3m4b, round 1

Reviewed: oracle/plg3m4b at ddf1706 against main at e5260c04 (main has moved; diffed from e5260c04).
Reviewer: a fresh session that did not write this code (opus, high).

Round: 1
Findings: 7
Blockers: 0
Majors: 2
1. [major] .handover/plg3m4b-build.md:10 Round 1 was not fully earned (decision 144 (6)): the builder did not run the database tests the diff touches (plans-handover.test.ts, plans-fork.test.ts) and says so. Lint and typecheck output and the self-check with known limits are there. This review ran them and they pass (below), so the code is not at fault; the rule is. Fix: next round, paste the targeted database test output in the hand-over.
2. [major] apps/api/src/modules/plans/fork.ts:122 When the co-organiser (not the organiser) taps "Can't make it" on an open group-loop plan, the plan never locks at its deadline. Trigger g2_co_organiser_left bumps plans.state_version; the plan_deadline and plan_lock_confirm handlers compare expected_version; afterMemberLeaves moves timers only on an organiser hand-over. Checked by a run: after the co-organiser left, the plan was at version 1 and both open timers were still at version 0, so both return "stale" when they fire. This happens on main too, but it is the same leave path and the builder's own timer move misses it. Fix: in afterMemberLeaves, move the plan's open timers to the current version whenever the version moved during the leave (after the delete, not only in handOverOrganiser), and add a test for the co-organiser leaving.
3. [minor] apps/api/src/modules/plans/handover.ts:23 bookings.organiser_id keeps naming the leaver. The scope trigger refreshes it only on an update of plan_id or requested_slot (not on any later write, as the hand-over says). With a live hold on a crewless plan: the leaver cannot hold a table on a new plan of their own that night (unique index bookings_one_hold_per_organiser_night), the new organiser can hold a second table that night, and a later re-slot of the inherited hold can fail on that index. Permissions, approvals and notices read plans.organiser_id, so they are right. Only a live, unconfirmed hold on a crewless plan is affected; as on main. Fix: the migration the builder proposed (after update of organiser_id on plans, set bookings.organiser_id for that plan, with a clear error on a clash).
4. [minor] apps/api/src/modules/plans/handover.ts:23 "Standing" is a third hand-kept copy of the end states (g2_02 indexes, g2_04 functions). It flags `approved` and `sending` (nothing has reached the venue) and `handed_off` (self-booked; the app has no channel to send the promised change message). Fix: one shared list, and decide per state whether the line applies.
5. [minor] apps/api/src/modules/plans/handover.ts:43 Nobody is told. plan/12 row 37 says members and the venue are told. The new organiser gets no notice, yet the leaver's standing approvals stop (and the promoted co-organiser's too), so a live hold's confirm or release now waits for a tap nobody asks for. Without a booking there is no change line at all. Fix: a notice to the new organiser (and a change line for members) in this part, or name the later part that owns it.
6. [minor] apps/api/test/contract/plans-handover.test.ts:1 Gaps: no test that the leaver's and the promoted co-organiser's standing approvals stop (the G2 rule the brief cites), and none for the co-organiser leaving with open timers (finding 2). Fix: add both.
7. [minor] apps/api/src/modules/plans/handover.ts:46 Nobody left with a standing booking: the plan is cancelled, the booking stays live and its booking_selfcheck timers (target is the booking, not the plan) keep running. Same as on main, not new. Fix: say in the hand-over which part closes it, or stop the booking's timers too.

Checked and clean:
- Goal: co-organiser first, else first approved joiner with people who are out last; role set before plans.organiser_id; booked plan stays booked; nothing sent. Both callers go through afterMemberLeaves.
- SQL against the migrations: plan_changes accepts what 'booking' and by_kind 'system'; summary is under 200 characters; the role update fires g2_co_organiser_left (clears co_organiser_id, bumps the version, stops standing approvals) and g2_sync_co_organiser does not undo it; plans_co_not_organiser and the check constraint hold; party_host_gone does not fire (organiser_id is not set to null on a hand-over).
- Two people leaving at once: removeMember and "Leave the first plan?" both lock the plan row (for update) before the delete, so leaves run one after the other and each reads the current organiser. The plan cannot end with no organiser or a departed one.
- Version bump and timer move: an update in place, so no duplicate; only open timers at the version read under the lock or later are moved, so a timer already stale stays stale and nothing is dropped. Loop K13, K22 and K4 handlers do not compare versions.

Checks run (all inside `timeout 900`, against a local Postgres 16 with every migration applied, TEST_DB_REUSE=1):
- vitest test/contract/plans-handover.test.ts test/contract/plans-fork.test.ts: 2 files, 32 tests passed.
- vitest test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts: 2 files, 32 tests passed.
- pnpm --filter @tonightly/api lint (eslint .): pass, no output.
- pnpm --filter @tonightly/api typecheck (tsc --noEmit): pass, no output.
- One throwaway test (not committed, deleted) to confirm finding 2.
- Left out: the full suite (not asked for); turbo.

Tests: pass
Verdict: fix needed
