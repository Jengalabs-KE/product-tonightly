# pxwaoff2-run: test run of a joined commit before it lands

Status: finished

Run as: the model the brief asked for (not named here, by the no-naming rule), effort low.
Commit run: af1be4f4cb2f05ba5a1f072f9988074b668081fa, in a separate checkout of exactly that commit (`git rev-parse HEAD` the same at the end, `git status` clean).

**No test was red.** So nothing was compared with ea0b331bc for a red test. One run gave no result because my own time limit cut it off (see below).

## Founder said

(nothing)

## What changed

Only this file. No code was changed or repaired.

## Tests run

Local database stack; 175 migrations, last 20261224091000.

### Build
Shared packages, services, apps/api and apps/admin: build rc=0 (`pnpm -r run build`, without web, mobile and site).

### SQL tests (supabase/tests, 87 files, four database copies side by side)
- `Files=22, Tests=2678` Result: PASS
- `Files=22, Tests=1160` Result: PASS
- `Files=22, Tests=1295` Result: PASS
- `Files=21, Tests=1141` Result: PASS

### apps/api test/ (four parts side by side, each on a fresh database)
- 1/4: `Test Files  48 passed (48)`, `Tests  687 passed (687)`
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
- whatsapp: `Test Files  21 passed (21)`, `Tests  413 passed (413)` (894 s, run alone)
- whatsapp offline, as is: `Test Files  5 passed | 1 skipped (6)`, `Tests  43 passed | 10 skipped (53)`
- whatsapp offline, with PEOPLE_TEST_PG_URL set to a throw-away database: `Test Files  6 passed (6)`, `Tests  53 passed (53)`

apps/api types: rc=0. Lint: rc=0.

### Other packages
- services/whatsapp: build rc=0, types rc=0, `Test Files  32 passed (32)`, `Tests  954 passed (954)`
- packages/ranking database tests (database reset with its fixtures): `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- apps/admin with a database: `Test Files  14 passed (14)`, `Tests  348 passed (348)`
- apps/admin claims, db project: `Test Files  1 passed (1)`, `Tests  13 passed (13)`
- apps/admin collections, db project: `Test Files  2 passed (2)`, `Tests  53 passed (53)`
- apps/admin types rc=0, lint rc=0, build rc=0
- services/agents whole (cost-map tests among them): `Test Files  63 passed (63)`, `Tests  3003 passed (3003)`; types, lint, build rc=0
- apps/site: `# tests 63`, `# pass 63`, `# fail 0`, `# skipped 0`; build rc=0

### moved-open and random-order, other random starts (each run on a fresh database)
All between 15:16 and 15:22 Nairobi time (12:16 to 12:22 UTC), so outside the 21:00 to 09:00 window.
- moved-open, MOVED_SEED=4 and OWN_SEEDS=4-4: `Test Files  1 passed (1)`, `Tests  59 passed (59)`
- moved-open, 5: `Test Files  1 passed (1)`, `Tests  59 passed (59)`
- moved-open, 6: `Test Files  1 passed (1)`, `Tests  59 passed (59)`
- random-order, RANDOM_SEED=21: `Test Files  1 passed (1)`, `Tests  3 passed (3)`
- random-order, 22: `Test Files  1 passed (1)`, `Tests  3 passed (3)`
- random-order, 23: `Test Files  1 passed (1)`, `Tests  3 passed (3)`

The default starts of both files ran inside the whatsapp module run, about 12:00 to 12:15 UTC (15:00 to 15:15 Nairobi).

### Set-up faults on the way (mine or the machine's, not test results)
- The database network was made by hand with the script's own option before `scripts/db-start.sh` ran.
- The SQL copies were made with connections to the source shut off while copying, and run with the test runner image directly.
- The first whatsapp module run was cut off by my own 560 s limit (`rc=124`, no count, no failure printed). It ran again alone on a fresh database: the result above.

## Test files

Tracked test files (`*.test.ts`, `.tsx`, `.mjs`, `.js`): 1153 before, 1153 at the end, same list, 0 missing on disk. SQL test files: 87.

## Done when

- Every count line is in this file: yes.
- Pushed: yes.
- No test still runs: yes; the local stack is stopped.

## Known limits

- Not run here, by the brief: apps/web, the phone app, admin tests without a database, ranking without a database, tests/unit. No CI.
- Pushed to the branch this session was assigned, whose name does not follow the repository's branch naming rule.

## What is left

- For the orchestrator: nothing from this run stands against landing af1be4f4c.
