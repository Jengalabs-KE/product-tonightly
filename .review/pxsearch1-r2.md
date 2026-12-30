# pxsearch1, check round 2 of 2: a filtered search is whole also in a big city

Reviewed commit: `1b1f1e9c7` on the branch of pxsearch1-fix1, against `origin/main` at `73f414ba8`
Blockers: 0
Majors: 1 (main has it too; it is in a phone file this work does not touch)
Minors: 3
Tests: pass
Verdict: may it land: **yes**, with the rows at the end put into `docs/OPEN-ITEMS.md`. The database step and the search client do what they say, and nothing got worse. The major must be mended, as its own small piece, before any site is filled with real places. If nothing may land with any open major, also one from main, the answer is no until that one line is mended.

The checker did not write the code. Made-up data only, one machine with 4 processors. "Tried" means on a real local database and API.

`main` has since moved to `c4c1100f9`. Landing now meets one conflict, in `STATUS.md` (text only). Nothing on main since then touches the search.

## Findings

### Major 1. On the phone, a list without words gets stuck once 20 bars and clubs have been left out of it (main too)

- **Where:** `apps/mobile/src/features/search/SearchScreen.tsx:139`. The phone skips as many rows as it holds. The server leaves bars and clubs out after it has cut the page (`apps/api/src/modules/places/discovery.ts:160`), so the phone holds fewer rows than it has passed. Each next page starts too early. After 20 such rows the next page brings only places the phone already has, and it asks for the same page for ever.
- **Trigger, tried** on the phone's real search screen in the test environment (no phone), against the real API, 6,000 places, "Everything" on, no words. "Show more" was pressed 25 times:

| Filter | Match | Shown | What the screen says |
| --- | --- | --- | --- |
| Can book | 207 | 71 | "71+ results", and "Show more" brings nothing |
| Rating 4 | 203 | 67 | "67+ results", the same |
| Can book, with a word | 39 | 39 | "39 results", right |

- The same questions sent to the API: all seven filters stop at 64 to 81 of about 210 at 6,000 places, and at 59 to 81 of about 660 at 20,000. With a word they are right. A list with no filter stops as well.
- **Before this work** the same lists ended at 20 or 21 and said "no more". So this work makes them better, but not whole.
- The row "pxsearch1, phone" in `docs/OPEN-ITEMS.md` names the cause, but as minor and "not tried". It is larger than that: most of the list can not be reached.
- **Not so in the notes:** the closed row says that such a filter "gives the whole list when no kind or both are named, as the phone asks". The server does. The phone does not, in a city with bars. The new API test does not see it, because its made-up city holds only food places.
- **Smallest fix, tried:** ask for `pages.length * PAGE` in place of `items.length` (and import `PAGE`). Then 207 of 207 and 203 of 203, "Show more" goes away at the end, and the phone's 53 search tests pass.
- **Another fix, tried:** let the server ask for its first categories also when one of the seven filters is on and no kind is named. The seven were then whole, but the list with no filter still got stuck. The fix on the phone is the better one.

### Minor 1. Meaning: the 60 kept are the same each time only while the database sorts them itself (main too, from reading: it took its 60 before the filters)

- **Where:** `supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql:215`. The two-part order can also be read from the vector index, which is close but not exact.
- **Trigger, tried:** with sorting, whole-table reading and two kinds of join all switched off by hand, 1 list of 12 showed one place twice and left one out. The other 11 were right.
- The database did not choose this way by itself in any try: it thinks that it costs more than 100 times as much. In its normal ways all 48 lists were exactly the true 60.
- **Smallest fix, not tried:** number the rows by distance first and keep the first 60, as the events part does.

### Minor 2. The phone past row 500 (main too, known row, now confirmed)

- **Trigger, tried:** the API answers a skip of 500 and refuses 520. The phone then says "That didn't load. Try again", and that never helps. With major 1 mended, more lists will reach this point.
- **Smallest fix, not tried:** stop at the last page and say so, as the web does.

