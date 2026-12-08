Status: finished
Model and effort I ran as: sonnet, medium
What I did: `weightedLevel` is now the plain weighted sum (no share cap, no `share` argument), used for recent, own normal and category normal. The share cap stays on `heat` only. Added three new tests, updated old lift numbers, and updated doc 21 "Lift".

Files changed:
- packages/ranking/src/trending.ts (weightedLevel, riseLevels, comments for `maxSignalShare`)
- packages/ranking/test/trending.test.ts
- packages/ranking/test/trendingJob.test.ts
- docs/product/21-trending-and-good-for.md
- .handover/ps22-fix1.md

Wiring files touched: none (`index.ts` still exports `weightedLevel`; no export changed)

Tests run and result:
- `pnpm --filter @tonightly/ranking exec vitest run test/trending.test.ts test/trendingJob.test.ts`: pass. `Test Files 2 passed (2)`, `Tests 77 passed (77)`.
- `pnpm --filter @tonightly/ranking run typecheck`: pass (after building `@tonightly/fixtures` and `@tonightly/geo`, which are not committed; before that it failed only on those two missing modules).
- `pnpm --filter @tonightly/ranking run lint`: pass (eslint, no output).
- Note: I wrote the new tests and the fix in the same pass, so I did not run the new tests red first. The hand-worked numbers match the brief (172+5)/(92+5) and (166+5)/(80+5), and the old capped function gave the finding's 1.00 and 0.80.

Old lift numbers that changed (weights: save 2, Take 3; each recomputed by hand):
- small bar, `trending.test.ts` and `trendingJob.test.ts`: 35/20 = 1.75 -> 37/21 = 1.762 (recent 32 uncapped, was 30; normal 16, was 15).
- no history, empty category, `trending.test.ts`: 20/5 -> 21/5 (recent 16 uncapped, was 15).
- "opened" with category normal: 35/(182.5+5) -> 37/(183+5) (recent 32; category normal mean of 350 and 16).
- "opened" in a category of its own: 35/5 -> 37/5.
- big venue stays at lift 1.00; the "three rows" test is unchanged (a reliable, b trending, c new). No assertion was loosened.

New tests (in `trending.test.ts`, inside "ps22: one score from the rise (lift)"):
- dominant signal doubled: lift 177/97 = 1.82, in `trending`, ranked first.
- single-kind history: lift 171/85 = 2.01, ranks above a flat place (1.00), in `trending`.
- flat stays flat: lift 1.00, in `reliable`.

Self-check against the brief:
- Dominant signal doubled -> lift well above 1 and `trending`: test above, passes.
- Saves-only history, doubled saves and 2 Takes -> ranks above flat and `trending`: test above, passes.
- Usual weekly counts with one dominant signal -> lift 1.00 and `reliable`: test above, passes.
- Big venue at normal level below small place that doubled: existing test, passes.
- Floors, `heat` and no-baseline scores unchanged: the existing floor, share-cap and no-baseline cases pass without edits (I did not touch `capSignalShare`, the floors or `heat`).
- No history, empty category, zero baseline give finite scores: existing cases pass (only the expected number changed, see above).
- Doc 21 matches the code: "Lift" section now says recent and normal are plain weighted counts and the cap is on `heat` only.

Known limits:
- One channel can now raise the lift by itself once an item has passed the floors. The two-kind rule, the people floor and the once-per-person-a-day count still apply before the lift.
- Database tests were not run (owed to the server gate).

What is left or risky: nothing for this finding. Findings 2 to 11 are not in this part. `maxSignalShare` and the `share` of `capSignalShare` still only affect `heat`.

## Founder said
nothing
