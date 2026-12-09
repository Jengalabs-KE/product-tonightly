# Review: plg3m4b, round 2

Reviewed: oracle/plg3m4b at d9ecf4a, fix diff a0b90772..d9ecf4ae.
Reviewer: a fresh session that did not write this code (sonnet, medium).

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] apps/api/test/contract/plans-handover.test.ts:310 The new test "the leaving organiser's and the promoted co-organiser's standing approvals stop" FAILS on a real database: `standing()` is called twice on the same plan, once with a `held` booking and once with a `sent` booking. Both states are live, and the unique index `bookings_one_active_per_plan` (g2_02, one live booking per plan) rejects the second insert (`duplicate key value ... bookings_one_active_per_plan`). The test dies in its set-up, before it reaches the code under test. The test had never run (fix1 had no database). The product code is not at fault. Fix: put the second approval on a different plan, or point both approvals at the one booking (the approval rows only need a `target_id`), or end the first booking before the second insert. The task rules call a failing new test a finding; by the severity meanings it is a test mistake, so minor, but `Tests` is fail until it is fixed.

## Round 1 majors

- Major 1 (database tests never run): now run. Counts below. Fixed in the sense that the tests were run this round; one of the three new tests fails in its own set-up (finding 1).
- Major 2 (co-organiser leaves, timers stale): FIXED in the code. `fork.ts:123-131` reads `state_version` after the delete and the hand-over, and when it moved, updates only open timers of this plan (`target_id = plan`, `fired_at is null`, `expected_version` between the version read under the lock and the new one). Proof: the new test "the open deadline timers follow the plan's new version, and the plan still locks at its deadline" passes: both timers at the new version, deadline and confirm timers fire, plan ends `locked`.

## Attacks

- Co-organiser leaves, both timers open, then fire them, the plan locks: passes (test above).
- Organiser leaves with a co-organiser: the hand-over test group (existing, 15 tests) passes. The timer update is one `update` in place (no insert), so no duplicates. The version moves once for the role change; the move runs after the hand-over and only touches timers whose version is in [read, new), so nothing moves twice.
- Plain member leaves: `fork.ts:124` compares the version after to the version before; if it did not move, no update runs. Existing "someone who is not the organiser leaves" tests pass.
- A timer stale before the leave stays stale: the clause `expected_version >= row.stateVersion` skips it. Test "a timer that was already stale before the leave stays stale" passes.
- "Leave the first plan?" path: test group "Leave the first plan? by an organiser" passes; it goes through the same `afterMemberLeaves`.
- Timers of other plans: the update filters on `target_id = row.id`; no other plan is touched.
- Nothing extra changed: the diff is the one block in `fork.ts` plus tests and the hand-over.

## Rules
No secrets, personal data, hard-coded paths, workflow or `main` changes in the diff.

## Tests run
Database: local Postgres 16 on port 54422 (outside the repo), PostGIS from apt, pgvector 0.8.0 built from source, stand-ins for auth, realtime, storage and vault, all migrations applied, TEST_DB_REUSE=1. Each run inside `timeout 900`.
- plans-handover.test.ts + plans-fork.test.ts: 2 files, 35 tests: 34 passed, 1 failed (the standing-approvals test, finding 1).
- plans.test.ts + plans-lifecycle.test.ts: 2 files, 32 tests, all passed.
- `pnpm --filter @tonightly/api typecheck`: pass, no output. `lint`: pass, no output.
- Not run: the full suite (not asked for).

Tests: fail
Verdict: minors only
