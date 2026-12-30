# pxsearch1, check round 1 of 2: a filtered search is whole also in a big city

Reviewed commit: `b28acffdd` on `pxsearch1-filter-steps-5aocys`, against `58fc73450` and `origin/main` at `b8ba3f4b8`
Blockers: 0
Majors: 2 (main has both; this step caused neither, and neither is in the step)
Minors: 3
Tests: pass
Verdict: may it land: **yes**, with the rows below added to `docs/OPEN-ITEMS.md`. The database step does what it says. Both majors are in one file it does not touch, `packages/ranking/src/client.ts`, and each has a small fix that was tried. Mend both before any site is filled with real places. If nothing may land with any open major, even one from main, the answer is no until those lines are mended.

The checker did not write the code. Made-up data only, on one machine with 4 processors. "Tried" means on a real local server and database. "Read" means in the code only.

The branch starts from `58fc73450`, which is not on main yet. Landing it lands that work too. Main is behind it, so there is no conflict.

## Findings

### Major 1. With no kind picked, a filter only places have ends the list after about one page (main too, known row, now confirmed for the phone's search)

- **Where:** `packages/ranking/src/client.ts:194` (`kinds.length > 1 ? rows.slice(...)`). The database drops events for such a filter and skips the earlier rows itself. The client then skips them a second time.
- **Who meets it:** the phone. With "Everything", its normal state, it names no kind (`apps/mobile/src/features/search/model.ts:107`). The website asks for places alone, so it is safe. The open row says "other callers may be"; it does not name the phone.
- **Trigger, tried** through the API, 6,000 places, no kind named:

| Filter | Match in the tables | Shown, then "no more" | With `kinds=place` |
| --- | --- | --- | --- |
| Can book | 187 | 40 | 187 |
| Rating 4 | 188 | 43 | 188 |
| Price band 2 | 189 | 40 | 189 |
| Tag / vibe | 200 / 209 | 41 / 36 | 200 / 209 |
| Diet / allergen | 207 / 194 | 41 / 45 | 207 / 194 |
| Can book, with a word | 106 | 49 | 106 |

- **Smallest fix, tried:** in the client, when more than one kind is asked for and one of these seven filters is on, leave events out of `kinds` before asking. All seven filters and the list with a word were then whole. The ranking tests pass with it (382 and 140).
- The phone app itself was not run. Its question was read, and the same question was sent to the API.

### Major 2. Two places with almost the same score can swap at the edge of a page: one is shown twice, the other never (main too, new finding)

- **Where:** `packages/ranking/src/client.ts:191` and `:193`. The database orders by the full score but sends it with six digits. The client then sorts each page again by the short score and the ID. When the last row of a page and the first of the next look equal, the two orders can differ.
- **Trigger, tried:** "dinner" within 6 km in a city of 6,000. The first row of page 10 repeats the last row of page 9, and one place is missing. It is the same on every run. The old function does it too, one page earlier.
- **How often:** 3 of 2,904 lists walked, all three with the same pair of places. In a second count, 1 of 867 page edges. All were lists of more than 528 rows; a shorter list can have it too.
- **Smallest fix, tried:** ask for `score::float8 as score`. The same 121 lists were then all right, and the ranking tests pass with it.

### Minor 1. Among equal word matches, the 1,000 kept are not the nearest, and which ones they are is left to chance (main too; a little better here)

- **Where:** `supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql:202`, `order by o.by_words desc` with no second key.
- **Trigger, tried:** 20,000 places, thousands of them with the same text rank. Compared with the list without any cut:

| Word | True first 50 shown here | Old function | With the fix |
| --- | --- | --- | --- |
| grill | 16 | 11 | 50 |
| bar | 18 | 14 | 45 |

- The list does say that there is more, so nothing is claimed that is not so. But good places nearby are not on the first page.
- New here: when the database was forced to use its other way of running the query, "grill" gave a different list (10 of 50 the same). The old function gave one list each time. It did not happen by itself in 14 calls in a row or in the walks. If it did, pages could repeat or skip rows.
- **Smallest fix, tried:** `order by o.by_words desc, o.location <-> c.origin, o.place_id`. The list is then the same both ways, the 36 new database checks pass, and the times are about the same.

