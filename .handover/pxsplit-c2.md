# pxsplit-c2: round 2 check of the first bill split fix

Status: finished
Kind: review, report only
Model and effort: as this brief set, effort high

## Result
0 blockers, 0 majors, 3 minors. Tests: pass. Ready to land. The report is `.review/pxsplit-c2.md`.

## What changed
Only `.review/pxsplit-c2.md` and this file. No product code.

## Tests run
On the pxsplit-fix1 branch (`beca205ea`) merged locally with `origin/main` (`ce05c6e89`). The merge was not pushed.
- Web (`consumer/plan`, `night`, `(guest)`): `Test Files  55 passed (55)` `Tests  970 passed (970)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  207 passed (207)`
- API with the database, five files: `Tests  9 passed (9)`, `4 passed (4)`, `8 passed (8)`, `17 passed (17)`, `26 passed (26)`
- Payments: `Tests  191 passed (191)`. Contracts: `Tests  346 passed (346)`
- Typecheck and lint, web and mobile: exit 0
- `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.`

## Done when
The brief has no "Done when" list, so these are its asks.
- Fix branch merged locally with main, not pushed: done.
- Is the major closed for every reader on web and phone: yes.
- Do amounts still add up: yes.
- Did the fix break anything: nothing found.
- Diff tests, type checks and the web first-screen check: run, all pass.
- Report with counts and "Tests: pass/fail" at the top: done.

## Known limits
- No real browser and no real phone. The pages were drawn in tests only.
- The full API, web and phone suites and the SQL test files were not run.

## What is left
- The three minors in the report.
- Nilay's decision: may a member who paid add guests to the split?
