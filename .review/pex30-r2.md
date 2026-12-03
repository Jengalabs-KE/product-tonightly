Round: 2
Findings: 4
Blockers: 0
Majors: 0

Scope: the fix diff only, `git diff 30852911..1116ea73` (packages/ranking/src/explore.ts, packages/ranking/test/explore.test.ts). Reviewed from the tip of oracle/pex30 (1116ea73).

## Earlier blockers and majors

- Round 1 major 1 (same row sent twice gets round the status rule and the hard limits): **fixed.** `joinCopies` (explore.ts:696) runs before any rule. Re-run of the round 1 attacks, each in both input orders: cancelled copy at 0.9 beside a live copy at 0.2, and at 0.2 beside 0.9: no card, no count. `limitsHit: ["allergy"]` beside a clean copy, scores 0.2/0.9 and 0.5/0.5: no card, `{ allergy: 1 }` both ways. Three copies with the middle one hitting `faith`: removed, `{ faith: 1 }`. Event copy that ended by its own times beside a live copy: removed. Price 100 and 5000 under a cap of 3000: `{ budget: 1 }`. Free-only with one copy free and one priced 4000: `{ budget: 1 }`. Same output for both orders in every case.
- Round 1 major 2 (mix rule breaks "at most 3 in a row" where a reorder keeps it): **fixed.** Re-run: 2 restaurants over 6 bars give `RBBBRBBB`, no break. 5 restaurants over 15 bars, limit 20, give `RBBBRBBBRBBBRBBBRBBB`, no break. Top card first in both. 1 restaurant over 8 bars (no order can keep it) keeps the old behaviour, nothing lost. Independent check: an exhaustive search for a valid order, against the output, over 4,000 random lists (1 to 4 categories plus cards with no category, up to 14 cards; 3,304 of them can be ordered): no list where an order exists and the output breaks the rule, and no card lost. 3,000 rows run in about 10 ms.

## Findings

1. [minor] packages/ranking/src/explore.ts:720 Copies are joined fail-closed on status, limits, price and age, but not on time. The best-scored copy's `openSpans`, `dayParts`, `startsAt` and `endsAt` decide the window, and with equal scores the input order still decides the result. Checked, tonight at Sat 12:00, two copies of place `h` at 0.5: open 18:00 to 23:00 first gives the card; open 08:00 to 09:00 first gives `{ hours: 1 }`. The same for an event `e` at 0.5 starting tonight 20:00 and tomorrow 20:00. A repeating event sent as one id per occurrence would be judged on the best-scored occurrence only. Fix: decide it and write it down. Either the row fits only when every copy fits (fail closed, like the rest), or the SQL half promises one id per occurrence and one set of hours per place; then add a tie-break on the time fields and a test with both orders.
2. [minor] packages/ranking/src/explore.ts:951 The count check looks at the whole group before the cut, so a page can hold lower-scored cards ahead of higher ones. Checked: 5 restaurants over 15 bars with limit 10 give `r0,b00,b01,b02,r1,b03,b04,b05,r2,b06`; `r3` and `r4` (0.897, 0.896) are off the page while `b03` to `b06` (0.497 and below) are on it. Rule (g) allows this and the fix hand-over says so. The risk is for the SQL half: a cursor that pages by score would skip `r3` and `r4` or repeat bars. Fix: say in the comment above `applyExploreRules` (and in the SQL half's list) that the next page must continue the mixed order, not restart from a score.
3. [low] packages/ranking/test/explore.test.ts:902 The slot oracle in `checkSlots` re-implements the same count check as the code, so it confirms the code by copying it. The only independent check is the two-category property ("bars above grills"), and the fix hand-over lists "assumed enough for several categories" as a known limit. My exhaustive search above found no counterexample, so the code looks right; the test does not prove it. Fix: add a property test with 3 or more categories that compares the output to an exhaustive search for a valid order on small lists.
4. [low] packages/ranking/src/explore.ts:885 The step list above `applyExploreRules` (a to g) does not mention that copies of one `kind:id` are joined, fail closed, before (b). Also `const LIMIT_ORDER =[` at line 728 lost its space. Fix: add the step to the comment; run the formatter.

Round 1 minors and lows 3 to 19 were outside this round (read only the fix diff); the fix hand-over says they were left as they were.

Test runs (each wrapped in `timeout 900`):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm --filter @tonightly/ranking exec vitest run test/explore.test.ts`: `Test Files  1 passed (1)` / `Tests  80 passed (80)`.
- `pnpm --filter @tonightly/ranking typecheck`: `tsc --noEmit`, no errors (after `pnpm --filter @tonightly/geo --filter @tonightly/fixtures build`; without those builds it fails on the missing workspace packages, not on this diff).
- `eslint src/explore.ts test/explore.test.ts`: no errors.
- Not run: the database tests of the package (no database here; this diff touches no SQL).

Tests: pass
Verdict: minors only
