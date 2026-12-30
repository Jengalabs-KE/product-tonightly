# pxtrue1-chk3

Status: finished
Kind: review, report only
Model and effort: as the brief set them; effort high
Report: `.review/pxtrue1-r3.md`

## What changed

Two files are new: the report and this hand-over. No code changed.

## Answer

- Reviewed: `43f0e24c5`, against `a7d190229` and `origin/main` `d9959bbac`.
- All three majors and all seven minors of round 2 are closed, each by its own trigger, tried on the code before and after.
- No blocker and no major. Two small minors come from this change, and one row is "main too".
- May it land: yes, with the three rows in the report.

## Tests run

| What | Count |
| --- | --- |
| Whole phone app, once | `Test Files  1 failed \| 197 passed (198)`, `Tests  1 failed \| 3357 passed \| 2 skipped (3360)`, `Duration  542.17s` |
| The one red (photo album, not part of the change), by itself, three times | `Tests  14 passed (14)` each time; the same on the code before |
| The API's booking tests, 10 files, fresh database (170 migrations) | `Test Files  10 passed (10)`, `Tests  211 passed (211)`, `Duration  152.38s` |
| New phone tests on the code before | `Tests  23 failed \| 311 passed (334)` |
| New API tests on the code before | `Tests  3 failed \| 52 passed (55)` |

Other checks ran beside the phone run, which likely caused the one red. A first start of the phone run does not count: the shared packages were not built in my copy.

My own tries (held presses, the re-vote, the cancel sheet, focus, the saved card) and the 432 printed cases were made in throw-away copies. They are not on any branch.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local database and the throw-away copies are gone.

## Known limits

- Not on a real phone, with a real screen reader or on the real server. A held finger was played by the test set-up.
- Types, lint and the web tests were not run.

## What is left

The three rows in the report, for `docs/OPEN-ITEMS.md`. The third takes the place of the row "pxtrue1-fix2, buttons with fixed words".
