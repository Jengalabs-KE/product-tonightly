Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Major 1: `budget: BudgetPort` is now required. The refresh reserves the `social` line first, refreshes, then settles with the real cost. A null or throwing reserve gives `skipped: budget` with no refresh. A failed refresh settles the error's `costUsd`, or else the reserved amount, and still answers from the stored copy.
- Major 2: `isOptedOut` is required by the type. One that throws, rejects or is missing at run time counts as opted out.
- Estimate: a named constant, `SOCIAL_REFRESH_USD_PER_ACCOUNT = 0.04`, times the accounts to refresh (3 accounts = $0.12, the same as the `social` pull in `stepEstimates`). The refresher gives no price.
Files changed: services/agents/src/live/social-recent.ts, services/agents/test/social-recent.test.ts, .handover/pex50-fix1.md
Wiring files touched: none
Tests run and result (in services/agents):
- `pnpm exec vitest run test/social-recent.test.ts`: pass. Test Files 1 passed (1), Tests 41 passed (41)
- `pnpm exec tsc --noEmit`: pass, no output
- `pnpm exec eslint src/live/social-recent.ts test/social-recent.test.ts`: pass, no output
Self-check against the brief:
- Tripped or refused budget gives `skipped: budget` and no refresh call: done, tested.
- A successful refresh reserves, then refreshes, then settles; order and amounts asserted: done, tested.
- A failed refresh still books its spend and answers from the stored copy: done, tested, both the reserved-amount and error-cost cases.
- A budget port that throws causes no refresh: done, tested.
- `isOptedOut` is required by the type; a missing or throwing check never returns that account's posts: done, tested (throws, rejects, missing).
- With the switch off there are zero store, refresher, queue, budget and fetch calls: existing tests extended with a budget check.
Known limits:
- I made both fixes in one commit, not one per major, because they share the test file.
- A budget port that throws on reserve gives `skipped: budget`, the same as a refusal. The brief only said "no refresh".
- If `settle` throws, the error is swallowed and the reservation stands. The answer is not lost.
- The estimate is a constant, not a price from the refresher.
What is left or risky: the wiring owner must now pass `budget` and `isOptedOut` when building `SocialRecent`. Both are required, so the type check fails if either is left out. Nothing is wired yet.

## Founder said
nothing
