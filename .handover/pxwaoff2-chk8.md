# pxwaoff2-chk8: check round 8 of a venue's no to WhatsApp, for that venue and no other

Status: finished

Ran as: the model and the effort the brief set (effort high; the model's name is left out of the repository). Checked `f594696cd` against `6f69a192a` and `origin/main` (`780db35d6`). Report only: no code was changed. WhatsApp stays off; only the pretend host was used, with made-up data.

**In short:** it may land. 0 blockers, 0 majors, 0 minors. Both majors, minor 1 and rows A and B of round 7 are closed (of row B, all but the named rest). In 100 random runs no message went out after a no, no page said "on" after a no, and no yes was lost. The report is `.review/pxwaoff2-r8.md`.

## Founder said

(nothing)

## What changed

Two files: `.review/pxwaoff2-r8.md` and this one.

## Tests

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  954 passed (954)
moved-open, by hand                               Test Files  1 passed (1)     Tests  56 passed | 9 skipped (65)
moved-open, random, both kinds, starts 1 to 3     Test Files  1 passed (1)     Tests  9 passed | 56 skipped (65)
two-venues, off-holds, review-fixes, routes,
  venue-terms                                     Test Files  5 passed (5)     Tests  80 passed (80)
consents (5 files) and privacy                    Test Files  6 passed (6)     Tests  57 passed (57)
The checker's hand tests, in 3 parts              Tests  11 passed, 37 passed, 18 passed (66 in all)
The checker's random runs, 100, in 8 parts        Tests  13, 13, 13, 13, 13, 12, 12, 11 passed
```

The counts of the new tests without their change are in the report. Types and lint of what was changed: clean.

## Done when

| Asked | Now |
| --- | --- |
| 1, both majors, minor 1, rows A and B, own triggers and two near forms each | Yes, 66 tests of the checker's own; 40 of them are red on the commit before |
| 2, 100 random runs with one, two and three venues | Yes: 0 messages after a no, 0 wrong pages after a no, 0 lost yeses. A venue waits for another's page off until its job has run (known row) |
| 3, new tests red without their change, `moved-open` no weaker, the join whole | Yes, yes, yes |
| The report is pushed | Yes, on this session's branch |
| No test runs any more | Yes; the local database is stopped, too |

## Known limits

- The list "Not checked" in the report. Above all: the other WhatsApp test files, which the builder ran, and a real phone or the real host.
- The first 100 random runs did not count, because the parts shared one counter for made-up numbers. They were done again.

## Left

- Landing the branch, by the orchestrator.
- Two rows in `docs/OPEN-ITEMS.md` get a new text; both stand ready in the report.
- One decision, as before: hold only the venue that is off, not the other one on its number.
