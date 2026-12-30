# pxparty1-run: test run of the joined commits before landing

Status: running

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
