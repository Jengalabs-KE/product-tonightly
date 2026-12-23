# pxcons2-dbtest: test run before landing

Result: **pass. Every named test, type check and lint passed. No failures.** Report only; no product code changed.

| What | Commit |
|---|---|
| Branch tested (`origin/oracle/pxcons2`) | `b4a3149e464a70700674b48633e606380803e9ea` |
| `origin/main` merged in (local only, not pushed) | `d08d1609e0298b3e3543b38c27e729cd0da6e651` |

The merge had no conflicts. `origin/main` was still at that commit when the run ended.

## Database step (run first)

Local stack in Docker (`pnpm db:start`): all migrations of the merged tree applied, including `20261224020700_pxcons2_01_consent_order.sql`. A test database built by `apps/api/scripts/test-db.sh` also built: 149 migrations (branch alone 146, `main` alone 148).

## Count lines

API:

| Run | Count lines |
|---|---|
| `consent-latest` and `consent-cleanup` | `Test Files  2 passed (2)` `Tests  12 passed (12)` |
| WhatsApp module, all | `Test Files  10 passed (10)` `Tests  88 passed (88)` |
| `consent-race` alone (also in the line above) | `Test Files  1 passed (1)` `Tests  13 passed (13)` |
| `modules/consents/test/switch` | `Test Files  1 passed (1)` `Tests  31 passed (31)` |

Notifications, database tests: `Test Files  8 passed (8)` `Tests  116 passed (116)`

Database tests, on the local stack with `supabase test db` (same counts on a `test-db.sh` database):

| File | Count line | Branch alone | `main` alone |
|---|---|---|---|
| `001_coverage` | `Files=1, Tests=1909` `Result: PASS` | 1909 ok | 1909 ok |
| `b22_whatsapp` | `Files=1, Tests=111` `Result: PASS` | 111 ok | 111 ok |
| `b32_warehouse` | `Files=1, Tests=87` `Result: PASS` | 87 ok | 87 ok |
| `pex_affinity` | `Files=1, Tests=150` `Result: PASS` | 150 ok | 149 ok |

Web, `me/privacy` and `consumer/test/consents`: `Test Files  4 passed (4)` `Tests  15 passed (15)`

Phone, `features/settings` and `features/me`: `Test Files  6 passed (6)` `Tests  157 passed (157)`

Type check and lint: exit 0 for `api`, `mobile`, `web`, `notify` and the WhatsApp service.

## Failures

None in the branch, so there was nothing to check on plain `main`.

## Things to know (not failures of this branch)

1. **The database counts differ from the branch's own hand-over** (`.handover/pxcons2-p1.md` says 1915, 118, 96 and 162). The files all use `no_plan()`. The branch alone gives the same counts as the merged tree, so the merge is not the cause. No check failed or was skipped. I did not find out why the earlier numbers are higher.
2. **`apps/api/src/modules/consents/test/switch.test.ts` is not picked up by the API's `test` script.** Its config includes only `test/**`, the same on `main`. I ran it with a temporary config that I removed afterwards.
3. **`scripts/db-start.sh` stopped on this machine's Docker (29.10.1)** when its network did not exist yet: `Error response from daemon: network supabase_network_tonightly not found`. The script is the same on `main`. I created the network by hand with the same localhost bind, and the script then passed.
4. `pnpm turbo run build` could not start its build here (`Exec format error`). I built the needed packages with `pnpm --filter ... run build` instead.

## Not run

The full suite, the WhatsApp service tests, and the clean-up command itself (only its tests).
