# pxparty2-chk2: check of the repair of the party guest page, round 2 of 2

Status: finished

Ran as: the model and effort the brief names (effort high). The model's name is not written here, because the repository names no tool. No helpers were started.

## Result

May it land: **no, not as it stands**. One sentence to the host is not true in one kind of state, and the repair brought it in. The fix is one line and two rules of the table; it was tried and is green. The address was safe in every case tried. The full report is `.review/pxparty2-r2.md`.

## What changed

- `.review/pxparty2-r2.md`: the report, with ready rows for `docs/OPEN-ITEMS.md`.
- This file. No code was changed.

## Tests run

- Whole web app, first run: `Test Files  1 failed | 233 passed (234)` / `Tests  1 failed | 3209 passed (3210)`. The one is a test of the search page that this repair does not touch.
- Whole web app, second run, to tell a fault from a short wait: `Test Files  234 passed (234)` / `Tests  3210 passed (3210)`
- That one file: `Tests  27 passed (27)`, 3 of 3 alone, 10 of 10 beside four busy programs.
- `guest-watch.test.tsx`: `20  Tests  90 passed (90)` alone, `10  Tests  90 passed (90)` beside three other test runs.
- 37 changes taken out one at a time: 36 red, 1 not noticed.
- The fix tried: `Tests  96 passed (96)`. The corrected table without it: `Tests  2 failed | 4 passed (6)`.
- `types exit 0`, `lint exit 0`, `Budget kept.` / `size exit 0`.
- A real browser: 42 states read whole, 23 cases of the address.
- Database tests: none. No workflow was run.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The two servers of this check are stopped too.

By point of the task:

1. The table: it does not hold every state. 42 states read, 40 true, 2 not (findings 1 and 2).
2. The address: gone in time and never back, in all 23 cases.
3. Findings 4 to 12: all closed.
4. New tests red without their change: 36 of 37. Older ones: none weaker. The whole web app and the size check: done.

## Known limits

- The server was made up from the server's own reading code and the rules of its routes. The real API and database were not run.
- Chromium only. The page kept for the back view was tried with events made by hand.
- A first start of the tests was stopped, because the shared packages were not built yet in the fresh copy. Nothing from it is counted.

## What is left

- Finding 1, before it lands. Then the ready rows.
- Finding 2 is older and at the server. It must be settled before parties are switched on.
