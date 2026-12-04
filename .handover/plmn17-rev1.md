# plmn17-rev1 hand-over

Status: finished

Model: opus, effort: high. Attempt 1.

## What I did
Reviewed `oracle/plmn17` (fix1, tip `f57621a`) against `main` (`b93662a`). Report: `.review/plmn17-r1.md`.

Result: 4 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.

## The ten fix findings, one answer each
- #1 left, still true on main (timer calls the card's latest `onNotForMe`). Rightly left: shared rules block.
- #2 left, still true (`undo()` does not check the timer fired). Rightly left.
- #3 left, still true (no app or page leave handling). Rightly left.
- #4 left, still true (unknown warning draws no tag). Rightly left.
- #5 left, but the builder's "still true" is wrong: `isPersonalReason` on main fails closed for unknown codes. `plmn16` was right. Finding 1.
- #6 left, still true (`personal: false` trusted). Rightly left.
- #7 left, still true (rating 0, count 0 drawn as "0.0"). Rightly left.
- #8 left, still true, web only, outside the list.
- #9 left, still true, web only, outside the list.
- #10 fixed on the phone kit; the test fails without the fix and passes with it. Side effect: the new group is a focus stop that does nothing (finding 2). Web side still open, rightly named.

## Tests run
In `packages/ui-native`: card test 162 passed; with the fix removed locally, 1 failed (as expected); `tsc --noEmit` clean; eslint on the two changed files clean. No full suite, no CI, no device test.

## Files changed
- .review/plmn17-r1.md
- .handover/plmn17-rev1.md

## What is left
A follow-up part touching both kits for #1 to #4, #6 to #9 and web #10. Drop #5. Consider `focusable={false}` on the phone group `Pressable` (finding 2).

## Blocked on
Nothing.

## Founder said
(nothing said in this session)