### Minor 3. Fewer searches a second at 20,000 places (new here, known row)

- **Tried:** 8 people at once, a mix of six searches, 9 seconds each way, twice. Main: 45 and 33 a second. Now: 26 and 26. The row to measure it again on the real machine stands.

## 1. The first commit

Commit `4950795fe` is `git diff 58fc73450 b28acffdd`: the same patch ID (`eec71076f373...`) and the same added and removed lines, 7 files, +762 -1. The other commits hold only the notes of round 1, the repair and the hand-over. The whole database was written out with main's steps and with this one more: the only difference is the body of `ranking.search`.

## 2. The findings of round 1, and is every list whole?

Two made-up cities, 6,000 and 20,000 places, with 900 and 3,000 events. No filter, the seven filters alone, all 21 pairs; no word, a word in names, "cafe", "dinner"; no kind, places, both. Then each of the seven beside open now, area, price and distance. Every list was walked to its end through the API and compared with a count written straight on the tables. Rating, diet and allergen were set in the search table, so for those three the count starts there.

| City | Lists (calls) | Whole, exact | Empty, rightly | Longer than can be read, and it says so | No count written | Wrong |
| --- | --- | --- | --- | --- | --- | --- |
| 6,000 | 419 (1,213) | 396 | 7 | 14 | 2 | 0 |
| 20,000 | 419 (2,593) | 330 | 7 | 80 | 2 | 0 |
| 6,000, **main** | 419 (832) | 172 | 7 | 11 | 2 | 227 |

| Finding of round 1 | Its own trigger | Near forms |
| --- | --- | --- |
| Major 1, skipped twice | Mended: 7 filters, no kind, also with words | Both kinds the other way round; a filter only places have beside one that both have; events alone with such a filter: empty, rightly. All right |
| Major 2, near-equal scores | Mended: "dinner" within 6 km, pages of 48 and 20 | A word that all 20,000 names hold; places on one spot with the same name; places and events merged. All right |
| Minor 1, equal word matches | Mended: all rows are among the nearest 1,000 | From the edge of the city; with "open now"; the database pushed another way. All right |
| Minor 2, travel limit for events | Mended: 0 far ones | With a price; with a category; with a distance in place of the limit. All right |

## 3. Page edges

16 kinds of long list, up to 528 rows, in pages of 48, 20 and 7. Each was read again, and again with the database pushed other ways: 274 lists, 2,884 pages. **Nothing twice, nothing missing, no other order.**

- At 6,000 places all nine ways were tried. At 20,000 six; the three left (no sorting, no index, vector index) were too slow to finish in 9 minutes. Those settings are never on in real use.
- Lists by meaning: 60 lists at 20,000 places, five ways, against the exact 60 nearest. Only minor 1.
- Places and events with 20 seconds or 2 minutes between two pages: 48 walks, no harm done.

## 4. Rights

- 89,846 rows of places and 6,600 of events, for six people (visitor, member, said under 18, under 18 by date of birth, a member of 20, a member with a diet and an allergy), in both cities: no hidden, unchecked, taken-away or closed place; no everyday place unasked; no hidden or cancelled event, and none at a place that is not live.
- Under 18: no 18+ or 21+ place or event. The member of 20 sees no 21+ place. For everybody else every such place carries its age flag.
- Nothing against the diet or the allergy. 281 lists short enough to be read to the end were compared with a count of what each person may see: all exact.
- In the everyday test city, 240 lists for a visitor and three members, 7,227 rows: old and new function give the same rows, order, scores, flags and card.
- Function: same owner, same grants, same settings, one version. The two app roles are refused.

## 5. The step on a database with data

- Run on 20,000 places while six clients searched, held open for 2 seconds, saved, then the same again. **No search failed and none waited for it** (574 searches; slowest 561 ms).
- It took 8 ms and 3 ms. The only strong lock is on the function itself. No row of data changed. The second run left the same function, owner and grants.

## 6. Speed against main

