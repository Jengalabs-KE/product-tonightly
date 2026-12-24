# pxeight-test2: what was run and what it gave

Date: 24 December 2026. Code tested: `1a38d57fb` (`mac/pxeight-fix1`), unchanged. Local database stack in a container, made-up data only.

**Result: nothing failed.** So no test was run again on `origin/main`.

## 1. apps/api: 9 files passed of 9, 106 tests passed, 0 failed, 0 skipped

| File | Passed | Failed |
| --- | --- | --- |
| `test/contract/wiring2.test.ts` (whole file) | 26 | 0 |
| `test/contract/album.test.ts` | 15 | 0 |
| `test/contract/kept-photos.test.ts` | 5 | 0 |
| `test/contract/privacy.test.ts` | 13 | 0 |
| `test/privacy/no-leak.test.ts` | 5 | 0 |
| `test/parties/privacy.test.ts` | 4 | 0 |
| `test/worker/worker.test.ts` | 28 | 0 |
| `test/worker/refresh-dirty-job.test.ts` | 2 | 0 |
| `test/worker/trending-job.test.ts` | 8 | 0 |

```
 Test Files  9 passed (9)
      Tests  106 passed (106)
```

The test database was built from 163 migrations.

## 2. Type checks

| Check | Command | Result |
| --- | --- | --- |
| Web (`apps/web`) | `pnpm run typecheck` | passed, 0 errors |
| Phone (`apps/mobile`) | `pnpm run typecheck` | passed, 0 errors |

## 3. Backup test

`bash infra/monitoring/test-backup.sh`: it ran here.

```
Result: 100 passed, 0 failed
```

No check was skipped.

## Setting up

- Shared packages built first with `pnpm --filter='./packages/*' run build`. `pnpm turbo run build` did not start here ("Exec format error").
- `scripts/db-start.sh` stopped on a machine with no database network yet. The network was created by hand with the same localhost setting, then the script ran. No file was changed.

## Not run

The full suite, lint, the Takes module tests, the web and phone tests, the website test and the database test files: the brief did not name them.
