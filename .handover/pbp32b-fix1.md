Status: finished
Model: sonnet, effort: medium

## What I did
Finding 1 (major, jump hold lets through a burst from 0 or missing score): fixed.
- `jumpHeld` (packages/ranking/src/trending.ts) now holds a positive score whose earlier score is 0, missing or not a number. A score of 0 or NaN is never held.
- `holdJumps` holds items missing from the 24-hour scores. It holds nothing only when the whole `earlier` input is absent (no 24-hour data yet). An empty map counts as "given", so every listed item is held.
- Tests changed to match: trending.test.ts (jumpHeld, holdJumps cases) and trendingJob.test.ts ("holds a burst on an item whose earlier score is 0 or missing", replacing "holds nothing when the earlier scores are all 0"). Two other tests got a score for the steady item so it stays unheld.
- Evidence: I changed the source and tests together and did not run the new tests against the old code, so there is no recorded red run for the new cases. The first run after the change did fail visibly on "a held item cannot auto-publish" (steady item was now held as missing); I fixed that test input and the run went green (56 passed).

## Tests run
- ranking `vitest run test/trending.test.ts test/trendingJob.test.ts`: Test Files 2 passed (2), Tests 56 passed (56)
- `pnpm --filter @tonightly/ranking typecheck`: pass (after building @tonightly/geo and @tonightly/fixtures)
- `pnpm --filter @tonightly/ranking lint`: pass
- Analytics package not changed, not run. Database tests (`packages/ranking/test/db/*`) not run: no Postgres here.

## What is left
- Findings 2 to 6 of round 1 were not in this fix brief (minor and low). Not touched.
- Founder choice, if holding every new item is too strict for the score rule: Nilay's call (decision 22). Write the choice in doc 21 part 2 before pbp133. Doc 21 is outside this part's file list.
- The empty-map choice (hold all) should be confirmed when pbp33 stores 24-hour scores: an empty history on the first day would hold everything.

## Founder said
(nothing)
