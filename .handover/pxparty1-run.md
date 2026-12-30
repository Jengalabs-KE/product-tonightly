# pxparty1-run: test run of the joined commits before landing

Status: running

Commit run: `55539472e5ebd3a674e478a415b59e7f06e2dfd6` (a separate checkout of exactly that commit).

## Counts

### Phone app (`apps/mobile`, `vitest run`, alone)

    Test Files  205 passed (205)
         Tests  3445 passed | 2 skipped (3447)

An earlier try does not count. The package build through turbo had failed (`unable to spawn child process: Exec format error`), so the run started without built packages: `Test Files  143 failed | 62 passed (205)`, `Tests  818 passed (818)`. The packages were then built with `pnpm --filter './packages/*' run build` (all done) and the whole app was run again. The counts above are that run.
