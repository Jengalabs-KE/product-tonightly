# pxname-c2

Status: finished

Model and effort: opus, high (as set by the brief).
Task: round 2 check of the first PXNAME fix (branch `pxname-fix1-j3021m` at `4e21995d5`). Report only.

## What changed
Two files, no product code: `.review/pxname-c2.md` (the report) and this hand-over. The local merges were not pushed.

## Result
0 blockers, 0 majors, 8 minors. Tests: pass. Both round 1 majors are closed.
One older fault of major weight, not from this branch, is reported but not counted (O1).

## Tests run (on the local merge with `origin/main` at `8b122059c`)
- Web: `Test Files  82 passed (82)`, `Tests  1602 passed (1602)`
- Phone: `Test Files  31 passed (31)`, `Tests  505 passed (505)`
- API sign-in: `Test Files  4 passed (4)`, `Tests  83 passed (83)`
- First screens: `61 measured, 0 over 300.0 KB`
- Type check of web, mobile and api: clean. Lint of the changed areas: clean.
- Real browser, two tabs, on the built app: the sign-out holds with the first tab open and closed.
- Earlier runs had failures from set-up, load and one cold-start test. The report lists them.

## Done when
- Are both majors closed: yes, each shown, and the new tests fail on the code before the fix.
- Does any path reach the app signed in without what sign-up requires: yes, two, neither made by this branch. O1 (older, ordinary) and finding 1 (rare).
- Can anything bring a signed-out sign-in back: nothing found.
- Did the fix break anything: no. One small side effect (finding 2).
- Diff tests and type checks run: yes.
- Merge not pushed: yes.
- Report with counts and "Tests: pass/fail" at the top: yes.

## Known limits
- Not run: the full suite, the repository's own browser tests, a real phone.
- The API tests ran on a throwaway Postgres with stand-ins for the hosted parts.
- A browser page kept whole in memory (Back) was not tested; the browser loaded it again.

## What is left, for the orchestrator
- Landing: `Name.tsx` on the phone conflicts with main in its import lines. Keep both sides (exact names in the report).
- New task: O1, web guests who come in through Sign in are never asked for the terms. Before launch.
- The 8 minors, 4 of them carried over from round 1.
- The assigned branch name does not follow decision 146. Rename when merging.
