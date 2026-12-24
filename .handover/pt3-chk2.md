# pt3-chk2: last check of the tester data-loss fixes

Status: finished
Ran as: the model and effort the brief set (effort high).
Branch: the one this session was given (ends `pt3-chk2-review-75whjx`). It holds only this file and the report.

## Result

Both majors of the first check are closed. One new major: the fix broke the "View as" page on staging. No tester data is at risk from it. Six minors. The report is `.review/pt3-chk2.md`.

## What changed

- `.review/pt3-chk2.md` and this file. No code was changed.
- The merge of the fix branch (715a644c4) with main (232fbb6a3) was local only and was not pushed.

## Tests run

```
API: demo reset, demo plans, auth    Test Files  8 passed (8)     Tests  160 passed (160)
API neighbours                       Test Files  17 passed (17)   Tests  235 passed (235)
Web                                  Test Files  4 passed (4)     Tests  42 passed (42)
Web kit3 29, phone kit3 25, fixtures 37: all passed
pgTAP, all 73 files                  5815 ok, 0 not ok
Type checks, 8 packages              exit 0
```

## Done when

- **Merged locally with main, not pushed:** yes, no conflict.
- **No plan with a tester or a guest in it can be deleted:** yes. 62 plans tried, and joins during a reset.
- **No such plan is listed as demo:** yes. But the page now lists nothing at all (the new major).
- **The database step runs twice:** yes, runs 2 and 3 exit 0 and change nothing.
- **Tests of changed files and neighbours, database tests, type checks:** pass.
- **Report with blockers, majors, minors and the tests line:** yes.

## Known limits

- Not run: browser tests, a real phone, the full suites, the staging script tests, anything on staging.
- The older minors were checked by reading, except joining during a reset, which was run.
- The branch name was given to this session. It names a vendor, which the repository's rules do not want; rename it when it lands.

## What is left

- Fix the "View as" page (finding 1, one small change and a test), then land.
- Minors 2 to 7. The privacy line (7) should land with this work.

## Founder said

Nothing.
