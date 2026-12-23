# pt1-rev: review of PT1 (tester invite codes)

Status: finished
Ran as: the model in the brief, effort high. This file names no model, because the repository is public.
Result: 0 blockers, 1 major, 7 minors (4 minor, 3 low). Tests: pass. The report is `.review/pt1-r1.md`.

## What changed

Only two files: the report and this hand-over. No product code was changed. The merge with main was local and not pushed.

## The major, in short

Sign-ins made through the open door before the switch are refused while tester codes are on, but never ended. They work again if the switch is turned off, the older phone stays on the push list, and cancelling a tester can leave their push on.

## Tests run

- API, real database: `Tests 137 passed (137)`, `Tests 948 passed (948)`, `Tests 107 passed (107)`
- Database: `Files=5, Tests=2058`, `Result: PASS`
- Contracts: `Tests 346 passed (346)`
- Console: `Tests 110 passed (110)`
- Web: `Tests 1011 passed (1011)`, `Tests 966 passed (966)`
- Phone: `Tests 344 passed (344)`, `Tests 141 passed (141)`
- Staging script: 148 ok, 0 FAIL
- Type checks of API, web, console, phone and contracts: no errors

## Done when

- Branch merged locally with main and reviewed against its task: done. Two conflicts, settled locally (finding 2).
- Tried to get in without a valid code: done. Nobody got in while the switch was on.
- Diff tests with the database, and type checks: done, all pass.
- Faults described without steps to abuse them: done.
- Report in `.review/pt1-r1.md` with counts and tests at the top: done.

## Known limits

- Not checked: the live server, a real phone, a browser run, a push message really sent.
- Finding 5 (WhatsApp) comes from reading and a start-up run. The account step was not run.

## What is left

1. Fix finding 1 on the PT1 branch, with tests.
2. Merge main into that branch as finding 2 describes.
3. A short check of those two, then land.
