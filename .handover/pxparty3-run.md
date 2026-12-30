# pxparty3-run

Status: finished

Ran as: the model the brief names, effort low.
Commit tested: `16cf127c389b7ede15ef29900df6ef90dd290707` (a detached checkout of exactly that commit; `git status` clean after the runs).
Result: every run below passed. No red test, so no file was run again.

## What changed
Only this hand-over file. No code was changed.

## Set-up
- `pnpm install --frozen-lockfile`, then `pnpm -r --filter='./packages/*' run build`: exit 0.
  (`pnpm turbo run build` did not start here: "Exec format error" when it spawned the package manager.)
- Local database: `scripts/db-start.sh` with only the database container (the same services left out as in the repository's check workflow). The Docker network was created by hand with the same localhost bind, because the script failed to create it here.
- All steps of `supabase/migrations` applied, last one `20261224090700_pxsearch1_01_filters_before_cut.sql`.
- Each API part had its own fresh database: "Built tonightly_api_p1..p4 from 172 migrations."

## Test files, before and after (identical)
```
apps/api/test 188
module:ask 20
module:takes 11
module:seen 2
module:whatsapp/test 12
module:freshness 2
module:editorial 1
module:advisory 3
module:consents 1
module:whatsapp/test-offline 6
all api src test files 58
supabase/tests 82
contracts 30
notify-unit 30
notify-db-in-that 11
notify-sql 1
site 5
agents-costmap 2
```
The 9 module configs cover all 58 files under apps/api/src. Notify: 30 files = 19 unit + 11 database.

## Count lines

apps/api test/, four parts side by side (`vitest run --shard=i/4`), each exit 0:
```
part 1  Test Files  47 passed (47)   Tests  662 passed (662)                    Duration 410.20s
part 2  Test Files  47 passed (47)   Tests  633 passed | 5 expected fail (638)  Duration 369.96s
part 3  Test Files  47 passed (47)   Tests  815 passed | 4 expected fail (819)  Duration 552.70s
part 4  Test Files  47 passed (47)   Tests  653 passed (653)                    Duration 509.57s
```
Sum: 188 files; 2772 tests: 2763 passed, 9 expected fail, 0 failed.

apps/api module runs, each with its own config, each exit 0:
```
ask                    Test Files  20 passed (20)   Tests  202 passed (202)
takes                  Test Files  11 passed (11)   Tests  155 passed (155)
seen                   Test Files   2 passed (2)    Tests   20 passed (20)
whatsapp               Test Files  12 passed (12)   Tests  142 passed (142)
freshness              Test Files   2 passed (2)    Tests   20 passed (20)
editorial              Test Files   1 passed (1)    Tests    6 passed (6)
advisory               Test Files   3 passed (3)    Tests   39 passed (39)
consents               Test Files   1 passed (1)    Tests   31 passed (31)
whatsapp/test-offline  Test Files   6 passed (6)    Tests   53 passed (53)
```

supabase/tests (`supabase test db`):
```
All tests successful.
Files=82, Tests=6092
Result: PASS
```

Others, each exit 0:
```
packages/contracts          Test Files  30 passed (30)   Tests  379 passed (379)
services/notify unit        Test Files  19 passed (19)   Tests  325 passed (325)
services/notify database    Test Files  11 passed (11)   Tests  173 passed (173)
services/notify SQL         total 27 checks, 0 failed, 0 files with problems
apps/site build             0 errors, 0 warnings, 0 hints; 15 page(s) built
apps/site tests             tests 63, pass 63, fail 0, skipped 0, todo 0
apps/api typecheck          exit 0, no output lines with errors
apps/api lint               exit 0, no output lines with errors
services/agents cost-map    Test Files  2 passed (2)     Tests  61 passed (61)
```

## Done when
- Every count line is in this file: yes.
- It is pushed: yes (the commit that carries this text).
- No test runs any more: yes (no test process; database stopped; no container running).

## Known limits
- Database container only; the other local database services were not started.
- supabase/tests ran on the main local database (all migrations plus the seed file).
- `whatsapp/test-offline` was given an empty scratch database for its real-SQL checks.
- The 9 "expected fail" tests are marked so in the code; they were not looked into.
- Website end-to-end runs and the phone app are run elsewhere, as the brief says.
- The push went to the branch this session was assigned; its name does not follow the repository's `cloud/` naming rule.

## Left
Nothing for this session. Landing is the orchestrator's.
