# pxrows5-rev: hand-over

Status: finished
Model and effort: the model named in the brief, high.
Reviewed: `1d8fb4f01` against `41bb42746`, joined in a scratch copy with `origin/main` `759958350`.

## Result

May it land: **yes**. Blockers 0, majors 0, minors 4. The report is `.review/pxrows5-r1.md`.

## What changed

Two papers only: the report and this file. No code, no test, no merge. The trial tests and the breaks were made in scratch copies outside the repository and are not committed.

## Tests run

    WhatsApp set, whole clock at 00:30, 17:00, 23:00   Tests  130 passed (130) each time
    WhatsApp set, clock not moved                      Tests  130 passed (130)
    two repaired files, city at 17:15 and 23:15        Tests  7 passed (7) each time
    main, the same two files, city at 17:15            Tests  2 failed | 2 passed (4)
    main, the same two files, city at 23:15            Tests  1 failed | 3 passed (4)
    main, the same two files, whole clock moved        Tests  4 passed (4) at each of the three hours
    phone, 4 changed files, delay 30 ms                Tests  2 failed | 118 passed (120)   main: 6 failed | 114 passed
    phone, 4 changed files, delay 60 ms                Tests  2 failed | 118 passed (120)   main: 8 failed | 112 passed
    phone, 4 changed files, delay 120 ms               Tests  6 failed | 114 passed (120)   main: 12 failed | 108 passed
    phone, no delay: pb7takes, feedPages, didYouGo     Tests  23, 9 and 17 passed, none failed
    phone, no delay: "Visited", picked by name         Tests  1 passed | 70 skipped (71)
    types: API, phone; lint: the changed files         exit 0

The red ones left under a delay are known rows, and one more (finding 2). None is a test it calls mended. Each of the 20 breaks was run too: 19 turned a test red, one did not (finding 4).

## Done when

- 0, main joined in my copy: yes. Only papers clash; the code is the same.
- 1, the cause for the hours: true, shown both ways. My own trigger found nothing lost or sent twice. One send in quiet hours, after a late worker (finding 1), is older and not the cause.
- 2, each mended test still guards: yes.
- 3, the phone tests with a delay: green now, red before.
- 4, app code: none changed, WhatsApp still off.
- The report is pushed and no test runs any more: yes.

## Known limits

- The database was a throwaway local one with stand-ins for the hosted parts, not the real stack.
- Not run: the whole phone app, the rest of the API tests, web, agents, contracts, the database's own tests.

## What is left

- Landing. Three papers clash with main; the report says which side to take, and has the rows ready.
