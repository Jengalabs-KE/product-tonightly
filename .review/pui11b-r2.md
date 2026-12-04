# Review: pui11b, round 2 (draft, in progress)

Diff reviewed: `git diff 16b8ccc4 25725a35 -- apps` with `.handover/pui11b-fix1.md`.
Reviewer: fresh session, opus, effort high. Report only; nothing fixed.

## Round 1 items so far

- Blocker 1: looks fixed. `posters.ts:32` keeps the port's draft with its fields emptied; `PosterCard.tsx:79` shows the
  empty form with the new line; the server's `confirmSubmission` accepts it once title, category, start and venue are
  typed. Attack re-run in progress.
- Major 2: looks fixed. `useLinksAndPosters.tsx:157` draws turns and cards in one keyed list. The builder's two new
  tests fail on the round-1 code (checked by putting the old `TillyAnywhere.tsx` and `useLinksAndPosters.tsx` back for
  one run, then restoring them) and pass on the fix.

Findings and verdict follow.
