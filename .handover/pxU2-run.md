# pxU2-run: test run of the joined commit

Status: finished

Ran on: `b3304e3ec41a849614e63e2b504827e9cf0322f9`, detached checkout, tree clean at the end. No code changed.
Model: the one set in the task brief (not named in this public file). Effort: low.
Date of run: 2 January 2027 (container clock).

## Short answer

Every run listed below is green. No red test, so nothing was rerun or compared with `af1be4f4c`.

## How it ran

- 4 cores. Install with the lockfile, then the build of every package under `packages/` and `services/` (all Done).
- Local database stack, database service only, local ports only. Fresh: 175 of 175 migration files, last `20261224091000`.
- Two set-up workarounds, no file changed: the build ran with `pnpm --filter ... run build` (the build runner could not start the package manager here), and the database network was created by hand before `scripts/db-start.sh` (the script could not create it here).
- Logs stayed in the session's scratch folder and are not in the repository.

## 1. SQL tests (`supabase/tests`, 4 copies side by side)

```
part 1   Files=22, Tests=2678   All tests successful.  Result: PASS
part 2   Files=22, Tests=1160   All tests successful.  Result: PASS
part 3   Files=22, Tests=1295   All tests successful.  Result: PASS
part 4   Files=21, Tests=1141   All tests successful.  Result: PASS
total    87 files, 6274 tests
```

## 2. API

`apps/api/test/`, 4 parts side by side, each on its own database built from the 175 migrations:

```
part 1/4   Test Files  48 passed (48)   Tests  687 passed (687)
part 2/4   Test Files  48 passed (48)   Tests  655 passed | 5 expected fail (660)
part 3/4   Test Files  47 passed (47)   Tests  800 passed | 4 expected fail (804)
part 4/4   Test Files  47 passed (47)   Tests  664 passed (664)
total      190 files; 2806 passed, 9 expected fail, 0 failed
```

Module runs, each with its own config:

```
ask          Test Files  21 passed (21)   Tests  212 passed (212)
takes        Test Files  11 passed (11)   Tests  155 passed (155)
seen         Test Files   2 passed (2)    Tests   20 passed (20)
freshness    Test Files   2 passed (2)    Tests   20 passed (20)
editorial    Test Files   1 passed (1)    Tests    6 passed (6)
advisory     Test Files   3 passed (3)    Tests   39 passed (39)
consents     Test Files   1 passed (1)    Tests   31 passed (31)
offline      Test Files   6 passed (6)    Tests   53 passed (53)   (with PEOPLE_TEST_PG_URL on an empty scratch database)
whatsapp     Test Files  21 passed (21)   Tests  413 passed (413)
```

Types (`tsc --noEmit`): exit 0. Lint (`eslint .`): exit 0.

The first try of the `whatsapp` module run was cut off by a 9-minute limit that this session had set on it (exit 124, no count line, no failure printed). The line above is the full second run, with no limit (1192 s).

## 3. Other packages

```
services/whatsapp       build exit 0; types exit 0;  Test Files 32 passed (32)   Tests 954 passed (954)
packages/ranking db     Test Files 11 passed (11)    Tests 143 passed (143)
packages/ranking SQL    total 299 checks, 0 failed, 0 files with problems
apps/admin db           Test Files 14 passed (14)    Tests 348 passed (348)
apps/admin db claims    Test Files  1 passed (1)     Tests  13 passed (13)
apps/admin db collect.  Test Files  2 passed (2)     Tests  53 passed (53)
apps/admin              types exit 0; lint exit 0; build exit 0
services/agents         Test Files 63 passed (63)    Tests 3003 passed (3003)   (cost-map tests among them)
services/agents ask50   Test Files  1 passed (1)     Tests   1 passed (1)
apps/site               build exit 0 (59 files, 0 errors, 0 warnings);  tests 63, pass 63, fail 0, skipped 0
```

## 4. Extra random starts (each run on a fresh database)

Times are the start, Nairobi time. All are outside 21:00 to 09:00.

```
random-order  RANDOM_SEED=21               16:38    Test Files 1 passed (1)   Tests 3 passed (3)
random-order  RANDOM_SEED=34               16:39    Test Files 1 passed (1)   Tests 3 passed (3)
random-order  RANDOM_SEED=55               16:40    Test Files 1 passed (1)   Tests 3 passed (3)
moved-open    MOVED_SEEDS and OWN_SEEDS=4  16:41    Test Files 1 passed (1)   Tests 59 passed (59)
moved-open    MOVED_SEEDS and OWN_SEEDS=5  16:42    Test Files 1 passed (1)   Tests 59 passed (59)
moved-open    MOVED_SEEDS and OWN_SEEDS=6  16:44    Test Files 1 passed (1)   Tests 59 passed (59)
```

The whole `whatsapp` module run (default starts) began at 16:17 Nairobi time. WhatsApp stayed off; no message went anywhere.

## 5. Test file count

Tracked test files, web and phone app included: 1282 before, 1282 after, identical list. All still present.

## Done when

- Every count line is in this file: yes.
- Pushed: yes, with this commit.
- No test runs any more: yes; the database stack and the container service this session started are stopped.

## Known limits

- Not run here, as the brief says: web app, phone app, admin tests without a database, ranking tests without a database, `tests/unit`.
- Not run here because the brief does not list them: own test suites of `services/notify`, `services/payments`, `services/trust`, other packages' tests, and the browser (e2e) tests.
- The assigned branch's name does not follow the repository's branch-name rule; the brief and session allow pushing only to it.

## What is left

Nothing for this run. Landing is the orchestrator's.
