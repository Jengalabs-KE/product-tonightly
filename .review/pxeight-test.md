# pxeight-test: test run

Ran on `origin/mac/pxeight-fix1` at `5d8be06a27e0bb0cef88912b86a48a61b9b8acda`, checked out as it is. No code and no test was changed.
Shared packages were built first. Databases were local, with made-up data.

| Run | Test files | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| API: `contract/wiring2`, `contract/album`, `contract/kept-photos`, `contract/privacy`, `privacy/`, `worker/`, `contract/place-photos`, `contract/takedown-everywhere`, `contract/fix1-read-links`, `fix1-wire`, `submissions/` | 15 | 187 | 0 | 0 |
| API: Takes module (`src/modules/takes/vitest.config.ts`, social included) | 11 | 154 | 0 | 0 |
| API type check | | clean | | |
| Web: all tests | 222 | 2906 | 0 | 0 |
| Web: first-screen check (part of `pnpm test`) | | 67 measured, 0 over 300.0 KB | | |
| Web type check | | clean | | |
| Phone: all tests | 163 | 2507 | 0 | 2 |
| Phone: `src/features/takes` alone (already in the line above) | 5 | 57 | 0 | 0 |
| Phone type check | | clean | | |
| Website: all tests, `app-privacy.test.ts` included | 4 | 38 | 0 | 0 |
| `infra/monitoring/test-backup.sh` | | 100 checks | 0 | 0 |

## Failing tests

None. So nothing had to be compared with `origin/main`.