### Minor 2. Events by meaning: the travel limit still comes after the cut to 60 (main too)

- **Where:** the same file, `:351` and `:353`. The hand-over says that events are filtered first. For travel time that is not so.
- **Trigger, tried:** 70 far events closest in meaning and 3 near ones, travel limit 30 minutes: 0 of the 3 shown. With a distance limit instead: 3 of 3.
- The website and the phone send a travel limit only with Right Now. On the phone that is places alone (read), so few people will meet this.
- **Smallest fix, tried:** move the limit into the step before the cut, beside the price line (`:334`). Then 3 of 3, and the 36 checks pass.

### Minor 3. At 20,000 places the database serves about half as many searches a second (new here)

- **Trigger, tried:** 8 people searching at once, a mix of six searches. Before: 62 a second, middle 126 ms, 95 of 100 under 241 ms. Now: 30 a second, middle 314 ms, 95 of 100 under 487 ms, slowest 702 ms.
- It is the price of looking at the whole city. It is still usable. **Smallest fix, not tried:** none needed now; measure again on the real machine once real places are in.

## 1. Is every row there once, and is the count or "more" true?

Six made-up cities: 6,000 and 20,000 places, each with the matches near, far or spread. Every city also held hidden, unchecked and closed places, and everyday places such as shops. No filter, all 15 filters alone and all 105 pairs, each with no words, a word in names, "cafe" and "dinner". Every list was walked to its end through the API, 48 at a time, asking for places, and compared with a count written straight on the tables.

| Lists | Whole, exact | Empty, rightly | More than can be read, and it says so | Wrong |
| --- | --- | --- | --- | --- |
| 2,904 (11,562 calls) | 2,541 | 54 | 309 | 3 of the 309, all major 2 |

- No match was missing and no place was there that should not be, other than major 2.
- 125 of these lists had no match for the word. They show what fits the filters and say that the words were not matched, as before.
- Ratings and allergens were set in the search table itself, so for those two the count starts there. The rest comes from the place and tag tables.
- Places and events together, 8 lists of up to 528 rows at 20,000 places and 3,000 events: each is the two lists merged, nothing twice. The ninth, "can book", shows major 1.

## 2. Order of the rows

| City | Lists compared, old and new | Result |
| --- | --- | --- |
| 309 places | 1,904 | all the same: rows, order, scores, flags and card |
| 1,500 places | 1,904 | the same, but for "dinner": more rows now, in the same order |

For "dinner" the old function took only the nearest 300 of the kind. In 7 of those lists some old rows moved past the end of what can be read (one list: past its first 50), because better ones came in. Visitor, member with a group, member with a diet, allergy and taste, and a person under 18 were compared. Lists of places were compared to their end, lists with places and events on their first 50 rows.

## 3. Rights

- **Database, 65,320 rows of places and 3,304 of events** (cities of 1,500 and 6,000 places; visitor, two members and a person under 18): no hidden, unchecked, removed or closed place, no everyday place unasked, no event that is hidden or at a venue that is not live.
- **Under 18:** no 18+ or 21+ place or event. For everybody else every such place carries its age flag.
- **Made-up venue:** a live one is found, as before. One that was taken away is not found.
- **Through the API,** 9 searches with and without a kind: visitor, member and two staff roles see exactly the same rows. A visitor for whom our web server says "under 18", and a member who said so, see none that are 18+.
- **Function:** same owner, same grants, same settings, one version only. The two app roles are refused; the service role may call it.

## 4. The step on a database with data

- Run on 20,000 places while 8 clients searched, held open for 2 seconds, saved, then run again. **No search failed or waited for it.** The slowest in those seconds was 577 ms; later, on the new function, up to 691 ms.
- The function is replaced in 13 ms. The only strong lock is on the function's own entry, which stops another change to that function, not a search. No table is locked and no row of data changes (compared before and after).
- Run twice: the same function, grants and owner.
- The body starts from the live text. Compared line by line with the function before the step: only the described changes, and the 18+ line is kept.

## 5. Speed against the old function (the same on main)

Milliseconds, before / now, middle of three, 49 rows, 20,000 places, one long-lived connection. No filter and 15 filters alone.

