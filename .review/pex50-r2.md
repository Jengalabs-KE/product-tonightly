# Review: pex50, round 2

Reviewed: `git diff 18071316..a1285f10` on `oracle/pex50` (`services/agents/src/live/social-recent.ts`, `services/agents/test/social-recent.test.ts`, `.handover/pex50-fix1.md`), against round 1 (`.review/pex50-r1.md`), doc 20 part 5 and `CLAUDE.md`.
Reviewer: a fresh session (did not build, did not do round 1), opus, effort high. Report only: nothing was fixed.

Draft: findings from reading the diff. Tests and probes still to run; this file is updated when they finish.

## Round 1 majors

| Major | State | Proof |
| --- | --- | --- |
| 1. The paid refresh booked no cost first | Partly fixed (to be confirmed by probe) | Company side: `reserve` before `refresh`, `settle` after (`social-recent.ts:268` to `:291`). Person side: not booked (finding 1). |
| 2. `isOptedOut` optional | Fixed (to be confirmed by probe) | Required in the type (`:99`); `optedOut()` (`:218`) fails closed on missing, throwing, rejecting and non-`false` answers. |

## Findings (draft)

Round: 2
Findings: pending
Blockers: pending
Majors: pending
Tests: pending
Verdict: pending
