# pt4-chk1: check of fix 1 of pt4 (nothing in the friends' test can reach a real venue)

Status: finished
Model and effort: as set in the brief, effort high. No helpers.
Date: 23 Dec 2026
Branch: the one this session was given (`pt4-chk1-merge-review-79es25`).
Main: `ce15cfbc15dbe0c4f4889925a77819d54b07d83b` (it moved from `f58ce8595618f53070db215cbc946f4d01a6e902` during the check).
Under check: `pt4-fix1-merge-review-qgsvqk` at `6c00995ef0769c5a3627379e1953d0fd9006eeae`.

## Result

**Blockers 0, majors 0, minors 3. The major is closed.** The report is `.review/pt4-chk1.md`.

The switch was run with real containers on this machine: the web container is replaced, and the first visitor after it sees no number and no buttons. With the compose file from before the fix, the old page still showed them.

## What changed

Two files: `.review/pt4-chk1.md` and this one. No code was changed. The merges were local and not pushed.

## Tests run

On the merge with `ce15cfbc1`:

```
API, full suite (5 parts)   Tests  401 passed | 1 expected fail (402)
                            Tests  301 passed | 5 expected fail (306)
                            Tests  1 failed | 374 passed | 4 expected fail (379)
                            Tests  469 passed (469)
                            Tests  455 passed (455)
API module advisory         Tests  39 passed (39)
API module ask              Tests  124 passed (124)
API module consents         Tests  31 passed (31)
API module editorial        Tests  6 passed (6)
API module freshness        Tests  20 passed (20)
API module seen             Tests  20 passed (20)
API module takes            Tests  143 passed (143)
API module whatsapp         Tests  82 passed (82)
API whatsapp/test-offline   Tests  29 passed (29)
contracts                   Tests  357 passed (357)
notify                      Tests  278 passed (278)
notify, database            Tests  116 passed (116)
notify, SQL                 total 27 checks, 0 failed, 0 files with problems
WhatsApp service            Tests  870 passed (870)
web                         Tests  2525 passed (2525)
web first screens           63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB
phone                       Tests  1 failed | 2115 passed | 2 skipped (2118)
phone against the API       Tests  5 passed (5)
staging files               167 ok, 0 FAIL
Type checks                 pass
Lint                        API, web, phone, contracts: pass (notify, WhatsApp: on the first merge)
```

The same suites also ran on the first merge, with `f58ce8595`. Three tests failed there once by chance and passed when run again.

No failure is from this branch. The report says why for each.

## Done when

- The major is closed: **yes**, tried with real containers.
- Nothing broke: **yes**, in everything that ran.
- Web first-screen check: **passes**.
- Merged locally with `origin/main`, not pushed, sha given: **done**, on both.
- Tests of each package it changes, all API module tests with their own settings, type checks: **done**, on both merges.
- Report only, with the counts and "Tests:" at the top: **done**.
- No steps to abuse anything: **done**.

## Known limits

- The sprint keeper, another session, asked for the report before the last run ended. It went out early, and this version has the final counts.
- The containers held a build made outside Docker, not one from the repository's own Dockerfiles. No real server was touched.

## What is left

- Two import lines conflict with the newer `main`. The report says how to join them.
- The three minors, as one small later row.
- Nilay: read the new tester notice, and answer question 11 in `docs/legal/19-tester-privacy-check.md`.

## Founder said

Nothing.
