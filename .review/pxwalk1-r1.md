# pxwalk1, check round 1 of 2: the small findings of the signed-out web walk

Reviewed commit: `81cf3b786` on `pxwalk1-build-mjxdv5`, against `origin/main` at `e3e7d0d6f`
Blockers: 0
Majors: 1
Minors: 6 (4 from this work or its papers, 2 that main has too)
Tests: pass
Verdict: may it land: **no**, until major 1 is mended. The fix is about five lines in one file and was tried.

The checker did not write the code. Made-up data only, on one machine. `main` moved by one commit during the check; the branch still merges with it without a conflict.

## 1. The table, finding by finding

"Tried" means done on a running build of this commit and of main, side by side, with a real local database. "Read" means in the code only.

### The five majors, "closed already"

| No. | True? | How |
| --- | --- | --- |
| M1 "Try again" | Yes, on place, event and thing-to-do pages: server stopped, started again, one tap brought the page | tried |
| M2 area buttons | Yes: CBD, Westlands, Parklands and the other launch areas come first | tried, and its database test ran |
| M3 map late in the evening | Yes: "Nothing we know is open right now" and "See all places", which lists them | tried |
| M4 events on the map | Yes: 34 of 34 events had a pin | tried, and its database test ran |
| M5 called-off preview | Yes: "Cancelled" comes first in the picture and in the words | tried |

### The twenty minors

| No. | Hand-over says | Found here | How |
| --- | --- | --- | --- |
| m1 | mended | True for an emoji, "!!!", Arabic and Cyrillic letters, on Search and the map, with and without a chip. Words it can read still search | tried |
| m2 | mended | True at 320, 393 and 1440: 0 px sideways (main: 1,625, 1,552 and 641 on Search) | tried |
| m3 | mended | True: "From KSh 0" 0 times, "Free entry" instead | tried |
| m4 | part mended | The rest of the list can be reached, no row twice, none lost in the lists walked. **But what the later pages say is not always so: major 1.** Both rows for what is left are right | tried |
| m5 | mended | True | tried; "1 result" by its test |
| m6 | mended | True: lands on the collections, heading clear of the header, at all three widths | tried |
| m7 | mended | True: names of 49 and 76 letters are whole. Over 100 is cut, as the hand-over says. Nothing runs off the picture, also with the widest letters | tried |
| m8 | mended | True: drawn art, no credit, "The photo could not be loaded." A good photo is as before | tried |
| m9 | mended | True | tried |
| m10 | row | Still open, row right | read |
| m11 | row | Still open: three area names, row right | tried |
| m12 | mended | True | read, and its test |
| m13 | mended | True: 0 of 48 lines cut at each width (main: 46, 38 and 48) | tried |
| m14 | mended | True, with and without an area; the distance is measured from the point the words name | tried |
| m15 | row | Still open, row right | tried |
| m16 | row | Still open, row right | read |
| m17 | row | Still open, row right | read |
| m18 | part mended | True: "Place" and "Thing to do" with the server down. The event page still says "not found", and has its row | tried |
| m19 | mended | True for a place that books by phone, by message and on its own site | tried |
| m20 | mended | True | tried |

- **Counts:** 14 mended, 1 in part, 5 left. That adds up to 20.
- **Lost rows:** none. The one old row is gone and 8 are in its place. No other row was changed.
- Nothing is called closed that is not.

## 2. Each change

- Each does what it says and nothing else, apart from major 1.
- Looked at in 320, 393 and 1440, light and dark: Search, the map, Explore, a place with a good photo, with a bad one and closed for good, and a thing to do. Nothing runs off the page. The colours are the site's own.
- The new link-picture setting is used by place and event pictures only.
- The server-down pages still answer with an error and still ask search engines not to keep them.

## 3. Every changed word

All are plain. All are so, except "Results 49 to 96" and "There are no more results." (major 1). The list in the hand-over misses one line: minor 4.

## Findings

### Major 1. Later pages of a list give wrong numbers, and can say the list is over when it is not

- **Where:** `apps/web/app/(consumer)/search/SearchView.tsx:131`, `:143`, `:144` and `:163`.
- **Why:** with no words and no kind of place picked, the server leaves bars and clubs out *after* it has taken its 48 rows. So a page can hold fewer than 48, or none, and still have more after it. The new code takes every page for full, and an empty page for the end.
- **Trigger 1, on the made-up city as it comes:** Search, "Events", "Show more results". The first page says "34+ results". The second says "Results 49 to 87". The third says "Results 97 to 112". Only 89 are ever shown. An area chip does the same (34, then "49 to 81"). So does the bookable filter (35, then "Results 49 to 49").
- **Trigger 2, with 170 made-up club nights added:** the second page says "There are no more results." and offers only the way back. Five more pages follow, with 85 events on them. Nobody can get there by the links.
- **Smallest fix, tried:** say "Page 2: 39 results" in place of the range. Keep "Show more results" whenever the server says there is more. Say "There are no more results." only when it says there is not; else "Nothing to show on this page. There are more results." The search tests then pass but one, which names the old range and must be changed with it. Type check clean. Add a test for an empty page with more after it.
- **Main too:** no. Main has no later pages. Its first page can be short in the same way.

