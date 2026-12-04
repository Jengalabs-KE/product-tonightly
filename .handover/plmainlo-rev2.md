# Hand-over: plmainlo rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/plmainlo-rev2-a1-rfm9he
Report: `.review/plmainlo-r2.md`

## Result

Findings 2: blockers 0, majors 0, one minor, one low. Tests: pass. Verdict: minors only. This round ends review.

- What would land on main is the test file only: `git diff --stat b93662a6..538a0b2f -- apps/ packages/` is 42 insertions, 0 deletions in `apps/api/test/contract/linkouts.test.ts`. No main case, count, cap or rejection check is removed or loosened. No file under `apps/api/src/` changed.
- No conflict marker left in `apps/api`.
- All four hunks have a verdict in the report's table. Every dropped HEAD check is a cookie rule that main's `visitor.ts` removed. The rewritten cases fail both if every `v` were refused and if a tampered signature were accepted.
- Every `v` token is minted at the frozen test clock (local wrapper, line 50); none depends on the real date.
- Round 1 findings: none still applies (lint and typecheck now pasted and re-run; the line with the lost space was dropped; the DB test's "4 people count 4" now proves `v` acceptance under main's rules, since refused taps would count 1).

Findings:
1. [minor] `apps/api/src/modules/linkouts/index.ts:42` stale comment about a first-party cookie (main already had it; off limits here).
2. [low] `apps/api/test/contract/linkouts.test.ts:308` the made-up `?v=` values have an out-of-window expiry, so the signature check is never reached; the name says "replayed".

## Tests run

- install: done, no tracked file changed.
- geo and huddle-engine builds: pass.
- `vitest run test/contract/linkouts.test.ts` (TEST_DB_REUSE=1): 32 of 32 passed.
- api typecheck: pass. api lint: pass.
- DB test not run (`linkouts-db.test.ts`, no database here).

## Founder said

(nothing)
