# pxagent3-chk2: check of the repair, round 2 of 2

Status: finished
Kind: review. Model and effort: the ones the brief set, effort high (the name is left out of the repository).
Reviewed commit: `b0756dd8b`, against `93c08cefb` and `origin/main` at `c54ae9121`.
Report: `.review/pxagent3-r2.md`. The code was not changed.

## Outcome

May it land: **no**. Blockers 0, majors 5, minors 7. Tests pass.

- Round 1 is closed for the triggers written there.
- A stop still gets past in four ways: while it is being read, in words the fixed rules take for another answer, with no reading host allowed, and in the first reply after a check-in.
- One line says "told" when the host took the note and never said that it arrived. That is a choice for the owner.
- All five are on main too. On the majors this branch was never worse than main in what I tried.
- No message went twice.
- The four repairs for the stop were tried together and work. One older test must change with them.

## What changed

Only `.review/pxagent3-r2.md` and this file.

## Tests run

```
agents, all:                                        Test Files  62 passed (62)   Tests  3202 passed (3202)
API pxagent3-stop-and-unread, pxagent3-venue-told:  Test Files  2 passed (2)     Tests  53 passed (53)
API plan-moved, bookings-self (two), pwfix-pause:   Test Files  4 passed (4)     Tests  117 passed (117)
API pb5-tilly-booking, pt4-venue-guard:             Test Files  2 passed (2)     Tests  28 passed (28)
API pf25-booking-handoffs, pxneworg:                Test Files  2 passed (2)     Tests  49 passed (49)
API plans-cancel, plans-handover, plans-restore:    Test Files  3 passed (3)     Tests  56 passed (56)
```

New tests on the old code: `Tests 10 failed | 273 passed (283)` (agents) and `Tests 17 failed | 52 passed (69)` (API). Types clean for both parts.
My own trials ran on this commit, on main, and on a copy with the repairs. They are not on any branch.

## Done when, line by line

- The report is pushed: yes.
- No test runs any more: yes. The local database and its containers are stopped.

## Known limits

- 13 API test files ran, not all. No SQL, admin, web or phone tests, no lint, no screens by eye.
- No real host. Its failures were put in by hand, and so was the check-in of major 4.
- The rules file says this repository is private and the brief says it is public. I wrote for a public one.

## Left

Repair majors 1 to 4. The owner chooses for major 5. The rows for `docs/OPEN-ITEMS.md` are ready in the report.

## Founder said

Nothing was typed in this session.
