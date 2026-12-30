# pxagent3-chk4: short check of the one more repair of the booking desk (the last)

Status: finished
Kind: review, report only. Model and effort: as the brief set them, effort high (the model's name is left out of the repository).
Reviewed: `4c0010e9b` against `a4754256b` and `origin/main` at `c4c1100f9`.
Report: `.review/pxagent3-r4.md`. Verdict: may land, with the booking switch off and the rows added. 0 blockers, 3 majors, 4 minors.

## What changed

Only the report and this file. No code, no test. Nothing was sent.
The branch name does not follow decision 146: please rename it when you land it.

## Tests run

```
services/agents, whole:                                  Test Files  64 passed (64)   Tests  3430 passed (3430)
services/notify, whole:                                  Test Files  18 passed (18)   Tests  292 passed (292)
API pxagent3-stop-and-unread:                            Test Files  1 passed (1)     Tests  51 passed (51)
API pxagent3-venue-told, pb5-tilly-booking:              Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs, alone:                        Test Files  1 passed (1)     Tests  38 passed (38)
API pxagent-plan-moved, pwfix-pause-booking, pf25:       Test Files  1 failed | 2 passed (3)   Tests  4 failed | 110 passed (114)
```

The four failures of the last line are in the pf25 file and came with my running three parts at once. Alone it passes, see the line above it. Types are clean for agents and API.
My own cases, not on any branch: 163 replies through the reply reader on three versions, and 29 cases through the real routes and worker.

## Done when, line by line

- Both majors of round 3 checked by their own triggers: yes, both closed.
- Each minor called closed: yes. Minor 1 is closed in part only. Minor 3 by reading the test, not at the hour itself.
- At least 60 replies of my own, English, Swahili and mixed, one line and several: yes, 64 stops in 181 texts, and 99 more.
- What the repair broke or opened: yes, section 2 of the report.
- The report is pushed: yes. No test runs any more: yes. The local database is stopped.

## Known limits

See "Not checked" in the report. Most of all: only a pretend reader was used, and not every API file that names a booking was run again.

## Left

- Land the repair, with the seven rows of the report in docs/OPEN-ITEMS.md. They are not in that file yet: this session only reports.
- Majors 1, 2 and 3 before any real venue. Three small trial fixes worked; one older test must then allow "unread" as well as "stop".

## Founder said

Nothing was typed in this session.
