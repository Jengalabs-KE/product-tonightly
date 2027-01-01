# pxagent3-chk6: short check of the fifth repair of the reply reader

Status: finished
Kind: review. Report only. Model and effort: the ones the brief set (the name is left out of the repository; the session cannot read its own effort setting).
Reviewed: `39af63275` against `882dcd20e` and `origin/main` at `14a90f3ab`.

## Result

May it land: **yes**, with the booking switch off and the rows of the report added. Blockers 0, majors 2, minors 4.
No stop is lost with a good reader, half an answer or none. Some everyday answers still shut a venue: 18 of my 241, against 28 on main and 27 before. Both majors are of that kind. Each has a small fix that was tried.

## What changed

Only `.review/pxagent3-r6.md` and this file. No code. My tests and trial fixes are on no branch.

## Tests run

```
services/agents, whole:                       Test Files  66 passed (66)   Tests  3727 passed (3727)
API pxagent3-stop-and-unread:                 Test Files  1 passed (1)     Tests  87 passed (87)
API pxagent3-venue-told, pb5-tilly-booking:   Test Files  2 passed (2)     Tests  53 passed (53)
API pf25-booking-handoffs:                    Test Files  1 passed (1)     Tests  38 passed (38)
made-up venues (tests/fake-venues):           Test Files  1 passed (1)     Tests  58 passed (58)
my own API tests (32 orders, 10 screens):     Test Files  1 passed (1)     Tests  42 passed | 87 skipped (129)
new tests on 882dcd20e, agents reply-own:     Tests  91 failed | 62 passed (153)
new tests on 882dcd20e, API pxagent3-fix5:    Tests  2 failed | 1 passed | 84 skipped (87)
```

Types and lint: clean for the parts named in the report.

## Done when, line by line

- 1, majors 1 to 3 by their own triggers and near forms: yes, more than four each. The exact texts of round 5 are on no branch, so I wrote new ones of the same kinds.
- 2, at least 250 replies before a test was opened, half with a stop: 437, of which 196 with a stop (45%). In the first 304 it is 140 (46%). A little under half.
- 3, two jobs and one reply, 30 orders: yes, 32.
- 4, new tests red without their change: yes, but for the guards.
- The report is pushed: yes. No test runs any more: yes. The local database is stopped.

## Known limits

A pretend reader only. The second part of my replies aims at the edges of the code, so its rates are worse than in everyday use. See "Not checked" in the report.

## Left

Land it, add the rows, and confirm Nilay's yes to list 170, of which I found no record in the repository. The two majors need a fix before any real venue. The branch name of this check does not follow decision 146.

## Founder said

Nothing was typed in this session.
