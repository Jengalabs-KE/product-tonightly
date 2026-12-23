# pfrankm-c2: second review of the ranking and picks fix

Status: finished

Model and effort: the tier set in the brief's header, effort high. The tier is not named here because the brief and rule 8 ask for no AI names in files.
Branch: the one this session was assigned (`...pfrankm-c2-review-0lv6f7`). Its name breaks rule 8, so rename or drop it at landing.

## Result

0 blockers, 0 majors, 8 minors (5 from this round, 3 still open from round 1). The major is closed, and no limit is loosened. The fix can land once pf20 is on `main`.

One pick path can still choose a closed or unopened place: confirming "Let Tilly pick", if the status changes in the 15 minutes after the offer. The report has the detail.

## What changed

- `.review/pfrankm-c2.md`: the report.
- `.handover/pfrankm-c2.md`: this file.
- No product code.

## Tests run

On the fix branch at `cca5680fe`:

- `packages/ranking`, three files: `Tests  56 passed (56)`
- `services/agents`, all of `test/`: `Test Files  48 passed (48)`, `Tests  2186 passed (2186)`
- `apps/api`, picks, pitches, plans and scenarios: `Test Files  36 passed (36)`, `Tests  468 passed | 10 expected fail (478)`
- `apps/api`, the whole Ask module: `Test Files  1 failed | 9 passed (10)`, `Tests  1 failed | 91 passed (92)`. The same test fails on the start point and on `main`
- Type checks of ranking, the agents and the API, and lint of the changed files: no errors.

## Done when

- Is the major closed: **yes**, answered with tests that failed before the fix.
- Can any pick path still choose a place closed or not yet open: **answered**, yes, one (minor 1).
- Is any limit loosened: **no**, 0 cards added over 108 compared requests.
- Diff tests and type checks run: **yes**.
- Report only, in `.review/pfrankm-c2.md`, with the counts and the tests line at the top: **yes**.
- `main` not merged: **yes**.

## Known limits

- Tested without today's `main`. Run the same tests again after pf20 lands and this is merged.
- The live web was tested with made-up pages only.
- The repeat-a-Plan gap was read, not run.

## Left

1. Land pf20, then the fix branch, with the STATUS.md line reworded as the report suggests.
2. Minor 1 (small, live today), then 2 and 4.
3. Minor 3 before the live web search key goes in. Minor 5 before the booking agent is wired in.
4. Someone who owns the Ask module: the old "every free host at its limit" test.
