# pxwalk1, short check of the one extra repair: every list with each filter

Reviewed commit: `f0f71e8a6` on `pxwalk1-fix2-8ccam5`, against `3faccf587` and `origin/main` at `d9959bbac`
Blockers: 0
Majors: 1 (main has it too; this repair did not cause it and makes it smaller)
Minors: 2 (one new and small, one main has too)
Tests: pass
Verdict: may it land: **yes**, with the row for major 1 added to `docs/OPEN-ITEMS.md`. Majors A and B are closed by their own triggers. Major 1 is in the search database function, needs a migration, and is worse on main than here. If the rule is that nothing lands with any open major, even one from main, the answer is no until that migration is in.

The checker did not write the code. Made-up data only, on one machine. "Tried" means on the real local server and database. "Read" means in the code only.

`main` moved to `62f5eddc1` during the check. That commit touches no search file, and the branch merges with it without a conflict. The merged result was not tested.

## 1. Majors A and B by their own triggers

| Finding | Closed? | Seen |
| --- | --- | --- |
| Major A: a list with a filter only places have ended after page 1 | **Yes** | "Can book on Plansy": 48, 48, 48, 21 = 165 of 165. Every such filter is whole, see below |
| Major B: "There are more results." when nothing more is shown | **Yes** | The words are now "There may be more on the next one." Page 11 says "Narrow your search to see if there is more." Both are true in every walk |

### The walk

466 lists: 17 filters and pairs of filters, each alone and with a kind, open now, Right Now, each kind of place, three areas and eight searches by words; and the filters again on the map. Each was walked to its end by its own "Show more results" link, with the page's own code against the real server. The rows were compared with the server's rows for each kind alone, 20 at a time. For the filters with nothing else on, they were also compared with a separate count in the database.

| Filter | Pages | Shown, different | Database has |
| --- | --- | --- | --- |
| Can book on Plansy | 48, 48, 48, 21 | 165 | 165 |
| Price up to $ / $$ / $$$ | 35 / 48, 47 / 48, 48, 48, 14 | 35 / 95 / 158 | 35 / 95 / 158 |
| Rating 4 / 4.5 and up (made-up ratings) | 48, 48, 48, 10 / 48, 39 | 154 / 87 | 154 / 87 |
| Tags: outdoor, live music, good for dates | 4, 2 and 4 pages | 165 / 56 / 157 | 165 / 56 / 157 |
| Tags: with friends, big groups, rooftop, late night | 4, 3, 5 and 5 pages | 149 / 132 / 211 / 193 | 149 / 132 / 211 / 193 |

| Question | Answer |
| --- | --- |
| Is any row shown twice? | No, in no walk |
| Is every row reached? | Yes in the made-up city as it comes (309 places in search), also with made-up tags and ratings and 170 more club nights. **No in a big city: major 1** |
| Is the end said only when it is so? | "There are no more results." was never said too early. **In a big city a cut list gives a whole number, as if it were all: major 1** |
| Does each count name the rows on its page? | Yes, on every page |

- One of the 466 lists differed from the comparison: "dinner in westlands" shows the 10 places that match. Asked for events alone, the server finds none that match and gives other events in that area as stand-ins (read in the code). The page is right to leave them out.
- With 170 club nights late in the list, "Events": 34, 38, 11, 1, 0, 4 = 88 of 88. With 601: 11 pages, page 11 says the list goes no further.
- In a browser on the production build, at 393 and 1440 wide: six filter and event lists and two searches with things to do, followed by the links. Every row once, the same at both widths. The six lists were also measured for sideways overflow: none.

## Findings

### Major 1. In a city with many places, a list with "Can book", a price or a rating leaves out most matches and gives a whole number

- **Where:** `supabase/migrations/20261212170000_pt26_vibe_tags.sql:191` and `:206` (the live version of the search function). Seen on the page at `apps/web/app/(consumer)/search/SearchView.tsx:142`.
- **Why:** with no words, the function first takes the nearest places to the city centre, and only then applies these three filters. It takes 5,000 when a kind of place is set, else 2,000. This repair makes the server set the kinds, so it moves the limit from 2,000 to 5,000. Places further out are never looked at, and the server says there is no more.
- **Trigger, tried:** 6,000 made-up places near the centre that do not match the filter.

| List | Matches | Shown here | Shown by main's page |
| --- | --- | --- | --- |
| Can book on Plansy | 165 | 2, "2 results" | 1 |
| Price up to $ | 35 | 0, "Nothing matches all of that." | 0 |
| Price up to $$ / $$$ | 95 / 158 | 2 / 2 | 2 / 2 |
| Rating 4 and up | 154 | 3, "3 results" | 2 |
| Rating 4.5 and up | 87 | 0, "Nothing matches all of that." | 0 |