### Minor 1. The typed address for a later page of things to do repeats the first page under other numbers

- **Where:** `apps/web/app/(consumer)/search/model.ts:106`. **Trigger:** `kind=activity&page=2`: the first 48 again, as "Results 49 to 96". No link leads there.
- **Smallest fix, not tried:** always page 1 when only things to do are asked for. **Main too:** no.

### Minor 2. The two new links are small to tap

- **Where:** `SearchView.tsx:147`. They are 22 px high at 393 and 1440. The site's other controls are 44.
- **Smallest fix, not tried:** `minHeight: 44` and centred. **Main too:** no; other plain links on this page are as small.

### Minor 3. A screen reader is not told that a later page has come

- **Where:** `SearchView.tsx:112`. **Trigger:** press "Show more results" with the keyboard. The page goes to the top, the focus stays on the link at the bottom, the title is the same, and nothing is said.
- **Smallest fix, not tried:** `role="status"` on the count line. **Main too:** the chips and filters do the same there.

### Minor 4. The list of changed words misses one

- **Where:** `.handover/pxwalk1.md`, the row for a place closed for good. "Your crew votes on the web, no app needed." is gone from that page too. It is right that it went.
- **Smallest fix:** add it to the list.

### Minor 5. A place closed for good says "Not taking plans while it's closed."

- **Where:** `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:248`. It reads as if the place will open again. **Trigger:** open such a place.
- **Smallest fix, not tried:** leave out the "Go with friends" box there. **Main too:** yes.

### Minor 6. The hidden page data of a place closed for good still gives its phone number

- **Where:** `apps/web/src/consumer/lib/structured.ts:42`. It is for search engines, which may show it with a call button. The hours are left out already.
- **Smallest fix, not tried:** leave the number out too. **Main too:** yes. Read, not tried.

## Tests: pass

The whole website app once, with the size check, alone:

```
 Test Files  236 passed (236)
      Tests  3144 passed (3144)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- Type check and lint of the website app, once each: both exit 0.
- **New tests, red without their change:** yes. With main's code put back under the four new test files: `Tests  24 failed | 2 passed (26)`. The two that pass test the new photo piece, which main does not have.
- **Older tests, none weaker:** one pattern in `explore/chips.test.tsx` names the new chip words. Six saved Explore pages differ only in the chip words, the card grid's class and the heading's wrap. No test was removed or skipped.
- The two database tests the hand-over names for M2 and M4: `Tests  8 passed (8)` and `Tests  1 passed (1)`.
- With the fix for major 1 tried, search tests only: `Tests  1 failed | 44 passed (45)`. The one is the old range.

## Not checked

- Real phones, and a real screen reader. The words were read from the page's own outline and from the browser.
- Map pictures: this machine did not load them. Pins were counted.
- Signed-in pages, the browser test suite, other packages' tests.
- How often a real evening gives an empty page as in trigger 2. That depends on how many club nights are listed.

## Ready rows for docs/OPEN-ITEMS.md

Major 1 should be mended before landing, so it has no row. Minors 1 to 4 fit in the same fix; use their rows only if they are left.

| From | Where | What | Size |
| --- | --- | --- | --- |
| pxwalk1 round 1, #1 | apps/web/app/(consumer)/search/model.ts:106 | A typed address for page 2 of things to do shows page 1 again as "Results 49 to 96". No link leads there. Fix, not tried: always page 1 for things to do. | minor |
| pxwalk1 round 1, #2 | apps/web/app/(consumer)/search/SearchView.tsx:147 | "Show more results" and "Show earlier results" are 22 px high; other controls are 44. Fix, not tried: a minimum height of 44. | minor |
| pxwalk1 round 1, #3 | apps/web/app/(consumer)/search/SearchView.tsx:112 | A screen reader is not told when the results change (a later page, a chip, a filter). Fix, not tried: make the count line a status line. | minor |
| pxwalk1 round 1, #5 | apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:248 | A place closed for good says "Not taking plans while it's closed.", as if it will open again. Fix, not tried: leave the box out. | minor |
| pxwalk1 round 1, #6 | apps/web/src/consumer/lib/structured.ts:42 | The page data for search engines still gives the phone number of a place closed for good. Fix, not tried: leave it out. | minor |
