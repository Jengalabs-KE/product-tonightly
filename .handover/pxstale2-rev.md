# PXSTALE2 first review: hand-over

Status: finished
Model and effort: the model named in the brief, effort high
Branch: the one given to this session, `pxstale2-rev-89066t` (its full name carries a prefix the project rules say to avoid; I could not choose it)
Reviewed: `pxstale2-timer-closure-tqgycy` at `0b8694346`, merged locally with `origin/main` at `01bb0f4c530a7c5b55ef722986a4d6cf3ef71af8`. The merge was not pushed.

## Result

Blockers 0, majors 1, minors 3. Tests: pass. Full report: `.review/pxstale2-r1.md`.

- Every case in the table is closed. No plan was announced after its start by a timer. No double lock.
- One major is left, and main has it too. Every place is turned down, the vote closes, the organiser adds a new place, and everyone says In. No timer is left, so the plan stays open for good and the friends hear nothing. A small fix is in the report. I tried it in a scratch copy and it works.
- The branch no longer merges cleanly: 8 files conflict, because main took the earlier work as one commit. The report says which side to take for each.

## What changed

Only `.review/pxstale2-r1.md` and this file. No code.

## Tests run

On the merged code, on a real database with all 139 migrations.

- API part 1: `Test Files  47 passed (47)`, `Tests  564 passed | 1 expected fail (565)`
- API part 2: `Test Files  47 passed (47)`, `Tests  570 passed | 9 expected fail (579)`
- API part 3: `Test Files  46 passed (46)`, `Tests  635 passed (635)`
- Huddle engine: `Test Files  20 passed (20)`, `Tests  270 passed (270)`
- The branch's new tests on main's code: `Tests  9 failed | 14 passed (23)`, as the builder said
- Type checks: API, engine, web, phone and the other packages clean. The top-level `tests` folder has 5 errors in `services/agents`, the same number on main
- Lint of the changed folders: clean

## Done when

- Every case in the table closed: checked, yes.
- No other way to leave a plan with no timer and nobody told: checked, there is one (finding 1).
- No plan announced after its time: checked, none.
- No double lock: checked, none.
- All API tests and type checks run: done.
- Sha of main stated: done, above and in the report.
- Report with counts and "Tests:" at the top: done.

## Known limits

- Time was passed by moving a plan's times back, not by waiting.
- Screens were read, not clicked. The cases were run through the API calls the screens make.
- The fix for finding 1 was tried in a scratch copy only. It is not pushed. Votes from a guest's page were not tried with it.
- Web and phone tests, and other services' tests, were not run: no code there changed.

## What is left

- Fix finding 1, with a test for "all turned down, then a new place", then a short check.
- Resolve the conflicts at landing.
- Nilay: his yes on skipping the organiser's 15 minutes when a plan closes near its start is still not recorded.
