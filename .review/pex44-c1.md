Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/src/modules/ask/catalog.ts:499 A word plus "with kids" or "outdoors" lost places that the word alone finds, because the asked words were swapped for the kid or outdoor tags. `passes()` now always adds the asked-words pass (`{ categories: baseCats, tags }`) when there are words, and puts the kid (line 501-502) and outdoor (line 504) passes next to it. Read only so far; the tests are still to run.
Tests: not run yet
