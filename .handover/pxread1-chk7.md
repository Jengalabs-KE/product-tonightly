# pxread1-chk7: check of two sentences on the console's page of an event

Status: finished
Model and effort: the model and the effort that the brief names (high).
Reviewed: f4a12fd7a (the branch of pxread1-fix6) against 3cefcce68. I did not write it.

## What changed

Only two files, no code: `.review/pxread1-r7.md` (the report) and this hand-over.

## Result

Blockers 0, majors 1, minors 2. May it land: **yes**.

- The two new sentences are so, apart from narrow cases.
- The major is an older sentence on the same page, on main too: "page kept 7 days" is not so when staff cancel. Smallest fix: take those words out at the landing.

## Tests run, with their count lines

| What | Count lines |
| --- | --- |
| console: `venue-tag`, `walk14-last`, `walk14-pages` | `Test Files 3 passed (3)`, `Tests 38 passed (38)` |
| console: `venue-tag` with the old page | `Tests 1 failed \| 7 passed (8)`, as it should |
| console: lint of the two changed files | no error |
| discovery: `test_page_reads_round3`, `_round4`, `_round5`, without the random orders | `75 passed, 9 deselected` |

Besides these, my own tries of each sentence with the real job and made-up pages; the report has their table.

## Done when

- The report is pushed: **yes**, with this commit.
- No test runs any more: **yes**. The database is removed.

## Known limits

- Round 6 stands for all else; its random orders were not run again.
- "Hidden from feeds", "needs a reason", and the time beside "Sold out" in the web and the phone are by reading.
- None of the suggested words were tried.

## What is left

The landing, and the owner's answer: should a page that staff cancel go after 7 days? The orchestrator does both.
