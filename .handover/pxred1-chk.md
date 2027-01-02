# pxred1-chk: check of pxred1, round 1 of 1

Status: finished

Model and effort: the ones the brief set (effort: high). The model's name is left out of the repository and given in the closing message. No helpers or sub-sessions.

Reviewed commit: cabe097ef against 780db35d6. Result: may land, yes. Blockers none, majors none, minors 5. Report: `.review/pxred1-r2.md`.

## What changed

- `.review/pxred1-r2.md` and this file. No code, no test, no other document. Changes on purpose were made in scratch copies outside the repository.

## Tests run

Local database stack; each run on a fresh database from all 175 migrations, unless it says otherwise.

    quarter 3/4, twice on each commit:            Tests  1 failed | 799 passed | 4 expected fail (804)   (all four; the red is a 30 s limit on a busy machine)
    places-stay, 10 times on each commit:         Tests  20 passed (20)   (all twenty)
    wiring2 alone, cabe097ef:                     Tests  26 passed (26)
    guest-pitch-ask, ids:                         Tests  2 failed | 21 passed (23)  ->  Tests  23 passed (23)
    guest-pitch-ask, 260 jobs:                    Tests  23 passed (23)             ->  Tests  23 passed (23)
    submissions, 260 jobs:                        Tests  1 failed | 16 passed (17)  ->  Tests  17 passed (17)
    pxblock-places, 260 jobs:                     Tests  2 failed | 66 passed (68)  ->  Tests  68 passed (68)
    parties, 260 jobs:                            Tests  1 failed | 33 passed (34)  ->  Tests  34 passed (34)
    pxl2-deleted-accounts, 260 jobs:              Tests  4 failed | 25 passed (29)  ->  Tests  4 failed | 25 passed (29)
    pxl2-deleted-accounts:                        Tests  29 passed (29)             ->  Tests  29 passed (29)
    submissions after it, same database:          Tests  1 failed | 16 passed (17)  ->  Tests  17 passed (17)

Left of the arrow: 780db35d6. Right: cabe097ef. The changes on purpose are in the report.

## Done when

1. Is a claim weaker: done. No for budget, diet, allergy, name, start area. The start's coordinates can not go red (new claim, minor 1).
2. `priority = 0`, the timer, the clean-up: done. No product fault hidden from the suite. The clean-up also takes another run's jobs of two kinds (minor 3).
3. Five files with 260 jobs, guest file with ids: done. Four files as wanted, save that the guest file is green on both with 260. The fifth, pxl2-deleted-accounts, is red on both (minor 2).
4. places-stay: done. The test, not the product; not new; smallest fix tried.
- Report pushed: yes. No test runs any more; the local stack is stopped and removed.

## Known limits

- The author's own red of places-stay was not kept, so that it had this cause is very likely, not proven. In the 24 unchanged runs here it did not come back.
- "About 1 run in 30" is worked out from two runs with more limit steps, not counted.
- This check put too much on the machine at first; that caused the limits that were passed.
- The repository's rules ask for a branch name without a vendor's name; the branch was assigned, so it was kept.

## What is left

- For the orchestrator: land pxred1, and take the four ready rows at the end of the report.
