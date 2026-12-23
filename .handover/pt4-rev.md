# pt4-rev: first review of pt4 (nothing in the friends' test can reach a real venue)

Status: finished
Model and effort: as set in the brief, effort high. No helpers.
Date: 23 Dec 2026
Branch: the one this session was given (`pt4-rev-code-review-ullw1h`).
Main: `f58ce8595618f53070db215cbc946f4d01a6e902` (it moved from `f8a1fbb11b4fb37e497ab3b4265c415b81a990dc` during the check).
Under review: `pt4-tonightly-build-vh0qh2` at `a7e420ed0cd0aa7e9e0c20df859ee39c3214d0ab`.

## Result

**Blockers 0, majors 1, minors 8. Fix needed.** The report is `.review/pt4-r1.md`.

The major: the guard in the API works, but the web server keeps its own copy of a place page. If testers are switched on the way the runbook says, a page opened earlier can still show a real venue's Call and WhatsApp buttons. The fix is small: pass `TESTER_CODES` to the web container too, so it is replaced at the switch.

## What changed

Two files: `.review/pt4-r1.md` and this one. No code was changed. The merges were local and not pushed.

## Tests run

On the merge with `f58ce8595`:

```
API, full suite (4 parts)   Tests  506 passed | 1 expected fail (507)
                            Tests  382 passed | 5 expected fail (387)
                            Tests  2 failed | 552 passed | 4 expected fail (558)
                            Tests  517 passed (517)
API module advisory         Tests  39 passed (39)
API module ask              Tests  124 passed (124)
API module consents         Tests  31 passed (31)
API module editorial        Tests  6 passed (6)
API module freshness        Tests  20 passed (20)
API module seen             Tests  20 passed (20)
API module takes            Tests  1 failed | 142 passed (143), then 143 passed (143)
API module whatsapp         Tests  82 passed (82)
API whatsapp/test-offline   Tests  29 passed (29)
Type check                  API, web, phone: pass
```

On the merge with `f8a1fbb11` (these packages are the same in both merges):

```
contracts                   Tests  357 passed (357)
notify                      Tests  278 passed (278)
notify, database            Tests  116 passed (116)
notify, SQL                 total 27 checks, 0 failed, 0 files with problems
WhatsApp service            Tests  870 passed (870)
web                         Tests  2508 passed (2508)
web first screens           63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB
phone                       Tests  1 failed | 2112 passed | 2 skipped (2115)
phone against the API       Tests  5 passed (5)
```

One API test and one phone snapshot fail the same on main without this branch. Two more API tests failed once and passed on the next run. The report says why for each.

## Done when

- First review of the pt4 build branch, with its hand-over and task read: **done**.
- Merged locally with `origin/main`, merge not pushed, sha of main given: **done**.
- All tests of each package it changes: **done**, except the full browser tests.
- All API module tests with their own settings, and type checks: **done**.
- Report only, in `.review/pt4-r1.md`, with the counts and "Tests:" at the top: **done**.
- No steps to abuse anything: **done**.

## Known limits

- The major was seen with a production build of the web and the real API on this machine. That the second deploy leaves the web container in place was read from the deploy files, not run in Docker.
- Finding 7 (the phone's "Source" button) was read in the code, not tried on a phone.
- The first commit of this file held the full names of the two branches, with their prefix. They are shortened here. The old text stays in this branch's history, so land the files, not the history.

## What is left

- A fix for finding 1, then a second check of it.
- The eight minors can be one small later row.
- Nilay: question 11 in `docs/legal/19-tester-privacy-check.md` (hide the venue buttons during the test?) is answered "yes" by this branch. The tester notice there needs new words when it lands.

## Founder said

Nothing.