Milliseconds, main / now, 20,000 places, 49 rows, one connection, middle of three. No filter and 15 filters alone.

| Search | Middle | Slowest |
| --- | --- | --- |
| No words | 56 / 100 | 105 / 231 |
| Places and events, no words | 62 / 114 | 118 / 245 |
| cafe | 89 / 41 | 154 / 117 |
| dinner | 43 / 50 | 137 / 113 |
| A word in one name of seven | 85 / 37 | 174 / 70 |
| A word in every name | 180 / 166 | 415 / 402 |
| By meaning, every place with its vector | 198 / 110 | 419 / 258 |

Lists without words are slower, most lists with words are faster. All are usable.

## 7. Tests: pass

| Tests | Count line |
| --- | --- |
| SQL test of the step | `ok 41`, `not ok 0` |
| The same on round 1's step | 4 red (36 to 39); the fifth new one guards what was right already, as the builder says |
| The same on main's function | 39 red |
| Ranking, unit | `Test Files  21 passed (21)`, `Tests  386 passed (386)` |
| Ranking, database | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| Ranking, SQL | `total 299 checks, 0 failed, 0 files with problems` |
| The other SQL test that names the function | `ok 66`, `not ok 0` |
| API, search and who may see what, part 1 (both big-city files) | `Test Files  8 passed (8)`, `Tests  99 passed (99)` |
| The same, part 2 | `Test Files  10 passed (10)`, `Tests  97 passed (97)` |
| API, asking the finder and files near it | `Test Files  12 passed (12)`, `Tests  186 passed (186)` |
| Phone, search | `Test Files  7 passed (7)`, `Tests  53 passed (53)` |
| Web, search | `Test Files  4 passed (4)`, `Tests  62 passed (62)` |

| New tests without their change | Result |
| --- | --- |
| `whole-pages.test.ts` | `Tests  3 failed (3)` |
| `search-phone-pages.test.ts` | `Tests  7 failed (7)` |
| `search-big-city.test.ts`, on main's function | `Tests  3 failed (3)` |
| `client.test.ts` and `pxsearch1-migration.test.ts`, the four new | `Tests  4 failed | 6 passed (10)` |

**Older tests, none weaker:** the seven test files only gain lines; none is removed or changed. One new phone test is green both ways; the hand-over says so.

## Not checked

- The phone app on a phone, and the website in a browser. The phone's search screen ran in the test environment only.
- Real places, and the machine the real site will run on.
- A search for a plan with several members by hand; the package's own tests of it pass.
- Types and lint, and all other tests of the database, API, web and phone.
- An event that starts just between two pages, in a list with places. For events alone it did no harm.

## Ready rows for docs/OPEN-ITEMS.md

The first two replace the row "pxsearch1, 30 Dec 2026, phone". In the closed row "pxsearch1 round 1", change "as the phone asks" to "from the server; for the phone see pxsearch1 round 2, major 1".

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxsearch1 round 2, major 1 (main too) | apps/mobile/src/features/search/SearchScreen.tsx:139 | **CONDITION: before any site is filled with real places.** With no words, the phone's list gets stuck once the server has left 20 bars and clubs out of it: "Can book" shows 71 of 207 and "Show more" brings nothing. Fix, tried: skip `pages.length * PAGE` in place of `items.length`. Needs a test in which the server leaves rows out of its pages. | major |
| pxsearch1 round 2, minor 2 (main too) | apps/mobile/src/features/search/SearchScreen.tsx (`loadMore`); packages/contracts/src/discovery.ts:109 | Past row 500 the server refuses, and the phone says "That didn't load. Try again", which never helps. Fix, not tried: stop at the last page with the web's words. Do it together with major 1. | minor |
| pxsearch1 round 2, minor 1 | supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql:215 | If the database ever reads the 60 closest in meaning from its vector index, a place can show twice and one be left out. It did not do so by itself. Fix, not tried: number the rows by distance first and keep 60, as for events, in a new step. | minor |
