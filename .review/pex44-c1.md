Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/src/modules/ask/catalog.ts:499 A word plus "with kids" or "outdoors" lost places the word alone finds. `passes()` now always runs the asked-words pass (`{ categories: baseCats, tags }`) when there are words, and adds the kid and outdoor passes after it (lines 500 to 504), so the word's own top 40 are searched first and the kid and outdoor checks run on them. Found by reading; test run pending.
Tests: fail (not run yet; this line is updated after the run)
