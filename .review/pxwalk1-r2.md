# pxwalk1, check round 2 of 2: the repair of the small findings of the signed-out web walk

Reviewed commit: `3faccf587` on `pxwalk1-fix-3s8xns`, against `81cf3b786` and `origin/main` at `31dbdfcc9`
Blockers: 0
Majors: 2
Minors: 3 (2 that main has too)
Tests: pass
Verdict: may it land: **no**, until the two majors are mended. One is one more line in one file, the other is a few words. Both were tried.

The checker did not write the code. Made-up data only, on one machine. "Tried" means on a running production build with a real local database. "Read" means in the code only. `main` had not moved past the repair; it merges without a conflict.

## 1. The findings of round 1, each by its own trigger

| Round 1 | Closed? | Seen |
| --- | --- | --- |
| Major 1, trigger 1 (wrong numbers) | Yes | "34+ results", "Page 2: 38 results", "Page 3: 16 results". 88 events, each once. Every count named the rows on its page |
| Major 1, trigger 2 (170 club nights more; the end said too early) | Yes for events and areas. **No for lists with a filter that only places have: major A.** And the new words can be wrong the other way: **major B** |
| Minor 1 (things to do, typed page 2) | Yes: page 1, "48 results", no page number |
| Minor 2 (small links) | Yes: 44 px at 320, 393 and 1440 |
| Minor 3 (screen reader) | Yes, as far as can be seen without one: one status line, and it is the same element after each step |
| Minor 4 (missing line in the paper) | Yes |
| Minor 5 (closed for good: "Not taking plans") | Yes: the box is gone. A place closed for now keeps it |
| Minor 6 (phone number in the hidden page data) | Yes: the number is nowhere in the page. Main still gives it |

### The walk of every list

91 lists (kinds, each area, chips, tags, filters, words, list and map), each walked to its end by its own links. Four times: the city as it comes, and with 170 made-up club nights early, spread out, or late.

| Question | Answer |
| --- | --- |
| Is any row shown twice? | No, never |
| Is every row reached? | Yes for kinds, chips for a kind of place, and words, against the server's own rows taken in other slices. **No with "Can book on Plansy", a price, a rating or a tag chip: major A** |
| Does a page say what is not so? | **Yes: majors A and B** |
| Does a list seem over when it is not? | **Yes: major A** |

- "Events" with 170 more: 6 pages, 88 of 88 events each time, also over two empty pages in the middle (34, 38, 12, 0, 0, 4).
- With 600 more: page 11 said the list goes no further. It did not say it was over.
- The same six pages in a browser at 320, 393 (light and dark) and 1440, with the keyboard, there and back: 88 rows, nothing sideways.

## Findings

### Major A. With a filter that only places have, the list ends after page 1 while most places were never shown

- **Where:** seen at `apps/web/app/(consumer)/search/model.ts:175` (what the site asks for). The cause is in `packages/ranking/src/client.ts:194`.
- **Why:** the site asks for places and events together. With one of these filters the database leaves events out and skips the earlier rows itself. The server then skips them a second time. So page 2 gets one row or none, and the server says there is no more.
- **Trigger, on the made-up city as it comes:** Search, "Can book on Plansy", "Show more results".

| Filter | Pages | Shown | There are | How it ends |
| --- | --- | --- | --- | --- |
| Can book on Plansy | 35, 1 | 36 | 151 | "Page 2: 1 result", no link on |
| Price up to $$ | 38, 0 | 38 | 95 | "There are no more results." |
| Price up to $$$ | 37, 1 | 38 | 154 | "Page 2: 1 result", no link on |

- With made-up tags and ratings added (the made-up city has none), both ratings and all seven tag chips do the same. Of 18 such lists, 15 lost between 14 and 116 places, and 11 of them said "There are no more results."
- The two lists of "35, then 1" in the papers of both earlier rounds were this. It was taken for the true end.
- **Smallest fix, tried:** in `toQuery`, ask for places only when no kind is picked and one of these filters is on:
  `const placesOnly = s.rightNow || (!s.kind && (s.bookable || s.maxPriceBand > 0 || s.minRating > 0 || s.tags.length > 0));`
  Then all 18 lists showed every place once (book: 48, 48, 48, 7 = 151 of 151). Pages are full too. Search tests pass, type check clean.
- **At the root, tried on its own:** in `client.ts`, do not cut the rows again when one of these filters is on. All 18 lists were whole too. The 380 ranking tests that need no database pass. This also helps any other caller, but it is another package.
- Add a test for each of the four filters.
- **Main too:** the server's half, yes. What a person is told, no: main has no later pages and says "35+ results", which is so.

### Major B. "There are more results." is said when nothing more will ever be shown

