# pwfix-chk-h hand-over

Status: finished

Ran as: the model and effort the brief names, not written out so that no vendor name goes into the repository.

## What changed

- The six fixes are merged with `origin/oracle/stack-1224d-land` (`232fbb6`) on this branch, at `e173810`: deletion, placescreen, phoneoffline, phonedays, phoneplan, phonebooking. Clashes: none.
- `.review/pwfix-chk-h.md`: the report.
- No product code was changed in this check.

## Result

Blockers 0, majors 1, minors 12. All the majors the six were given are closed.

| Fix | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| deletion | 0 | 0 | 1 |
| placescreen | 0 | 0 | 1 |
| phoneoffline | 0 | 0 | 1 |
| phonedays | 0 | 0 | 1 |
| phoneplan | 0 | 0 | 1 |
| phonebooking | 0 | 1 | 7 |

The major shows only with Tilly's live booking switched on, which no build in the repository does today: a request that never went out is shown as sent and cannot be cancelled.

## Tests run

On the merged code, in the cloud container:

    Phone, group 1       Test Files  36 passed (36)   Tests  504 passed | 2 skipped (506)
    Phone, group 2       Test Files  92 passed (92)   Tests  1424 passed (1424)
    Contracts            Test Files  27 passed (27)   Tests  362 passed (362)
    API, bookings        Test Files  6 passed (6)     Tests  112 passed (112)
    API, places, plans   Test Files  4 passed (4)     Tests  69 passed (69)
    Phone on real API    Test Files  1 passed (1)     Tests  5 passed (5)   (made for this check, not kept)

Type checks (phone, API, contracts, web) and lint on the changed folders: no errors.
Group 1 first ran with `Tests  1 failed | 503 passed | 2 skipped (506)`: a night album test, while the database was starting. It passed alone twice and in the full rerun above.

## Done when

- All six merged locally with the stack, clashes settled and named, merge pushed: done, no clashes.
- Each closes its majors and breaks nothing: checked. All closed; one new major, in phonebooking, with the live route on.
- Bookings: nobody books a table twice, books for another person's plan, or sees what they should not: checked on the real API. All three hold.
- Only tests of changed files and neighbours, type checks: done.
- Report with counts for each fix and "Tests: pass/fail": done.
- No steps to abuse anything in the report: kept to.

## Known limits

- Not walked in a browser or on a real phone. The full suite was not run.
- The faults named "old" were there before these fixes.
- `scripts/db-start.sh` stops on a newer Docker (29): it takes a missing network for one that exists. The network was made by hand here. Worth a small fix.

## What is left

- Fix the phonebooking major before `EXPO_PUBLIC_TILLY_BOOKING` is switched on.
- The orchestrator lands the merge.
