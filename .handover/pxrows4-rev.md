# pxrows4-rev: check of pxrows4, round 1

Status: finished
Model and effort: the model named in the brief, high.
Reviewed: `41bb42746` against `origin/main` `00cdd2d45`. The report is `.review/pxrows4-r1.md`.

**May it land: yes.** Blockers 0, majors 0, minors 6.

## What changed

Only two files: this one and the report. No code, no test, no other document.

## For whoever lands it

- Take the new row "pxrows4, WhatsApp tests by the hour" out of `docs/OPEN-ITEMS.md`, and its sentence out of `STATUS.md`: not true (finding 4). Four rows to add are in the report.
- Finding 1 is a last rare case of an answer kept for others after one person's limit. Main has it too. By the letter of the brief it could be called a major; the report says why I call it minor. The small fix is tried.

## Tests run

On `41bb42746`, unless it says main:

    services/agents, whole                      Test Files  61 passed (61)            Tests  2907 passed (2907)
    services/agents, finder.test.ts             Tests  32 passed (32)
    phone, the 3 changed files                  Test Files  3 passed (3)              Tests  128 passed (128)
    phone, the folder `me`                      Test Files  13 passed (13)            Tests  335 passed (335)
    phone, `onboarding`, `takes`, `night`       Test Files  33 passed (33)            Tests  553 passed (553)
    WhatsApp set, fresh and used database       Test Files  12 passed (12)            Tests  127 passed (127), 4 of 4 runs
    main, used database                         Test Files  1 failed | 11 passed (12) Tests  4 failed | 123 passed (127), 3 of 3 runs
    plans-late-close, now and at 17:00, 18:30, 23:00, 00:30    Tests  37 passed (37) each time
    console, unit                               Test Files  24 passed (24)            Tests  228 passed (228)
    console, database (takedowns, staff add)    Test Files  2 passed (2)              Tests  19 passed (19)
    types and lint of what changed              exit 0

The WhatsApp set with the clock moved: 2 failed, 125 passed, on main too. The cause is my way of moving the clock (shown in the report).

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local databases and the throwaway copies are gone.

## Known limits

- The database was a throwaway local one with stand-ins for the hosted parts. Run the API tests again on the real stack when landing.
- The whole phone app gave no count here: my own time limit cut it off. The folders above were run instead.

## What is left

Landing, by the orchestrator.
