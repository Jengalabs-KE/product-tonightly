Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/src/modules/ask/catalog.ts:499 A word plus "with kids" or "outdoors" lost places the word alone finds. `passes()` now always runs the asked-words pass (`{ categories: baseCats, tags }`) when there are words, and adds the kid and outdoor passes after it (lines 500 to 504), so the word's own top 40 are searched and the kid and outdoor checks run on them. Measured, Westlands, tomorrow: "prb_choma" with kids among 45 other kid-friendly food places gives 3 of 3 (was 0 of 3); "food, prb_nyama" outdoors among 45 other garden food places gives 3 of 3 (was 2 of 3); a word with kids and outdoors among 45 places that are both gives 3 of 3; the same for events (word plus kids, word plus outdoors, each among 45 others): 3 of 3.
Tests: pass
