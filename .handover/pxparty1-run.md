# pxparty1-run: test run of the joined commits before landing

Status: finished

Commit run: `55539472e5ebd3a674e478a415b59e7f06e2dfd6` (a separate checkout of exactly that commit).

## Counts

### Phone app (`apps/mobile`, `vitest run`, alone)

    Test Files  205 passed (205)
         Tests  3445 passed | 2 skipped (3447)

An earlier try does not count. The package build through turbo had failed (`unable to spawn child process: Exec format error`), so the run started without built packages: `Test Files  143 failed | 62 passed (205)`, `Tests  818 passed (818)`. The packages were then built with `pnpm --filter './packages/*' run build` (all done) and the whole app was run again. The counts above are that run.

### API (`apps/api`), whole suite in six parts (`vitest run --shard=i/6`), one after the other, each on a fresh database (171 migrations)

    part 1/6   Test Files  31 passed (31)   Tests  446 passed (446)
    part 2/6   Test Files  31 passed (31)   Tests  522 passed (522)
    part 3/6   Test Files  31 passed (31)   Tests  340 passed | 5 expected fail (345)
    part 4/6   Test Files  31 passed (31)   Tests  575 passed | 4 expected fail (579)
    part 5/6   Test Files  30 passed (30)   Tests  369 passed (369)
    part 6/6   Test Files  30 passed (30)   Tests  462 passed (462)
    total      184 files; 2714 passed, 9 expected fail, 0 failed

### `services/notify`

    tests (`vitest run`)                        Test Files  19 passed (19)   Tests  325 passed (325)
    database tests (`test:db`), fresh database  Test Files  11 passed (11)   Tests  173 passed (173)
    SQL checks (`test:sql`), fresh database     total 27 checks, 0 failed, 0 files with problems

### Contracts, web and cost map

    packages/contracts, all tests                         Test Files  30 passed (30)   Tests  379 passed (379)
    apps/web, app/(consumer)/me and app/(guest)/party     Test Files  19 passed (19)   Tests  198 passed (198)
    services/agents, the two cost-map test files          Test Files   2 passed (2)    Tests   61 passed (61)

### Types and lint (`pnpm run typecheck`, `pnpm run lint`)

    apps/mobile          typecheck exit 0   lint exit 0
    apps/api             typecheck exit 0   lint exit 0
    apps/web             typecheck exit 0   lint exit 0
    packages/contracts   typecheck exit 0   lint exit 0
    services/notify      typecheck exit 0   lint exit 0

## Red tests

None in the runs that count. No file was run a second time to check a red. The one run that does not count is described under the phone app.

## How it ran

- Model: the one set in the task brief (not named in this public file). Effort: low.
- One run at a time, nothing of mine beside it. 4 cores.
- Database: the repository's local stack, port bound to 127.0.0.1. Its network was made by hand with that setting, then `scripts/db-start.sh` was run. Stopped after the runs.

## What changed

Only this file. No code.

## Done when

- Every count line is in this file: yes.
- It is pushed: yes.
- No test runs any more: yes.

## Known limits

- Not run: anything outside the brief (other web tests, the first-screen check, other services and packages, the SQL tests under `supabase/tests`, browser and phone walks).
- The build command through turbo failed on this machine; the packages were built with `pnpm --filter` instead. Not looked into.
- The name of the branch this session was assigned does not follow the branch naming rule in `CLAUDE.md`. The brief says to push only there, so it was used. It needs a rename or care when landing.

## What is left

Nothing for this run. Landing is the orchestrator's.