- **Does it matter for the real city?** Yes, by the repository's own numbers. `STATUS.md` counts the first Nairobi import: 7,781 places in the kinds this list looks in, so about 2,800 of the furthest would never be looked at. For main it is about 7,200 of 9,171.
- The same happens with Right Now, "Open now" and "Places" beside these filters, and with an area of more than 5,000 places. The two areas tried away from the centre and the three tag chips tried were whole.
- Words with these filters have a like limit of 1,000 (`:175`). A search for "cafe" that can be booked showed 11 where at least 12 match.
- **Smallest fix, tried on a throwaway database:** in the search function, count these three as filters (`has_filters`), and apply them inside the step that takes up to 5,000 (`:206`), as tags already are. All 49 lists tried were then whole in the big city: "Can book" 48, 48, 48, 21 = 165; nothing missing, nothing twice. It needs a new migration and a database test with more than 5,000 places. It does not mend the limit for words, and speed was not measured.
- **Main too:** yes. Not caused by this repair.

### Minor 1. The new "+" on things to do can be lost when an area is hidden

- **Where:** `apps/web/app/(consumer)/search/load.ts:19` and `:28`. The server takes 48, then drops things in an area hidden by a notice (`apps/api/src/modules/activities/routes.ts`, `adviseByArea`). 47 are left, so the page takes the list for whole.
- **Trigger:** more than 48 things to do match and one of the first 48 is in a hidden area. Read, not tried.
- **Smallest fix, not tried:** the server says whether it had more. **Main too:** yes, main never shows a "+" for things to do.

### Minor 2. "Events" with a filter only places have always says nothing matches

- **Where:** `apps/web/app/(consumer)/search/SearchView.tsx`, the filters form. **Trigger:** pick Events and a price, a rating, a tag or "Can book". Tried: always "Nothing matches all of that." Events do have prices, so a person may think no event is cheap enough.
- **Smallest fix, not tried:** say that these filters are for places. **Main too:** yes.

Minor C of round 2 (a link that leads to empty pages) is still open and has its row.

## 2. Did this change break or open anything?

- No. With no such filter on, or with a kind picked, the server is asked exactly as before.
- Asking for places alone also fills the pages (48 in place of 35).
- Things to do cut at 48: "48+ results" alone, "96+ results" beside places. Tried with 60.
- A place closed for good is one column at 1440 (1136 px); an open one keeps two (716 and 380 px). Nothing sideways. Looked at on screen; this was only tested before.
- All changed words are plain. The list of them in the repair's paper is whole.

## 3. Tests: pass

The whole website app, with the size check:

```
 Test Files  243 passed (243)
      Tests  3188 passed (3188)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Two earlier starts of the same run failed because the checker had not yet built the shared packages it needs (`Test Files  165 failed | 78 passed (243)`, then `162 failed | 81 passed (243)`). That was the checker's set-up, not the code.
- Type check and lint of the website app: both exit 0.
- Search and page tests with the change: `Tests  72 passed (72)`.
- **New tests, red without their change:** yes. With the four source files put back: `Tests  12 failed | 60 passed (72)`. They are the 6 new tests and the 6 whose words changed.
- **Older tests, none weaker:** three lines changed, each only for the new words; one of them now refuses the new words as well. None removed or skipped.
- The new tests do not show major 1: their stand-in server has no such limit.

## Not checked

- Real phones and a real screen reader. Map pictures; pins were counted.
- Signed-in pages, the browser test suite, the repository's database tests, other packages' tests.
- The real imported places. Major 1 was tried with made-up ones; the real numbers are from `STATUS.md`.
- Whether the phone app has major 1. It uses the same server search, so it may.
- The speed of the fix tried for major 1.

## Ready rows for docs/OPEN-ITEMS.md

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxwalk1 round 3, 1 (main too) | supabase/migrations/20261212170000_pt26_vibe_tags.sql:191, :206 | Search looks only at the nearest 2,000 or 5,000 places before it applies "can book", price or rating, so in a big city most matches are left out and the count reads as whole. Fix, tried: count these three as filters and apply them inside the 5,000 step, in a new migration, with a test of more than 5,000 places. Searches by words have a like limit of 1,000 (:175). | major |
| pxwalk1 round 3, 2 (main too) | apps/web/app/(consumer)/search/load.ts:19, :28 | The "+" on things to do is lost when one of the first 48 is in a hidden area. Fix, not tried: the server says whether it had more. | minor |
| pxwalk1 round 3, 3 (main too) | apps/web/app/(consumer)/search/SearchView.tsx | Events with a price, rating, tag or "can book" always says nothing matches; these filters are for places. Fix, not tried: say so. | minor |
