# pxagent3-rev: check of pxagent3, round 1 of 2

Status: finished
Kind: review, report only. Model and effort: the model the brief set (its name is left out of the repository), effort high by the brief; the session cannot read its own setting.
Branch: the one assigned to this session. It holds the build branch at `b172cf8df` plus this check's two files (its name does not follow decision 146: please rename it if you land it).
Report: `.review/pxagent3-r1.md`

## Result

Blockers 0, majors 3, minors 7. Tests: pass. May it land: **no**, three small repairs first. All three were tried and work.

1. A late note goes to a venue that said stop in another group's request.
2. A stop in other words, sent during the pause, is not read before the late note goes.
3. "We told them" stays on the screen when the note came back as failed (main too; the builder left it as a minor row).

No way was found to send a note twice, also with several workers at once.

## What changed

Only `.review/pxagent3-r1.md` and this file. No code, no test, no switch, no database step. Nothing was sent. `docs/OPEN-ITEMS.md` was not changed: the ready rows are in the report.

## Tests run

```
agents, all:                                                 Test Files  62 passed (62)  Tests  3191 passed (3191)
made-up venues (tests/fake-venues):                          Test Files  1 passed (1)    Tests  58 passed (58)
API pxagent3-venue-told (alone):                             Test Files  1 passed (1)    Tests  37 passed (37)
API pxagent3, pxagent-plan-moved, bookings-self, -checkin:   Test Files  4 passed (4)    Tests  133 passed (133)
API pwfix-pause-booking, pb5, venue-guard (two), pxneworg:   Test Files  5 passed (5)    Tests  132 passed (132)
API pf25, plans-cancel, -handover, -restore, ps34-trust:     Test Files  5 passed (5)    Tests  100 passed (100)
New tests on main's code: agents 269 failed, 3 passed; API 35 failed, 2 passed (red, as they should be)
```

Type check clean for agents and the API. My own trial tests and trial fixes were taken out again.

## Done when

| Line | Met |
| --- | --- |
| Each way a request ends, against each thing in the way | Yes, table 1 of the report |
| A late lift: no longer matters, quiet hours, a venue that said stop | Yes, question 2; majors 1 and 2, minors 1 and 3 |
| Two workers at once | Yes, question 3 |
| New tests red without the change, older ones none weaker | Yes; one missing test is minor 7 |
| No switch, no database step, nothing sent | Yes |
| The report is pushed and no test runs any more | Yes |

## Known limits

Not checked: the full API suite, SQL, admin, web and phone tests, lint, the screens by eye, a real host.

## What is left

Round 2, after the three repairs. The owner has one choice to make: may a "not needed" note go in the quiet hours (minor 3)?
