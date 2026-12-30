# pxwalk1-fix1: repair of check round 1

Status: finished

Model and effort: the model the brief assigned, at the effort it set (medium). Its name is not written here: this repository is public and its rules keep vendor and product names out of files.

Start: the build branch at 81cf3b786 with `origin/main` merged in. `main` had not moved again at the end. Findings file: `.review/pxwalk1-r1.md` (copied in).

## What changed

| Finding | What was done | Test (new or changed) |
| --- | --- | --- |
| Major 1 | No place in the whole list is written. Later pages say how many are on that page. "Show more results" stays whenever the server says there is more. "There are no more results." only when it says there is not. An empty page with more behind it says so and leads on. | `search/pwalk1.test.tsx`, "screenfuls the server has shortened" |
| Minor 1 | Things to do are always page 1 | same file, "round 1" group |
| Minor 2 | The two links are 44 px high | same |
| Minor 3 | The count line is a status line | same |
| Minor 4 | The missing line is in `.handover/pxwalk1.md` | none (paper) |
| Minor 5 | A place closed for good has no "Go with friends" box. A place closed for now keeps it. | `pwalk1-pages.test.tsx` |
| Minor 6 | No phone number in the hidden page data of a place closed for good | same |

**A list cut at its last page.** The server skips at most 500 rows, so page 11 is the last one it can be asked for. Its only sign of a cut is that it still says there is more on that page. Then the page says the list goes no further, does not say it is over, and offers no "Show more results" (there is no page to lead to).

Tests cover a page of 48, a short one, an empty one with more behind (as page 1 and as a later page), the last one and one past the end, each with an area, a chip and the bookable filter; and page 11 full, short and empty.

The old test that named the range "Results 49 to 51" now names "Page 2: 3 results". No other older test was changed.

## Every changed word (for the owner)

| Where | Before | After |
| --- | --- | --- |
| Search, map: count on a later page | Results 49 to 96 | Page 2: 39 results (or "1 result") |
| Search, map: count on an empty page with more behind, or past the end | (nothing) | Page 2: nothing to show |
| Search, map: empty page with more behind | "There are no more results." and, on page 1, "Nothing matches..." | Nothing to show on this page. There are more results. |
| Search, map: empty last page (11) with more behind | There are no more results. | Nothing to show on this page. |
| Search, map: last page (11) with more behind | (nothing) | The list goes no further than this page. Narrow your search to see the rest. |
| Place page, closed for good | Go with friends / Start a plan box: "Not taking plans while it's closed." | removed |

## Tests run

The whole web app once, with the size check, after the last code change, with nothing beside it (`pnpm test` in `apps/web`):

```
 Test Files  236 passed (236)
      Tests  3155 passed (3155)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

- `pnpm typecheck` and `pnpm lint` in `apps/web`: both exit 0.
- Search and page tests, with the change: `Test Files  3 passed (3)`, `Tests  66 passed (66)`.
- Red without the change (the four source files put back): `Tests  12 failed | 54 passed (66)`. These are the 11 new tests and the 1 changed one.
- Not run: database tests (no database file changed), browser end-to-end tests, other packages.

## Looked at in a running build

Production build, local database with the made-up city, 393 and 1440 wide, pages followed by the links.

| Walk (both widths) | Pages | Seen |
| --- | --- | --- |
| Events | 3 | 34+, then 38, then 16; 88 different results, none twice |
| Events in Westlands | 1 | 28 results |
| Nightlife chip | 2 | 48+, then 3 |
| Bookable filter | 2 | 35+, then 1 |

- Then 600 made-up club nights were added to the throwaway database. "Events" had 11 pages, most of them empty; every one led on; page 11 said the list goes no further. Walked to the end at both widths.
- With the Events kind and the bookable filter together the made-up city has nothing, so the bookable walk was without a kind.
- Nothing ran off the page sideways. Both links measured 44 px.
- The count line is the same element before and after each page change, so it is a live region that changes, not a new one. It is the only status line on the drawn page.
- A place closed for good: no box, no phone number, no call link.

## Done when

- Major 1 closed with tests: yes.
- Minors 1 to 6 closed: yes; 1, 2, 3, 5 and 6 with tests, 4 is a line in a paper.
- Every changed word and the counts in this file: yes.
- Pushed: yes.
- No test still runs: yes. The build's servers, the local database and its host service were stopped.

## Known limits

- No real screen reader was tried.
- On a wide screen a place closed for good now has an empty right column.
- "Things to do" alone still shows one screenful of at most 48 and counts only that (its row from the first round stands).
- The largest page (a plan page, not touched) has 0.3 KB left under 300 KB.

## What is left

- Check round 2, then landing. The assigned branch name does not follow repo rule 8; land the work so that the name does not reach main.
- `STATUS.md` was not changed: it is not among this piece's files.
