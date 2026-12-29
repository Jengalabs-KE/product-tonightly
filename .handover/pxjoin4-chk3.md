# pxjoin4-chk3: short check of what came after round 2

Status: finished
Ran as: the model class and the effort (high) that the brief set. No helpers. Not named here, as the repository is public.
Checked: `acbd9c0e1`..`00cdd2d45`.

## Result

0 blockers, 0 majors, 1 minor (a number in `STATUS.md`). May it land: yes. The report is `.review/pxjoin4-r3.md`.

## What changed

Only the report and this file. No code.

## Tests run

    phone: termsAsk, tillyStaysOpen, screens, pb6, rootStack   Test Files  5 passed (5)   Tests  147 passed (147)
    services/agents: finder.test.ts                            Test Files  1 passed (1)   Tests  27 passed (27)
    types of the phone app (both parts)                        exit 0
    own tries, not committed                                   Test Files  1 passed (1)   Tests  6 passed (6)
    the app line taken out: termsAsk                           1 failed, 31 passed (as it should)
    the guard taken out: finder.test.ts                        1 failed, 26 passed (as it should)

A first start of the phone tests and types did not run any test: the workspace packages were not built yet in the fresh copy. They were built, then everything ran once.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

- Not run: the whole phone, web, API and database tests, and lint, as the brief says.
- Nothing was tried on a real phone.

## What is left

- Landing, by the orchestrator.
- The one word in `STATUS.md`.
