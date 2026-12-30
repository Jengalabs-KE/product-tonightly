# pxsearch1: a filtered search is whole also in a big city

Status: finished

Ran as: opus, effort medium. Start: 58fc73450 (`origin/oracle/pxwalk1-land`), which holds the assigned branch's own start.

## What changed

| File | What |
| --- | --- |
| `supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql` | `ranking.search` written again. Every place filter and limit is in one step, and each cut comes after it. No new index was needed. |
| `supabase/tests/pxsearch1_filters_before_cut_test.sql` | 36 checks in a made-up town of 5,815 places |
| `apps/api/test/search-big-city.test.ts` | the search route, its pages and "more", a hidden area, Tilly's finder: 5,163 made-up places |
| `packages/ranking/test/pxsearch1-migration.test.ts` | reads the step's text: nothing cut before the filters, nothing filtered after the cuts, earlier steps' rules still in |
| `docs/OPEN-ITEMS.md`, `STATUS.md` | the row is closed; three true rows for what stays |

**Which filters came late.** "Can book", price, price band and rating, as the row said. Also: open now, travel time, everyday places, places not live or closed for good, and the person's own limits (diet, allergy, budget, age, group size). Tags, area, kind, category and distance were applied in time when browsing, but late with words and beside any late filter.

**The cuts now, all after the filters.**

| List | Before | Now |
| --- | --- | --- |
| Browsing | nearest 2,000, or 5,000 for some filters, then filtered | nearest 5,000 that fit (2,000 with no filter) |
| Words | 1,000 best, then filtered | 1,000 best that fit. If fewer than 1,000 are sure to be shown, none is cut |
| A word that leans to a category ("dinner") | nearest 300, then filtered; the list then ended | nearest 1,000 that fit |
| Meaning (few word matches) | 60 closest, then filtered | 60 closest that fit; events the same |

A list can be read to row 550. Every cut but the last keeps at least 1,000 rows that will be shown, so a cut list always has a next row and says that there is more. The last has its own row in the open items.

**The line of 18+.** A later step (`20261224060600`) had changed one line inside the live function. The new body starts from the live text, so that line is kept. Copying the file named in the brief would have undone it.

**Callers.** No caller was changed: same columns, same meaning of "more".

## Times

Milliseconds, before / after, best of three, one screenful of 49, made-up places, 4 processors, three sizes measured side by side. "Before" ran the old function in the same database. All 15 filters alone and all 105 pairs, with no words and with two kinds of words: 363 lists a size, 1,089 in all.

| No words | 309 | 6,000 | 20,000 |
| --- | --- | --- | --- |
| no filter | 21 / 15 | 50 / 45 | 68 / 127 |
| categories | 17 / 12 | 51 / 40 | 118 / 136 |
| subcategories | 9 / 7 | 65 / 104 | 70 / 156 |
| tags_all | 12 / 11 | 29 / 55 | 49 / 80 |
| vibes | 6 / 4 | 39 / 58 | 67 / 42 |
| area | 12 / 10 | 28 / 58 | 33 / 69 |
| radius | 15 / 13 | 23 / 74 | 44 / 90 |
| travel | 14 / 14 | 41 / 90 | 46 / 184 |
| open | 14 / 15 | 60 / 90 | 75 / 271 |
| rating | 6 / 6 | 24 / 48 | 41 / 64 |
| price | 13 / 11 | 24 / 58 | 29 / 102 |
| band | 12 / 11 | 27 / 66 | 34 / 86 |
| bookable | 12 / 13 | 27 / 68 | 34 / 87 |
| diets | 13 / 12 | 32 / 56 | 63 / 91 |
| allergen | 14 / 10 | 27 / 54 | 50 / 77 |
| going_out | 13 / 13 | 36 / 84 | 59 / 123 |
| 105 pairs: middle, slowest | 10, 18 / 8, 16 | 28, 70 / 56, 95 | 45, 140 / 66, 250 |

| Words: cafe | 309 | 6,000 | 20,000 |
| --- | --- | --- | --- |
| no filter | 10 / 8 | 68 / 48 | 75 / 48 |
| categories | 9 / 7 | 90 / 49 | 74 / 50 |
| subcategories | 10 / 7 | 52 / 51 | 161 / 55 |
| tags_all | 8 / 6 | 23 / 36 | 49 / 25 |
| vibes | 5 / 5 | 55 / 35 | 143 / 30 |
| area | 6 / 5 | 18 / 36 | 31 / 24 |
| radius | 10 / 8 | 53 / 39 | 147 / 28 |
| travel | 10 / 7 | 57 / 42 | 159 / 39 |
| open | 6 / 4 | 37 / 41 | 75 / 49 |
| rating | 8 / 4 | 17 / 30 | 42 / 21 |
| price | 8 / 9 | 20 / 36 | 38 / 24 |
| band | 8 / 6 | 22 / 38 | 44 / 27 |
| bookable | 8 / 6 | 22 / 37 | 42 / 30 |
| diets | 8 / 7 | 26 / 36 | 62 / 28 |
| allergen | 8 / 6 | 22 / 33 | 48 / 25 |
| going_out | 10 / 8 | 37 / 45 | 76 / 48 |
| 105 pairs: middle, slowest | 7, 13 / 5, 13 | 21, 67 / 34, 52 | 47, 210 / 23, 58 |

