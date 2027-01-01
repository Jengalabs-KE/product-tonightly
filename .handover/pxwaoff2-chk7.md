# pxwaoff2-chk7: the last, short check of pxwaoff2-fix6

Status: finished

Ran as: the model and the effort the brief set (effort high; the model's name is left out of the repository). Reviewed `6f69a192a` against `c4b5bb05c` and `origin/main` (`14a90f3ab`).

**In short:** the report is `.review/pxwaoff2-r7.md`. Blockers 0, majors 2, minors 1, and 2 rows that are the same on main. May it land: **yes**. Everything found must be repaired before WhatsApp is switched on. The repairs are small and were tried.

**To weigh before landing:** major 1 is new with this change. It sends nothing wrong; it holds back a venue that shares a number with another one. Who wants no open major at all repairs that one first.

## Founder said

(nothing)

## What changed

Only the report and this file. No code, no test, no row in `docs/OPEN-ITEMS.md`: the ready rows are at the end of the report. WhatsApp stayed off, and only the pretend host was used, with made-up data.

## Tests

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  953 passed (953)
moved-open, by hand, 2 parts                      Tests  13 passed + 22 passed
moved-open, random, starts 1 to 7, 3 parts        Tests  6 passed + 4 passed + 4 passed
two-venues, off-holds                             Test Files  2 passed (2)     Tests  41 passed (41)
The checker's random runs, 104, in 8 parts        Tests  13 passed (13), 8 times
New tests on the source before the change         Tests  9 failed (of 9); 8 failed | 5 passed (13); 1 failed | 37 passed (38)
```

The random runs count and do not fail by themselves. What they counted is in the report.

## Done when

| Asked | Now |
| --- | --- |
| 1, both majors and minor 1, own triggers and two near forms each | Yes. All three closed; what the near forms showed is in the report |
| 2, 100 random runs | Yes, 104 |
| 3, new tests red without their change | Yes, 18 red, the same counts as in the hand-over |
| The report is pushed | Yes |
| No test runs any more | Yes; the local database is stopped, too |

## Known limits

- The pause by staff and a move that is never carried out were checked by hand, not in the random runs.
- The tried fixes ran against the suites named in the report, not against all of them.
- The suites under "Not checked" in the report were not run again.

## Left

- The five ready rows into `docs/OPEN-ITEMS.md`; the first takes the place of one that is there.
- The repairs, before WhatsApp is switched on.
