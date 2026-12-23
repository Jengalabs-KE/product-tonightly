# pxsignedout-c2: round 2 check of the first sign-in fix

Status: finished

Ran as: the model and effort the brief set (effort high), no helpers. The model name is left out, because nothing pushed may name an AI tool.

## Result

0 blockers, 0 majors, 1 minor. Tests: pass. Ready to land. The report is `.review/pxsignedout-c2.md`.

## What changed

Only the report and this hand-over. No product code. The local merge was not pushed.

- Checked: `pxsignedout-fix1-viisa6` at `18d3e5d00`.
- Main merged: `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`. The branch already held it, so the merge changed nothing.

## Tests run

- Web, every test: `Test Files  148 passed (148)` `Tests  2300 passed (2300)`
- Type check, web: exit 0. Lint, whole web app: exit 0. Production build: exit 0.
- First screens: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`
- Browser, the built app with a stand-in API: 12 of 12.
- An earlier full run, with the build and type check running beside it: `Tests  1 failed | 2299 passed (2300)`. That test also fails on main when the machine is busy. Details are in the report.

## Done when

- Is the major closed: **yes**, checked at five sign-up steps, two ways each, in a browser.
- Can anything one person typed stay for the next: **answered**. Not in normal use. One rare case is new (the minor), and two are already on main.
- Did the fix break anything: **answered**. Nothing found apart from the minor.
- All web tests, type check, production build and first-screen check: **done**, all pass.
- The sha of main: **given above and in the report**.
- Report only, with the counts and the tests line at the top: **done**.

## Known limits

- The Playwright suite, the API and the database tests were not run. Nothing was tried against the real API.
- The browser checks used one browser (Chromium).

## What is left

- The minor: a page left on Create account can carry its ticked box over to someone who signs in from another tab.
- Three small faults already on main, each needing its own task: an answer still on its way when the person changes, saved places coming back, and "Suggest to plan" (from round 1).
- One test that waits too short a time on a busy machine (`pf27fix.test.tsx`).
