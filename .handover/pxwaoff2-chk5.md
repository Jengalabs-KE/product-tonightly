# pxwaoff2-chk5: short check of pxwaoff2-fix4

Status: finished

Ran as: the model that the brief sets, effort high. Reviewed `d049054ee` against `8e0cdfa37` and `origin/main` `d9959bbac`. Report only: no product file changed.

**In short:** it may land. Both majors and all three minors of round 4 are closed, and the list of places is whole. One older major came up that is on `main` too. One small new thing: the page's off can answer "Busy" in a rare moment, and the venue is off all the same.

## Founder said

(nothing)

## What changed

- `.review/pxwaoff2-r5.md`: the report, with four ready rows for `docs/OPEN-ITEMS.md`.
- This file.

## Tests run

On the reviewed commit, all right. Each run had its own copy of a throw-away database built from all 170 migrations.

```
every-on, three parts                             Tests  27 passed, 38 passed, 9 passed (74 in all)
two-venues, venue-terms, routes                   Test Files  3 passed (3)     Tests  41 passed (41)
order-and-crash, no-by-other-ways, off-holds      Test Files  3 passed (3)     Tests  52 passed (52)
jobs-while-off, forgotten, runtime,
review-fixes, webhook                             Test Files  5 passed (5)     Tests  88 passed (88)
plan-flow, notify-outbox, pause, join,
consent-race, called-off-vote                     Test Files  6 passed (6)     Tests  67 passed (67)
The table, venues                                 Tests   3 passed | 16 skipped (19)
random-order, starts 13, 14 and 15                Tests   2 passed | 5 skipped (7), each
random-order, people                              Tests   1 passed | 6 skipped (7)
random-order, starts 101 to 105                   Tests   3 passed (3), each
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  937 passed (937)
```

New tests on the old source: red, counts in the report. The checker's own random orders: 80 runs from 70 starts, 9,240 checks, 1,031 moments beside a save. Types and lint of the WhatsApp parts: clean.

## Done when

| Asked | Now |
| --- | --- |
| Majors 1 and 2 (A and B), and each minor called closed, by their own trigger | Yes, all closed |
| Is the list whole, searched first | Yes |
| Did the change break or open anything | One minor, new; the rest is main too |
| At least 40 random starts, also with an off in the moment of a save | Yes, 70 |
| New tests red without their change, older ones none weaker | Yes |
| The report is pushed | Yes, with this commit |
| No test runs any more | Yes, looked at after the last run. The local database is stopped. |

## Known limits

- The pretend host only. The "Not checked" list is in the report.
- The repairs named in the report were tried in a scratch copy. They are not in any branch.

## Left

- Land `claude/pxwaoff2-fix4-2iluvs`, and put the four rows in `docs/OPEN-ITEMS.md`.
- The major must be repaired before WhatsApp is switched on.
