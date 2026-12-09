Status: finished
Model and effort I ran as: Sonnet, medium
What I did: `social_recent` now books the refresh on the person's month first (`usage.reserveSpend`, meter `live_asks`), then on the company breaker. All or nothing.
Both books are settled with the same amount after the refresh. A bad cost (NaN, undefined, negative) books the reserved amount.
Wrote the reviewer's probe as tests (they fail without the fix), then fixed.

Files changed: services/agents/src/live/social-recent.ts, services/agents/test/social-recent.test.ts, .handover/pex50-fix2.md
Wiring files touched: none

Tests run and result (from services/agents):
- `pnpm exec vitest run test/social-recent.test.ts`: pass. Test Files 1 passed (1); Tests 56 passed (56). Before this part there were 41; 15 new.
- `pnpm exec tsc --noEmit`: pass (no output).
- `pnpm exec eslint src/live/social-recent.ts test/social-recent.test.ts`: pass (no output).
- With the source fix stashed, the new tests fail (the old ones fail too, as `userId` and `usage` are now required).

Findings: 1: fixed. Proved by "one person asking again and again never spends over the cap (real UserQuota)": 20 Asks of 3 accounts give 4 refreshes and 16 `skipped: budget`, and the month never passes $0.50.

Self-check against the brief:
- Person at cap gets `skipped: budget`, no company reserve, no refresh: test "a person at their monthly cap...".
- Repeated asks never pass the cap with the real `UserQuota`: test "one person asking again and again...".
- Person reserve throws gives `skipped: budget`, no refresh: test "a person reserve that throws...".
- Company refusal and company throw both release the person's hold (`settleSpend(hold, 0)`, month back to 0): two tests.
- Success settles both with the same amount: test "on success both books...".
- Failed refresh settles both with the same amount, with and without an error cost: test "on a failed refresh...".
- NaN success cost books the reserved amount in both (also undefined and negative): `it.each` test.
- Throwing `settle` or `settleSpend` keeps the answer and the other is still settled: two tests.
- Switch off, `refresh: false`, no refresher: `usage` never called: test "never touches the person usage...".
- Round 1 majors still hold: company reserve comes before any refresh, and `isOptedOut` fails closed (their existing tests still pass).
- Order person then company: test "reserves the person first, then the company".

Known limits:
- Meter choice: I used `live_asks` (an existing `Meter`; `limits.ts` not edited). It only labels the hold. The month cap is shared across meters.
- The person reserve is the refresh estimate (accounts x $0.04), same as the company line.
- `userId` is a required field of the request (also checked: a request without it is `refused`).
- A settle that throws leaves that hold standing at the reserved amount (cost over-booked, never under-booked).

What is left or risky:
- Nothing wires the tool yet. The wiring owner must pass `usage` (the real `UsagePort`), `monthlyCapUsd: limits.monthlySpendUsd`, and the person's `userId` in each request.

## Founder said
nothing
