# pxwalk8-rev: check round 1 of 2 of the sign-up walk mends

Status: finished

Model and effort: the model the brief set, effort high. (Its name is left out: this repository is public and its files name no AI tool.) No helpers or sub-sessions.

Reviewed: `f51947dcb` on `claude/pxwalk8-build-sw8wuz`. Report: `.review/pxwalk8-r1.md`.

Result: 0 blockers, 1 major, 3 minors. May it land: **no**, not before the major is mended (one small change in `Moved.tsx`, with a test). `main` has the same untrue sentence, two taps later, so the owner may choose to land first; a row is ready for that.

## What changed

Two files: the report and this hand-over. No code.

## Tests run

- Whole phone app, nothing beside it: `Test Files  6 failed | 189 passed (195)`, `Tests  2966 passed | 2 skipped (2968)`. The six did not load, because packages of the API and the web app were not installed here yet. No test failed.
- Those six, once the packages were there: `Test Files  1 failed | 5 passed (6)`, `Tests  106 passed (106)`; then the last one: `Test Files  1 passed (1)`, `Tests  21 passed (21)`.
- Together: 195 files, 3093 passed, 2 skipped, each file passed.
- New tests on the old code, all eight red: `Test Files  2 failed (2)`, `Tests  8 failed | 13 passed (21)`.
- Types (phone app): exit 0. Lint (the three folders changed): exit 0.
- Walked in the web build at 320, light and dark, normal and enlarged text, old build beside new.

## Done when

- The report is pushed: done, on the branch of this session.
- No test runs any more: done. The servers started here are stopped.

## Known limits

- No real phone, no real screen reader, no real API or database. Text was enlarged by script.
- The older commit numbers in the table could not be followed: the history here is short. The code itself was checked.
- The long run was not repeated in one piece after the missing packages were installed.

## What is left

- Mend the major, then check round 2.
- The ready rows in the report go into `docs/OPEN-ITEMS.md` with the landing.
