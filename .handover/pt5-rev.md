# pt5-rev: first review of PT5 (feedback button and screen tracking)

Status: finished

Ran as: the model named in the brief. The brief asked for effort high; I could not confirm the setting from inside the session. No helpers or sub-sessions.

## Result

0 blockers, 1 major, 3 minors, 3 lows. Verdict: fix needed. Full report: `.review/pt5-r1.md`.

The major: a tester can add a picture from the bill split and party screens. They show another person's M-Pesa number and a private address. That picture stays after the person it shows deletes their account. The fix is a short change to one list and two tests.

Merged locally: `main` at `c9c28b49e65db65be3dad990d7d316f97d0535c3` with the branch at `576328711`. Not pushed. Database step: `20261224000200`.

## What changed

Only `.review/pt5-r1.md` and this file. No code was changed.

## Tests run

- API: `Test Files 48 passed (48)`, `Tests 580 passed | 1 expected fail (581)`; `48 passed (48)`, `601 passed | 9 expected fail (610)`; `47 passed (47)`, `658 passed (658)`
- API modules: takes `143 passed (143)`, ask `117 passed (117)`, seen `20 passed (20)`, advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`
- API module WhatsApp: `Test Files 5 failed | 3 passed (8)`, `Tests 8 failed | 65 passed (73)`. On `main` without pt5: `6 failed | 2 passed (8)`, `9 failed | 64 passed (73)`, the same 8 and one more
- Database: `Files=68, Tests=5543`, `Result: PASS`
- Contracts: `Test Files 25 passed (25)`, `Tests 346 passed (346)`
- Admin: unit `16 passed (16)`, `127 passed (127)`; database `8 passed (8)`, `154 passed (154)`
- Web: first run `1 failed | 152 passed (153)`, `1 failed | 2390 passed (2391)`; second run `153 passed (153)`, `2391 passed (2391)`
- Mobile: `Test Files 129 passed (129)`, `Tests 2057 passed | 2 skipped (2059)`
- Type check and lint of the five packages: exit 0
- First-screen check: 63 pages, "Budget kept."

## Done when

1. Read pt5's hand-over and the task it names: yes.
2. Reviewed merged with `main`, merge not pushed: yes.
3. Consent, tracking words and deletion checked: yes. Tracking is clean. Consent and deletion have one gap, the major.
4. All tests of each changed package: run. All pass but 8 WhatsApp tests, which fail on `main` too.
5. Type checks: pass.
6. First-screen check, plan page under 300 KB: pass, 296.6 KB.
7. Sha of `main` and database step number: given above.
8. Report with counts and the Tests line at the top: yes.

## Known limits

- Not checked: a real phone, and a signed-in visit in a browser.
- `main` moved to `84f17144a` during the review. It shares no file with pt5 and still merges clean, but the tests are on `c9c28b49e`.
- The cause of the WhatsApp failures on `main` was not found.

## What is left

- A fix round for finding 1, then a second review. Findings 2 and 3 are best done with it.
- Whoever lands second of pt5 and `idecide-suggest` must renumber: both use `20261224000200`.
- `main` needs its own look at the 8 or 9 failing WhatsApp tests.