| Words: dinner | 309 | 6,000 | 20,000 |
| --- | --- | --- | --- |
| no filter | 16 / 12 | 54 / 69 | 127 / 123 |
| categories | 16 / 12 | 54 / 70 | 126 / 125 |
| subcategories | 15 / 8 | 42 / 64 | 37 / 108 |
| tags_all | 9 / 5 | 32 / 43 | 64 / 49 |
| vibes | 7 / 4 | 35 / 44 | 80 / 43 |
| area | 8 / 6 | 22 / 51 | 30 / 43 |
| radius | 15 / 12 | 38 / 59 | 74 / 59 |
| travel | 16 / 14 | 41 / 64 | 86 / 92 |
| open | 16 / 13 | 43 / 64 | 94 / 125 |
| rating | 7 / 5 | 30 / 39 | 63 / 36 |
| price | 10 / 9 | 24 / 47 | 40 / 46 |
| band | 12 / 10 | 23 / 47 | 32 / 50 |
| bookable | 15 / 12 | 28 / 53 | 48 / 56 |
| diets | 14 / 12 | 36 / 47 | 72 / 55 |
| allergen | 12 / 10 | 33 / 43 | 64 / 48 |
| going_out | 15 / 13 | 54 / 74 | 128 / 121 |
| 105 pairs: middle, slowest | 10, 16 / 7, 15 | 24, 56 / 42, 73 | 37, 130 / 38, 135 |

- **Slowest after, of all 1,089: 271 ms** (open now alone, 20,000 places). Nothing is over 300 ms.
- **Some lists are slower than before:** a list with no words now looks at the whole city. At 20,000 places "open now" went from 75 to 271 ms and travel time from 46 to 184. Words are mostly faster.
- Very broad words ("restaurant kitchen bar grill cafe", 20,000): 187 / 182 ms. The first call on a new connection is slower: 237 ms.
- Meaning search, 20,000 places, no filter: 104 / 226 ms, first call 298 ms. With "can book": 89 / 84 ms.
- Signed in with a diet and a taste, places and events, 20,000: no filter 70 / 150, open now 75 / 255, "restaurant" 149 / 100 ms.
- On 309 places all 363 first screens hold the same rows in the same order as before. On 6,000 and 20,000 the three lists with no filter are the same too, and no list has fewer rows on its first screen.

**Plans (EXPLAIN ANALYZE, 20,000 places, "can book").** Before: the location index gives 2,000 places, 519 of them can be booked, and the rest of the 3,406 are never looked at. After: a read of all 20,000 documents (11 ms), each place looked up by its key and filtered (3,406 left), those sorted by distance (8 ms), then scored. With the word "cafe" and a rating: before, 1,000 of the word's matches were kept and 62 passed the rating; after, 2,484 matches are checked and 128 pass.

**Whole lists.** 66 lists on 20,000 places were walked page by page and compared with a copy of the function without any cut: 43 whole, with the exact number; 23 say that there is more, and there is; 0 wrong.

## Tests run

| Tests | Count line |
| --- | --- |
| All of `supabase/tests`, fresh database, `supabase test db` | `All tests successful. Files=82, Tests=6087`, `Result: PASS` |
| The new database test without the step | 36 of 36 red |
| The new API test, with / without the step | `Tests  3 passed (3)` / `Tests  3 failed (3)` |
| API, the 53 files that use search, places, feeds, events or the finder, in three parts | `Tests  228 passed (228)`, `Tests  229 passed (229)`, `Tests  208 passed (208)` |
| `packages/ranking`, unit | `Test Files  21 passed (21)`, `Tests  382 passed (382)` |
| `packages/ranking`, database (with its 60 search questions) | `Test Files  10 passed (10)`, `Tests  140 passed (140)` |
| `packages/ranking`, SQL | `total 299 checks, 0 failed, 0 files with problems` |
| `scripts/test/role-rights.test.mjs`, started by hand | `# tests 4`, `# pass 4`, `# fail 0` |
| Web, search | `Test Files  2 passed (2)`, `Tests  58 passed (58)` |
| Phone, search | `Test Files  6 passed (6)`, `Tests  49 passed (49)` |

Types: API, web, ranking clean. Lint: ranking clean, and the new API test file. No older test was changed. The step was run twice on one database without a fault.

Not run: the rest of the API's, the web's and the phone's tests, a browser.

## Done when

1. **Every filter before the cut, words too, no cut list reads as whole:** yes. One exception, with its row: the 60 closest in meaning.
2. **Speed at 309, 6,000 and 20,000, alone and in pairs, with and without words, time and plan:** yes. Nothing over 300 ms. No index needed.
3. **The step:** yes. The only number used, runs twice, same owner and rights (tested). Hidden places, places not checked yet and a made-up venue that was taken away: a test each. A hidden area: in the API test, because the API leaves it out, not the database.
4. **Callers:** the search route and Tilly's finder are tested in a big city. Web and phone read the same answer; their own tests pass unchanged. The phone's paging past row 500 has a row.

## Known limits

- The made-up places are spread evenly. A real city is not, so real times will differ.
- A made-up venue that is live is found by search, as before. It carries its label; what keeps it from real people is that it is taken away.

## What is left

Three rows in `docs/OPEN-ITEMS.md`, all minor: the words for a list by meaning, the finder's own late checks, the phone's paging past 500.