| Search | Middle | Slowest |
| --- | --- | --- |
| No words | 57 / 88 | 114 / 255 |
| cafe | 80 / 38 | 148 / 107 |
| dinner | 68 / 64 | 189 / 159 |
| By meaning, every place with its vector | 210 / 83 | 377 / 311 |
| Member with taste, places and events | 75 / 92 | 132 / 288 |
| The same with a word | 130 / 64 | 230 / 138 |
| 105 pairs: no words | 53 / 76 | 168 / 258 |
| 105 pairs: cafe | 46 / 31 | 116 / 90 |
| 105 pairs: dinner | 61 / 63 | 377 / 208 |

- 6,000 places, one run each: slowest 146 ms.
- First call on a new connection, 20,000 places: up to 132 before, up to 279 now.
- With the database's other way of running the query: up to 324 ms. No search was too slow to use.
- Through the API with four walks at once: slowest 787 ms at 20,000 places.
- Two early answers of 3 and 5 seconds came from the checker copying that database at that moment. Both walks were repeated: slowest 336 ms.

## 6. Tests: pass

| Tests | Count line |
| --- | --- |
| New database test, with the step | `ok 36`, `not ok 0` |
| The same, without the step | `ok 0`, `not ok 36` |
| New API test, with the step | `Test Files  1 passed (1)`, `Tests  3 passed (3)` |
| The same, without the step | `Test Files  1 failed (1)`, `Tests  3 failed (3)` |
| New text test, and the one for the earlier step | `Test Files  2 passed (2)`, `Tests  7 passed (7)` |
| API, search and who may see what, two parts | `Test Files  4 passed (4)`, `Tests  62 passed (62)`; `Test Files  5 passed (5)`, `Tests  47 passed (47)` |
| Finder, freshness, takes: the files that search | `Tests  5 passed (5)`, `Tests  2 passed (2)`, `Tests  44 passed (44)` |
| Ranking, on a database with the step | `Test Files  10 passed (10)`, `Tests  140 passed (140)` |
| The other database test that names the function | `ok 66`, `not ok 0` |

- **Older tests, none weaker:** no older test file is changed; the step's three test files are all new.
- Types of the ranking package and lint of its new test: clean.
- The new tests do not show major 1 or 2: they always name the kind, and their lists have no near-equal scores at a page edge.

## Not checked

- The phone app and the website in a browser. The phone's question was read only.
- Real places, and the machine the real site will run on.
- The whole of the database, API, web and phone tests. The builder's count lines were read, not repeated.
- A search made for a plan with several members.
- The three rows the builder left open (words for a list by meaning, the finder's late checks, the phone past row 500): read, not tried.

## Ready rows for docs/OPEN-ITEMS.md

The first replaces the row "pxwalk1 round 2, A".

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxsearch1 round 1, major 1; pxwalk1 round 2, A (main too) | packages/ranking/src/client.ts:194; apps/mobile/src/features/search/model.ts:107 | **CONDITION: before any site is filled with real places.** With no kind named and a filter only places have (can book, rating, price band, tag, vibe, diet, allergen), the list ends after about one page: 40 of 187 shown. The phone asks this way when "Everything" is on; the website does not. Fix, tried: leave events out of `kinds` in the client when such a filter is on. Needs a test with more than one page and no kind. | major |
| pxsearch1 round 1, major 2 (main too) | packages/ranking/src/client.ts:191, :193 | **CONDITION: before any site is filled with real places.** The database sends scores with six digits and the client sorts each page again by them, so two near-equal places can swap at a page edge: one shows twice, the other never. Fix, tried: ask for `score::float8 as score`. | major |
| pxsearch1 round 1, minor 1 (main too) | supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql:202 | When more than 1,000 places match a word equally well, the 1,000 kept are not the nearest: "grill" showed 16 of the true first 50. Fix, tried: order by text rank, then distance, then ID, in a new step. | minor |
| pxsearch1 round 1, minor 2 (main too) | supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql:351, :353 | Events found by meaning are cut to 60 before the travel limit, so near ones can be lost. Fix, tried: apply the travel limit beside the price line (:334), in a new step. | minor |
| pxsearch1 round 1, minor 3 | supabase/migrations/20261224090700_pxsearch1_01_filters_before_cut.sql | At 20,000 places and 8 people at once the database serves about 30 searches a second, before 62. Measure again on the real machine once real places are in. | minor |
