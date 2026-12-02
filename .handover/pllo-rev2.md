# Hand-over: pllo rev2 (review round 2 of link-out tracking)

Status: finished
Model and effort I ran as: opus, high
What I did: Reviewed the round 1 fix diff (a903fa8..157885a on oracle/pllo) against .review/pllo-r1.md and .handover/pllo-fix1.md. Ran the full API and analytics tests on a local database, and tried 23 attacks in temporary tests (deleted, not committed).
Result: .review/pllo-r2.md. 8 findings: 0 blockers, 1 major, 6 minors, 1 low. Verdict: fix needed.
- The major: the new per-network cap of 20 also applies to signed-in accounts and app-signed `v` tokens, so 30 real people on one IP count 21. Round 1's undercount still happens past 20 people.
- Every other round 1 blocker and major is fixed with a test.
Tests: apps/api typecheck and lint pass; full vitest 174/174. packages/analytics typecheck and lint pass; full vitest 41/42. The one failure (plan.test.ts, missing buzz_label_shown) fails the same way on main at 59b2c2153. That is why the report says `Tests: fail`.
Files changed: .review/pllo-r2.md, .handover/pllo-rev2.md
Nothing in the code was changed (report only).

## Founder said

nothing
