Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/src/modules/ask/catalog.ts:499 A word plus "with kids" or "outdoors" lost places that the word alone finds. `passes()` now always searches the asked words (`{ categories: baseCats, tags }`) and adds the kid passes (lines 500-503) and the outdoor pass (line 504) next to it. Measured on a fresh database (Westlands, tomorrow, 45 other places): "prb_choma" with kids among 45 kid-friendly food places gives 3 of 3, and alone 3 of 3. "food, prb_nyama" outdoors among 45 garden food places gives 3 of 3, and alone 3 of 3. On the old catalog.ts (92ae0b19) the same probe gives 0 of 3 and 0 of 3. A word with kids and outdoors gives 3 of 3. The hard limits still run before the cut, and `hard_limit` is counted once for a place two passes find. Events give 3 of 3, and no reply had a duplicate card.
Tests: pass
