# pxagent3-chk5: short check of the last repair of the booking desk's reply reader

Status: finished
Kind: review, report only. Model and effort: the ones the brief set (the name is left out of the repository; the session cannot read its own effort setting).
Reviewed: `882dcd20e` against `4c0010e9b` and `origin/main` at `16cf127c3`.

## Result

The report is `.review/pxagent3-r5.md`. Blockers 0, majors 3, minors 3. May it land: **yes**, with the booking switch off and the five ready rows added. The three majors must be fixed before any real venue.

## What changed

Only two files: the report and this hand-over. No product code. My tests and trial fixes are on no branch.

## Tests run

```
services/agents, whole:                       Test Files  65 passed (65)   Tests  3574 passed (3574)
services/notify, whole:                       Test Files  18 passed (18)   Tests  292 passed (292)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  84 passed (84)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
my own API tests:                             Test Files  1 passed (1)     Tests  52 passed (52)
joined with main, services/notify:            Test Files  19 passed (19)   Tests  325 passed (325)
joined with main, pxagent3-stop-and-unread:   Test Files  1 passed (1)     Tests  84 passed (84)
new tests on the old code (red on purpose):   69 failed of 319 (agents), 1 failed of 33 (notify), 13 failed of 33 (API)
```

## Done when, line by line

- 1, the three majors by their own triggers: yes. Two are closed, one in part.
- 2, at least 160 replies of my own, before looking at any test: yes, 261 replies, 357 texts.
- 3, two jobs and one reply in every order: yes, 44 orders. The stop stands in all.
- 4, what the screen says: yes, by its words, not by eye.
- 5, new tests red without their change, older ones none weaker: yes.
- The report is pushed: yes. No test runs any more: yes. The local database and its server are stopped.

## Known limits

- A pretend reader only. How often a real one is wrong is not known.
- Not run: the other API files that name a booking, SQL, admin, web and phone tests, and lint.
- I did not look for Nilay's yes to list 158, which the repair's hand-over asks to confirm before landing.

## Left

Land the repair, add the rows, and plan the fixes of the three majors before any real venue. The branch name does not follow decision 146: please rename it when you land it.

## Founder said

Nothing was typed in this session.
