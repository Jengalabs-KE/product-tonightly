# pxasksignin-rev

Status: finished

Ran as: opus, effort high (as set in the brief; the effort cannot be read from inside the session).

## Result

Fix needed: 0 blockers, 2 majors, 4 minors. Tests: pass. The report is `.review/pxasksignin-r1.md`.

- Major 1: a person whose sign-in has ended gets no answer. On the next try they get a visitor's answer with no word that their allergies were not used.
- Major 2: visitors whose browser blocks storage all share one daily limit.
- Older fault, not from this branch: the answer cache leaves out the saved "can't travel to" areas. It needs its own task.

## What changed

Only two files: this one and `.review/pxasksignin-r1.md`. No product code. The local merge was not pushed.

## Tests run

Diff tests and the files beside them:

    Test Files  6 passed (6)
         Tests  263 passed (263)

Saved limits in answers:

    Test Files  1 passed (1)
         Tests  14 passed (14)

Ask module database tests (extra, on a throwaway Postgres):

    Test Files  1 failed | 8 passed (9)
         Tests  1 failed | 90 passed (91)

The one failure is in API code that this branch does not change (`level1.test.ts`, "with every free host at its limit"). Its cause was not looked into.

Typecheck of `apps/web`: pass. Lint of the changed files: pass. First-screen check:

    First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.

## Done when

- Branch reviewed after a local merge with main, merge not pushed: done.
- The four musts checked: done. Three are met; "a visitor or an ended sign-in still gets an answer" is not.
- Diff tests, typecheck and first-screen check run: done, all pass.
- Faults described without steps to abuse them: done.
- Report only, with counts and the tests line at the top: done.

## Known limits

- The database was a stand-in with small copies of the hosted sign-in, storage and realtime parts, not the project's Docker one.
- Not run: the full suite, the browser (Playwright) tests, and a look in a real browser.

## What is left

- A fix round for the two majors (the minors sit in the same files), then a second review.
- A separate task for the "can't travel to" areas in the answer cache.
- Someone to look at the failing `level1.test.ts` test on main.
