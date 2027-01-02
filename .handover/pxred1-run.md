# pxred1-run: test run of a joined commit before it lands

Status: finished

Run as: the model the brief asked for (not named here, by the no-naming rule), effort low.
Commit run: ea0b331bc694dc07cd10eb76af4e9be4a0e3c9b7, in a separate checkout of exactly that commit (`git rev-parse HEAD` the same at the end, `git status` clean).

**No test was red.** Nothing was compared with 780db35d6, because there was no red test to compare.

## What changed

Only this file. No code was changed or repaired.

## Tests run

Local database stack; 175 migrations, last 20261224091000.

### Build
Shared packages, services, apps/api and apps/admin: build rc=0 (`pnpm -r run build`, without web, mobile and site). services/agents built again: rc=0.

### SQL tests (supabase/tests, 87 files, four database copies side by side)
- `Files=22, Tests=2678` Result: PASS
- `Files=22, Tests=1160` Result: PASS
- `Files=22, Tests=1295` Result: PASS
- `Files=21, Tests=1141` Result: PASS

### apps/api test/ (four parts, each on a fresh database)
- 1/4: `Test Files  48 passed (48)`, `Tests  685 passed (685)`
- 2/4: `Test Files  48 passed (48)`, `Tests  655 passed | 5 expected fail (660)`
- 3/4: `Test Files  47 passed (47)`, `Tests  800 passed | 4 expected fail (804)`
- 4/4: `Test Files  47 passed (47)`, `Tests  664 passed (664)`

### apps/api module runs (own config)
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- ask: `Test Files  21 passed (21)`, `Tests  212 passed (212)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- takes: `Test Files  11 passed (11)`, `Tests  155 passed (155)`
- whatsapp: `Test Files  12 passed (12)`, `Tests  142 passed (142)`
- whatsapp offline, as is: `Test Files  5 passed | 1 skipped (6)`, `Tests  43 passed | 10 skipped (53)`
- whatsapp offline, with PEOPLE_TEST_PG_URL set to a throw-away database: `Test Files  6 passed (6)`, `Tests  53 passed (53)`

apps/api types: rc=0. Lint: rc=0.

### Other packages
- services/whatsapp: build rc=0, types rc=0, `Test Files  30 passed (30)`, `Tests  917 passed (917)`
- packages/ranking database tests (database reset with its fixtures): `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- apps/admin with a database: `Test Files  14 passed (14)`, `Tests  348 passed (348)`
- apps/admin claims, db project: `Test Files  1 passed (1)`, `Tests  13 passed (13)`
- apps/admin collections, db project: `Test Files  2 passed (2)`, `Tests  53 passed (53)`
- apps/admin types rc=0, lint rc=0, build rc=0
- services/agents whole (cost-map tests among them): `Test Files  63 passed (63)`, `Tests  3003 passed (3003)`; types, lint, build rc=0
- apps/site: `# tests 63`, `# pass 63`, `# fail 0`, `# skipped 0`; build rc=0

### Repeats (each run on a fresh database)
- parties/places-stay, 10 of 10: each `Tests  20 passed (20)`
- guests/guest-pitch-ask, 3 of 3: each `Tests  23 passed (23)`
- integration/pxl2-deleted-accounts, 3 of 3: each `Tests  29 passed (29)`

### Set-up faults on the way (mine or the machine's, not test results)
- `pnpm build` through turbo stopped with "Exec format error" before any build ran; the build was run with `pnpm -r`.
- `scripts/db-start.sh` failed on this machine when its network did not exist yet; the network was made by hand with the same option, then the script ran.
- First try at the database copies failed (the source had open sessions); connections to it were shut off while copying.
- First try at the repeats built only one database (my loop), so 15 runs found none; all 16 were built and run again.
- The third pxl2 run was cut off by my own time limit on the batch, with no result; it was run again on a fresh database (the result above).

## Test files

Tracked test files (`*.test.ts`, `.tsx`, `.mjs`, `.js`): 1142 before, 1142 at the end, same list, 0 missing on disk. SQL test files: 87.

## Done when

- Every count line is in this file: yes.
- Pushed: yes.
- No test still runs: yes; the local stack is stopped.

## Known limits

- Not run here, by the brief: apps/web, the phone app, admin tests without a database, ranking without a database, tests/unit. No CI.
- Pushed to the branch this session was assigned, whose name does not follow the repository's branch naming rule.

## What is left

- For the orchestrator: nothing from this run stands against landing ea0b331bc.
