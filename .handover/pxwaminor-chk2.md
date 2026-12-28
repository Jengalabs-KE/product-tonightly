# pxwaminor-chk2: WhatsApp join fixes, check round 2

Status: finished
Run as: the model the brief names, effort high as briefed.
Reviewed: `c298d8972` against `a91b315b7`, on `origin/main` at `27ffd33b4` (looked up again at the end: not moved).
Verdict: may it land: yes. 0 blockers, 0 majors, 2 minors.

## What changed

Only two files on this branch: the report `.review/pxwaminor-r2.md` and this hand-over. No code changed.

## Tests run

```
services/whatsapp, all                        Test Files  30 passed (30)   Tests  910 passed (910)
apps/api WhatsApp, database, part 1 of 4      Test Files  3 passed (3)     Tests  38 passed (38)
apps/api WhatsApp, database, part 2 of 4      Test Files  3 passed (3)     Tests  22 passed (22)
apps/api WhatsApp, database, part 3 of 4      Test Files  3 passed (3)     Tests  31 passed (31)
apps/api WhatsApp, database, part 4 of 4      Test Files  3 passed (3)     Tests  30 passed (30)
apps/api WhatsApp, test-offline, with SQL     Test Files  6 passed (6)     Tests  53 passed (53)
apps/api joining and seats, part 1 of 4       Test Files  5 passed (5)     Tests  77 passed (77)
apps/api joining and seats, part 2 of 4       Test Files  4 passed (4)     Tests  78 passed (78)
apps/api joining and seats, part 3 of 4       Test Files  5 passed (5)     Tests  130 passed (130)
apps/api joining and seats, part 4 of 4       Test Files  5 passed (5)     Tests  120 passed (120)
services/agents, both cost-map files          Test Files  2 passed (2)     Tests  61 passed (61)
```

Type checks of `services/whatsapp`, `apps/api` and `services/agents`: clean. Lint of the changed folders: clean.
Also run, in throw-away copies: each repair taken out on its own (every one turned a new test red), 28 join cases
by JOIN and by "I'm in", and 90 rounds of two JOINs at once for the last seat.
Not run: the full repository suite, no CI.

## Done when

- The report is pushed: done, with this commit.
- No test runs any more: done; the local database was stopped and the copies of the code removed from git.

## Known limits

- Finding 5 of round 1 is half closed: the words are right, but the person is still saved as coming on a plan
  whose time is over. The app does the same. It is minor 1 in the report, with a fix that was tried.
- The first type check of `apps/api` failed because two shared packages were not built yet. After building them it
  was clean.

## Left

Two rows for docs/OPEN-ITEMS.md are ready in the report. Landing is for the orchestrator.
