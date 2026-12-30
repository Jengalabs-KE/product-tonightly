# pxparty3-chk2: check of the party places repair, round 2 of 2

Status: finished

Ran as: the model set in the brief, effort high. No helpers were used.

Reviewed: 513256350. The report is `.review/pxparty3-r2.md`.

Result: 0 blockers, 2 majors, 3 minors. May it land: **yes**. The two majors are older than this change, and main has both. Both must be fixed before parties are switched on.

## What changed

Two files: the report and this hand-over. No code.

## Tests run

API, `test/parties`:

    Test Files  6 passed (6)
          Tests  99 passed (99)

API, privacy and blocks:

    Test Files  4 passed (4)
          Tests  106 passed (106)

Web, party, delete and privacy pages:

    Test Files  17 passed (17)
          Tests  200 passed (200)

Web, terms:

    Test Files  13 passed (13)
          Tests  161 passed (161)

Phone, party and delete words:

    Test Files  7 passed (7)
          Tests  94 passed (94)

Shared package:

    Test Files  30 passed (30)
          Tests  379 passed (379)

Notices, without a database:

    Test Files  19 passed (19)
          Tests  325 passed (325)

Website, `tests/app-privacy.test.ts`: `tests 30`, `pass 30`, `fail 0`.

Own checks, thrown away afterwards: 430 random orders (nobody let in past the places), and 10 cases one by one.

Red without their change: API `Tests  12 failed | 8 passed (20)`, web `Tests  5 failed | 160 passed (165)`, phone `Tests  1 failed | 2 passed (3)`.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The test database is stopped and the copies are gone.

## Known limits

- See "Not checked" in the report.
- Two findings are about privacy. Because the repository is public, their detail is only in the closing message of this session.
- The branch this session was assigned does not follow the repository's naming rule. It was used as assigned.

## What is left

- Landing, by the orchestrator, and the five rows for `docs/OPEN-ITEMS.md` at the end of the report.
