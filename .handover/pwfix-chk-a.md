# pwfix-chk-a hand-over

Status: finished

Ran as: the model named in the brief, effort high. Kind: review.

## Result

| Fix | Blockers | Majors | Minors | Verdict |
| --- | --- | --- | --- | --- |
| pwfix-squareup (`98b1dfe`) | 0 | 0 | 2 | Ready to land |
| pwfix-history (`2d19649`) | 0 | 0 | 3 | Ready to land |

Tests: pass. The full report is `.review/pwfix-chk-a.md`.

## What changed

Only two files: the report and this hand-over. No code. The merge of both fixes with `origin/main` (`d08d160`) was made on this machine and not pushed.

## Tests run

- Web: `Test Files  72 passed (72)` `Tests  1255 passed (1255)`
- Phone: `Test Files  11 passed (11)` `Tests  237 passed (237)`
- Console pages: `Test Files  4 passed (4)` `Tests  36 passed (36)`
- Console on the database: `Test Files  5 passed (5)` `Tests  128 passed (128)`
- Rights on tables and views: `Files=1, Tests=1913` `Result: PASS`
- Bill split on the API: `Test Files  3 passed (3)` `Tests  21 passed (21)`
- Own database checks, removed again: `Tests  6 passed (6)`
- Type checks of web, phone and console: 0 errors. Lint of the changed folders: clean.
- `First screens: 62 measured, 0 over 300.0 KB`

## Done when

- Both hand-overs read, both merged locally with main, not pushed: done, no conflicts.
- Bill share page, a person sees only their own part and who to pay: closed. The big box shows just that. A list of everyone's part is still lower on the page, as before and as designed.
- Place history says who and why: closed, seen in the running console.
- A moved event does not look finished: closed, seen in the running console.
- Breaks nothing: nothing found.
- Tests of changed files and neighbours, database tests for the new step, type checks, first-screen check: done, all pass.
- One report, counted apart, with "Tests: pass/fail": done.

## Known limits

- Square up was not walked in a real browser with a signed-in person, nor on a real phone.
- The public event page was not opened after a move; its rule was read and the saved times checked.
- The full suites were not run, as briefed.
- `STATUS.md` was not touched: the orchestrator lands the work. The branch name was used as assigned.

## What is left

- Land both. Apply the new database step before the new console code goes live: without it every place page in the console fails to open.
- Five minors, all in the report. Two of them are older than these fixes.
- For Nilay, only if he wants it: hide other people's amounts on the bill page.
