# pf20m-c2: check of the first fix of pf20m

Status: finished
Model: as named in the brief. Effort: high.
Branch: `claude/pf20m-c2-review-4444g7`

Result: **0 blockers, 0 majors, 6 minors (all from round 1, none new). Ready to land once pf20 is on `main`.** The report is `.review/pf20m-c2.md`.

## What changed
Two new files: `.review/pf20m-c2.md` and this one. No product code was touched.

## Tests run (on the fix branch at `cd0e35062`)
- contracts: `Test Files 25 passed (25)`, `Tests 349 passed (349)`
- notify database: `Test Files 7 passed (7)`, `Tests 107 passed (107)`
- notify unit: `Test Files 1 failed | 14 passed (15)`, `Tests 1 failed | 275 passed (276)`
- whatsapp: `Test Files 2 failed | 27 passed (29)`, `Tests 2 failed | 866 passed (868)`; the timed-out file alone: `Tests 35 passed (35)`
- agents: `Test Files 1 failed | 48 passed (49)`, `Tests 4 failed | 2217 passed (2221)`
- API, 3 files: `Test Files 3 passed (3)`, `Tests 50 passed (50)`
- phone Activity: `Tests 7 passed (7)`
- web, 15 files: `Test Files 15 passed (15)`, `Tests 235 passed (235)`
- copy checker: `Ran 50 tests`, `OK`
- Lint clean in 11 packages, type checks clean in 8.

Every failure but the timeout is the cost map test. It fails the same way on `main` at `bb73ac4fc` and is repaired on `main` in `a632c975d`.

## Done when
- Are both majors closed: yes. The first was run with the real job on a test database, and its new test fails without the fix.
- Does lint pass: yes.
- Did the fix break anything: nothing found.
- Diff tests, type checks and lint run: done.
- `main` not merged: kept.
- Report only, with counts and "Tests: pass/fail" at the top: done.

## Known limits
- Not run: the full web, phone, API and admin suites, the browser journey, the Playwright specs, a real phone, a trial merge with today's `main`.
- The six open minors were not looked at again. The fix does not change their lines.
- The local database and the throwaway test were removed afterwards. Neither was committed.

## What is left
- pf20 must land first. Its own findings were not checked here.
- After the merge, run the cost map test once.
- Minors 4 to 9 of round 1 wait for a later task. Minor 6 needs Nilay.
