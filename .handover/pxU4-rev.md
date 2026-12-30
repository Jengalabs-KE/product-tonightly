# pxU4-rev

Status: finished

Kind: check, report only. Round 1 of 2. Ran as: model opus, effort high, one session, no helpers.

## What changed

- `.review/pxU4-r1.md`: the report on 6acc68816. No blocker, three majors, nine minors. May it land: no, until the three majors are repaired.
- This file. Nothing else in the repository changed.

## Tests run

On the reviewed commit:

- Phone app, whole: `Test Files  208 passed (208)`, `Tests  3432 passed | 2 skipped (3434)`.
- Phone kit, whole: `Test Files  35 passed (35)`, `Tests  1442 passed (1442)`.
- Web app, whole, in two halves: `Test Files  128 passed (128)`, `Tests  1586 passed (1586)`; `Test Files  128 passed (128)`, `Tests  1772 passed (1772)`.
- Web size check: `First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 293.7 KB.`

The new tests on main's code, to see them red: phone `Tests  9 failed | 10 passed (19)`, kit `Tests  4 failed | 2 passed (6)`, web `Test Files  2 failed (2)`.

A first run of the phone app was void: the shared packages were not built yet, so no test started. They were built and the run was done again.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. No server of this session runs either.

## Known limits

- No real phone, no screen reader, no database tests (nothing there changed).
- Letters at twice the size were made by the test browser, not by a phone's own setting.
- The detail of major 1 is with the owner, not in this public repository.

## What is left

- Repair majors 1 to 3, then round 2 on those three.
- The rows for docs/OPEN-ITEMS.md stand ready at the end of the report. They were not put in: report only.

## Founder said

Nothing.
