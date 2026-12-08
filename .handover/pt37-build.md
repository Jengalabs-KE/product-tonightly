Status: blocked
Model and effort I ran as: opus, medium
What I did: Step 0 hand-over, then Step 1 checks of the Needs list. Two of the needs are missing, so no build work was started.
Files changed: .handover/pt37-build.md
Wiring files touched: none
Tests run and result: none (blocked at Step 1)
Database tests owed (server gate): none yet
Change paths covered: not started
Choices made: none
Self-check against the brief: not started
Known limits: not started
What is left or risky: the whole build (Steps 2 to 4)

Blocked on (only if blocked):
1. pt35 is not on this branch: guests cannot answer `maybe`.
   - `supabase/migrations/20261204130000_g2_01_group_loop.sql` line 112: `plan_guests.state` is still
     `check (state in ('invited', 'in', 'out'))`. No later migration changes `plan_guests`
     (`grep -rln plan_guests supabase/migrations/` finds only that one file).
   - The only `maybe` in `apps/api/src/modules/guests/routes.ts` and `packages/contracts/src/guests.ts` is the
     vote value on an option (`GuestVoteValue`), not a Going/Maybe answer to the plan.
   - `git log --oneline -40` on this branch (base 9c124f40) has no pt35 commit. pt35 work exists only on other
     branches (`oracle/pt35`, `origin/claude/pt35-build-a1-qbe7uj`, commit d3aff714 "pt35: hand-over started");
     the brief forbids merging another branch in.
2. The architect round's note on the group flow (plan/19 R1) is not on this branch. plan/19 line 154 only schedules
   R1 for Thu 10 Dec; no architecture note for the group flow is under `plan/` or `docs/`.

To unblock: relaunch this part on a branch that has pt35 merged to main and the R1 group-flow note, or tell me
to go ahead without them (and whether guests' Maybe should be left out of the recipient rule for now).

## Founder said
nothing
