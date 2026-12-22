# pf27-rev: independent review of PF27

Status: finished

Model: opus. Effort: high. No helpers or sub-sessions.

## Result

0 blockers, 4 majors, 8 minors. Not ready to land. The report is `.review/pf27-r1.md`.

The majors:
1. Web: a session that ends by itself leaves kept plans and opened links for the next person, and a kept plan moves into that person's account.
2. A kept plan can become two plans (lost answer, or two tabs).
3. Plans move into a new account before the person accepts the terms.
4. An opened plan keeps its old day and time after the organiser moves it.

The merge with the pfgaps branch is clean, `GuestApp.tsx` included, and still works.

## What changed

Only this file and `.review/pf27-r1.md`. No product code was changed. The local merge was not pushed.

## Tests run

```
PF27    contracts  Test Files  1 passed (1)    Tests  13 passed (13)
PF27    web        Test Files  45 passed (45)  Tests  872 passed (872)
PF27    mobile     Test Files  6 passed (6)    Tests  93 passed (93)
PF27    mobile     Test Files  24 passed (24)  Tests  349 passed | 2 skipped (351)
PF27    browser    26 passed, 2 failed
MERGED  contracts  Test Files  2 passed (2)    Tests  17 passed (17)
MERGED  web        Test Files  49 passed (49)  Tests  902 passed (902)
MERGED  mobile     Test Files  9 passed (9)    Tests  138 passed | 2 skipped (140)
MERGED  browser    26 passed, 2 failed
```

The 2 browser failures are one older test (a locked plan) at two sizes. PF27 does not touch it.

## Done when

- Shared browser or phone, expired session, account deletion: done (findings 1, 5, 10).
- Sign-up stopped before the terms: done (finding 3).
- A plan moving twice, or lost on a failed move: done (findings 2, 7).
- Stored data tampered with or from another version: done (finding 11).
- Removing an opened link and its guest cookie: done (findings 5, 6).
- Nothing sent before sign-in: done, it holds.
- Activity for a member against a guest, and every sentence: done (findings 4, 12).
- Local merge with pfgaps: done, clean and working.
- Tests for the changed files and those beside them: done.
- `.review/pf27-r1.md` written: done.

## Known limits

- The phone app was tested with its unit tests and by reading. No real phone or simulator.
- The phone side of findings 2 and 3 was read, not run.
- The older failing browser test was not run on main.
- API tests were not run (they need Docker). No API code changed.
- Screens were looked at in light mode, signed out.

## What is left

Fix the 4 majors, then a second review round on those paths. The older locked-plan browser test needs its own fix.

## Founder said

Nothing.
