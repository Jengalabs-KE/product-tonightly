# pxread1-fix6: two sentences on the console's page of an event

Status: finished
Model and effort: the model and the effort that the brief names (medium).
Base: 3cefcce68. The report is copied in as `.review/pxread1-r6.md`.
Words and their tests only. No step of the program changed, no database step, no new package, nothing sent.

## What changed

| Where | Now says |
| --- | --- |
| `apps/admin/app/(console)/events/[id]/page.tsx`, the note under Details | "A price, start or end that staff typed keeps that older time until a page says the same. A changed label or status does not hold it back. A changed title holds it back only when it is really different: words just added or just left out do not." |
| the same page, under Status | "Sold out: shown with the same Last checked time." |
| `apps/admin/test/unit/venue-tag.test.tsx` | The one test that looks for these words now looks for the new ones |
| `docs/OPEN-ITEMS.md` | 6 of the 8 rows of the report (not major 1, the words, and not minor 1) |

## One sentence is not as the brief wrote it

The brief asked for "A changed title, label or status does not hold it back." That is not so for every title. `_shows_what_was_read` asks that the title is near enough to the one read (`similarity(...) >= MERGE_TITLE`, 0.85). A different title holds the date: `test_any_fact_that_was_not_read_tonight_holds_the_date` has that case, with a changed title (read, not run here). Words only added or only left out still count as near enough, also many words; I tried the comparison on made-up titles. So the page says the sentence above.

The rest is so, by reading the code: price, start and end must be the same as read, and label and status are not compared.

## Tests run, with their count lines

| What | Count lines |
| --- | --- |
| console, the three test files of this page (`venue-tag`, `walk14-last`, `walk14-pages`) | `Test Files  3 passed (3)`, `Tests  38 passed (38)` |
| console, `venue-tag` with the old words on the page | `Tests  1 failed \| 7 passed (8)` |
| console, types (`tsc --noEmit`) | no error |
| console, lint (`eslint .`) | no error |

No test runs any more.

## Done when

- 1 (the first sentence): **yes**, with the title part put as it is so.
- 2 (Sold out): **yes**.
- 3 (the console test, red with the old words): **yes**.
- 4 (the rows): **yes**.
- Counts here, pushed, no test runs any more: **yes**.

## Known limits

- A title with some words added and others left out may or may not hold the date. The note does not spell that out.
- The words were not looked at in a browser.

## Not run

All other tests, of the console and of the rest. `STATUS.md` is not touched; it belongs to the landing.

## What is left

The landing. The orchestrator does it.
