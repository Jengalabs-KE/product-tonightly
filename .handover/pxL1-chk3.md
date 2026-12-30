# pxL1-chk3: the website asks before the first question goes to Tilly, check round 3 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: high). No helpers.
Reviewed: `36ac58026`, against `bcf64e87d` and `main` at `c4c1100f9`. Report: `.review/pxL1-r3.md`.

## Outcome

Blockers 0, majors 2, minors 4. May it land: **no**. Both majors are small. A fix for major 1 was tried and holds.
Open privacy points stand by page and severity only. The detail is in the closing message to the orchestrator.

## What changed

Only this file and the report. No code. The fix that was tried is not pushed.

## Tests run

```
 Test Files  129 passed (129)
      Tests  1616 passed (1616)
 Test Files  128 passed (128)
      Tests  1857 passed (1857)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 297.4 KB.
```

- The site's app notice: 30 of 30. Types and lint of the web app: no errors.
- In a real browser: `gate: 72 right, 0 wrong; the card came in 56`, the points of round 2 with near forms, and the shared computer.
- 31 pieces taken out one at a time (control 180 passed): 28 red, two that stand in for each other, one test gap.
- The checker's own race tests: red on this commit (major 1), green with the fix that was tried.
- Not run: the API's Ask tests, as their database could not be started here. No API file changed since round 2.

## Done when

1. Findings of round 2, each with near forms: done.
2. The race: done. Major 1.
3. A shared computer: done. Minor 1.
4. Addresses: done, none.
5. The gate on eight ways in: done, 72 of 72.
6. Every changed sentence: done. Major 2, minor 3.
7. Words, version, lock: the same bytes.
8. Web app once with size check, tests red without their change, older ones: done. Minor 2.
- The report is pushed. No test, server or browser runs any more.

## Known limits

Chromium only, a stand-in for the API, no real phone and no real screen reader. `main` was read for major 1, not run.

## What is left

- Majors 1 and 2, then round 4 of the check.
- `main` moved to `f6747b16b`: no clash, no file of the website.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## Founder said

Nothing in this session.
