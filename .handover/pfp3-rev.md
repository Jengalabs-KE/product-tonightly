# pfp3-rev: first review of pfp3 (phone Today and Explore feel)

Status: finished

23 Dec 2026. Ran as: the model and effort set in the brief (names are left out of committed files; the session's reply gives them). No helpers were started.

## What changed

Report only: `.review/pfp3-r1.md`. No product code was changed. The merge with `main` was local and was not pushed.

Result: 0 blockers, 0 majors, 4 minors. Tests: pass.

1. Today: the photo of a pressed card no longer shows the press (got worse).
2. An old saved trend list with nothing in it is a blank page (got worse; behind the U1 switch).
3. In the browser build only, going back to Today lands near the bottom.
4. The hold menu has no Save in four places.

## Tests run (on the local merge)

- Phone, all: `Test Files  125 passed (125)` / `Tests  1949 passed | 2 skipped (1951)`
- Contracts, `pf21-states` and `data-rules`: `Test Files  2 passed (2)` / `Tests  76 passed (76)`
- API, `today.test.ts`: `Test Files  1 passed (1)` / `Tests  18 passed (18)`
- Type check clean: contracts, API, web, phone. Lint clean on the changed code files.
- Before and after compared in Chromium on made-up data.

## Done when

- **Only what the branch adds over its start:** yes, from merge commit `96d3ffa4e`.
- **Merged locally with `main`, not pushed:** yes. Two conflicts, both outside pfp3; how to settle them is in the report.
- **pf20's own findings and M6-05 not counted:** yes.
- **Changed or worse behaviour, Reduce Motion, the three pf21 minors:** each has its own part in the report. All three minors are closed.
- **Diff tests, type check and lint run:** yes, above.
- **Counts and "Tests: pass/fail" at the top of the report:** yes.

## Known limits

- Nothing was tried on a phone or simulator. The pull ring, the shared-photo move and haptics cannot be seen in a browser.
- A finger hold did not open the menu in the browser; a mouse hold did. The cause was not found.
- Not run: the web app's tests, API tests that need a database, the browser journeys.

## Left to do

- The four minors, in a small follow-up.
- The phone checks listed in the report.
- pf20 has to land first.
