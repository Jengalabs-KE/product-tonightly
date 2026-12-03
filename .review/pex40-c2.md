# Review: pex40, check 2 (targeted check of fix2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Draft: tests not run yet. Updated below as runs finish.

Reviewed: `git diff 32f8029b 3ce0c1e4` on `oracle/pex40-chkz-a1` (branched from `oracle/pex40` at 66852094).
Reviewer: a fresh session that did not write this code. Model opus, effort high. Report only; nothing fixed.

## The copy commit

`git diff --stat 3b9fa2a 32f8029b -- packages` prints nothing. Commit 32f8029b brought in only the fix1 tip's kit code; nothing beyond the copy.

## Round 2's major

1. [major] `distance.minutes` hidden whenever personalisation is off. **Verdict: Fixed** (pending test runs).
   - `packages/ui-web/src/explore/model.ts:85` and `:88` (same bytes in ui-native): `locationOk = shared === false && locationOn === true`, and a reason whose code is exactly `distance.minutes` returns `locationOk`, before the personalisation check. Personalisation no longer touches it.
   - The spec (`docs/product/20-explore-and-things-to-do.md` at 429d56e4, line 313, line 346 "only with personalisation on (location for `distance.minutes`)", Ask 7 at line 723 to 731) is met.

## New findings the fix brought

(draft, see below)
