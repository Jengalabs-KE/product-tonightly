# pxagent3-chk3: short check of the extra repair

Status: finished
Kind: review, report only. Model and effort: the ones the brief set (the name is left out of the repository; the session cannot read its own effort setting).
Reviewed: `a4754256b` (`pxagent3-fix2`) against `b0756dd8b` and `origin/main` at `62f5eddc1`.

## Result

May it land: **yes**, with the booking switch off and five rows added to `docs/OPEN-ITEMS.md`.
0 blockers, 2 majors, 3 minors. The report is `.review/pxagent3-r3.md`. The rows are at its end.

- Round 2's majors 1, 3, 4 and 5 and minors 1 to 5 are closed. Major 2 is closed in large part: 11 of my 28 replies are still read as the other answer; before it was all 28.
- New: a stop that was read can be written over by a second, different reading. The repair is one line and was tried.
- One older test fails between 12:00 and 13:00 Nairobi time, with and without this change.

## What changed

Only two files: this one and the report. No code.

## Tests run

```
agents, all:                                 Tests  3310 passed (3310)
notify, all:                                 Tests  292 passed (292)
API pxagent3-stop-and-unread:                Tests  1 failed | 38 passed (39)
the same, clock moved one hour back:         Tests  39 passed (39)
API pxagent3-venue-told, pb5-tilly-booking:  Tests  53 passed (53)
API pxagent-plan-moved:                      Tests  53 passed (53)
API, other booking and plan tests, 4 parts:  Tests  607 + 683 + 415 + 504 passed, 9 expected fail (139 files)
made-up venues:                              Tests  58 passed (58)
on the old code, red first:                  Tests  180 failed (agents), 21 and 20 failed (API)
```

The wide API set is what the hand-over names. It ran once.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local database, its container and the throw-away copies are stopped and removed.

## Known limits

A pretend reader only. SQL, admin, web and phone tests and lint were not run. See "Not checked" in the report.

## Left

Land the branch, add the five rows, and fix the two majors before any real venue.

## Founder said

Nothing was typed in this session.
