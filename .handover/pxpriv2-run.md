# pxpriv2-run

Status: finished
Model and effort: model as set in the brief (its name is not written into pushed files); effort low.
Commit tested: eb7bf136d19b0e0587edfdf619469a9fefd3382c (origin/oracle/pxpriv2-land), in a separate detached checkout.

## What changed
Only this file. No code changed.

## Result
No red test.

## Set-up
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`
- Shared packages: `pnpm --filter './packages/*' run build`, exit 0. `pnpm turbo run build` did not start here ("Exec format error" when it spawned the package manager), so it was not used.
- Local database stack through `scripts/db-start.sh`, with all 171 migrations applied.

## Tests run, with count lines

SQL tests (supabase/tests), 4 side by side, each file on its own copy of the migrated database, pgTAP through psql:

    files=81 ok=6051 not_ok=0
    red_files=0

Concurrency check, on a copy:

    14 lines "ok", 0 "FAIL"
    All concurrency checks passed.

scripts/test/role-rights.test.mjs:

    # tests 4
    # pass 4
    # fail 0
    # skipped 0

apps/admin, unit and database projects (27 unit files, 13 database files):

    Test Files  40 passed (40)
    Tests  584 passed (584)

apps/api, on a fresh tonightly_api_test ("Built tonightly_api_test from 171 migrations."):

    Test Files  17 passed (17)
    Tests  279 passed (279)

Files: test/worker (3), test/admin/console-actions, test/submissions (3), test/contract/{takedown-everywhere, kept-photos, privacy, listings, editorial, album, venue-listing}, test/privacy/no-leak, test/parties/privacy, test/venue-listing-rules.

apps/api editorial module (its own config):

    Test Files  1 passed (1)
    Tests  6 passed (6)

services/agents, cost-map.test.ts and cost-map-check-script.test.ts:

    Test Files  2 passed (2)
    Tests  61 passed (61)

## First SQL attempt (set-up failure, no test ran)
The first attempt could not make the template copy because other stack services held connections to the source database. It reported 64 files with 0 ok and 0 not ok, and was cut off by the time limit. The other services were paused for the copy and started again. The counts above are from the full second run.

## Done when
- Every count line is in this file: yes.
- It is pushed: yes, with this commit.
- No test runs any more: yes; the local database stack is stopped.

## Known limits
- The concurrency script names its database inside the file. A copy of the script outside the repository was run, with only that name changed to the database copy.
- On this fresh machine `scripts/db-start.sh` stopped while handling a network that did not exist yet. The network was created by hand with the same localhost setting, then the script ran.
- The stack was started without imgproxy, mailpit, postgrest, postgres-meta, studio, edge-runtime, logflare, vector and supavisor.
- "Which api files" was read from the task's list of subjects. Not included: kept-out, place-photos, place-photo-list, takes photo tests and other module configs.
- Not run: apps/admin browser (e2e) tests, lint, typecheck, and everything else outside the task.

## Left to do
Nothing in this task.