- **Where:** `apps/web/app/(consumer)/search/SearchView.tsx:178`. The words are new in this repair.
- **Why:** the server says "more" before it leaves bars and clubs out. If only those are left, there is nothing more to see.
- **Trigger:** 170 made-up club nights late in the list. The area Westlands: 34, 33, 28, 0, 0. Page 4 says "Nothing to show on this page. There are more results." Page 5 says "There are no more results." "Events" in Westlands: 28, 0, 0, the same on its second page. With 600, two pages in a row say it.
- **Smallest fix, tried:** "Nothing to show on this page. There may be more on the next one." The line on page 11 has the same weak spot; "Narrow your search to see if there is more." mends it (read, not seen wrong). Six tests name the old words and must change with them; no other test fails.
- **Main too:** no.

### Minor C. "28+ results" and "Show more results" when only bars and clubs are left

- **Where:** `SearchView.tsx:140` and `:146`. **Trigger:** as in major B, on the last page that has rows. The link leads to empty pages.
- **Smallest fix, not tried:** the server looks past the rows it leaves out before it says "more". **Main too:** the "+" yes, the link no.

### Minor D. A search by words says a whole number when things to do were cut at 48

- **Where:** `apps/web/app/(consumer)/search/load.ts:15`. **Trigger:** 60 made-up things to do that match a word: "63 results"; there are 75.
- **Smallest fix, not tried:** a "+" when 48 things came back. **Main too:** yes. The row for m4 in `docs/OPEN-ITEMS.md` names things to do alone, not this.

### Minor E. A place closed for good leaves an empty right column on a wide screen

- **Where:** `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:244`. The repair's own paper says so. Nothing is wrong or cut.
- **Smallest fix, not tried:** one column when the box is left out. **Main too:** no.

## 2. Did the repair break anything?

- Nothing that worked before is broken. Major A was there in round 1 and was missed by the first check. Major B is new.
- Only four source files changed besides tests and papers. An open place and one closed for now read as before.

## 3. Every changed word

| Words | Plain? | So? |
| --- | --- | --- |
| Page 2: 39 results / 1 result | yes | yes, on every page walked |
| Page 2: nothing to show | yes | yes |
| Nothing to show on this page. There are more results. | yes | **not always: major B** |
| Nothing to show on this page. | yes | yes |
| The list goes no further than this page. Narrow your search to see the rest. | yes | yes where seen |
| There are no more results. (older words) | yes | **not with the filters of major A** |

The list of changed words in the repair's paper is whole.

## 4. Tests: pass

The whole website app once, with the size check, with every server and the database stopped:

```
 Test Files  236 passed (236)
      Tests  3155 passed (3155)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Type check and lint of the website app: both exit 0.
- **New tests, red without their change:** yes. With the four source files put back: `Tests  12 failed | 56 passed (68)`. They are the 11 new tests and the 1 changed one.
- **Older tests, none weaker:** one line changed ("Results 49 to 51" is now "Page 2: 3 results"). None removed or skipped.
- **Why the tests did not catch major A:** their stand-in server gives the bookable filter full later pages. The real one does not.
- With both fixes tried, search and page tests: `Tests  6 failed | 61 passed (67)`; the six name the old words. Ranking, without a database: `Tests  380 passed (380)`.

## Not checked

- Real phones and a real screen reader.
- Map pictures: this machine did not load them. Pins were counted.
- Signed-in pages, the browser test suite, database tests, other packages' tests.
- Whether the phone app asks for later pages with these filters. If it does, the root fix of major A is the one it needs.
- Lists for an area were not compared with the database. Their totals were the same in all four walks.

## Ready rows for docs/OPEN-ITEMS.md

Majors A and B should be mended before landing. Their rows are here only if it is decided otherwise. The first row is true of main in any case, until the root is mended.

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxwalk1 round 2, A | packages/ranking/src/client.ts:194 | Search for places and events together, with a filter only places have (can book, price, rating, tags, diets, vibes), skips the earlier rows twice from page 2 on, so most places are never returned and "more" is false. Fix, tried: do not cut the rows again when such a filter is on. The site can also ask for places only (`search/model.ts:175`), tried. | major |
| pxwalk1 round 2, B | apps/web/app/(consumer)/search/SearchView.tsx:178 | An empty page says "There are more results." when only bars and clubs, which are left out, are behind it. Fix, tried: "There may be more on the next one." | major |
| pxwalk1 round 2, C | apps/api/src/modules/places/discovery.ts:160 | Search says "more" before it leaves bars and clubs out, so "28+ results" and "Show more results" can lead to empty pages only. Fix, not tried: look past the rows left out first. | minor |
| pxwalk1 round 2, D | apps/web/app/(consumer)/search/load.ts:15 | A search by words counts at most 48 things to do and gives the sum as a whole number. Fix, not tried: a "+" when 48 came back. | minor |
| pxwalk1 round 2, E | apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:244 | A place closed for good leaves an empty right column on a wide screen. Fix, not tried: one column there. | minor |
