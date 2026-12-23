# pwfix-dbtest: database test run

Result: **all database tests and both type checks passed. No test failed.** 23 Dec 2026.

## What was tested
| Ref | Commit |
| --- | --- |
| `origin/mac/pwfix-claims` (start) | `c86211411175a65379de95b8acdcdfb307670d87` |
| `origin/mac/pwfix-money` (merged locally) | `9d0eb7321a646f4c90730abd153a74de7d3d438c` |
| `origin/main` (merged locally) | `dfcf13d558949c4a5bbc53c42624fea6856f4dc2` |
| Local merge, not pushed | `ee4f9d816a8540b6e8142a5cf8be3002e0ad40ed` |

Both merges were clean. Database: the local Supabase stack on this machine, made-up data only.

## Count lines
| Run | Test files | Tests |
| --- | --- | --- |
| `apps/admin`: `pnpm run test:db` | `Test Files  9 passed (9)` | `Tests  242 passed (242)` |
| `apps/admin`: `vitest run -c test/claims/vitest.config.ts --project db` | `Test Files  1 passed (1)` | `Tests  13 passed (13)` |
| `apps/api`: `vitest run test/admin/console-actions.test.ts test/contract/listings.test.ts` | `Test Files  2 passed (2)` | `Tests  81 passed (81)` |
| `apps/api`: `vitest run --config src/modules/whatsapp/vitest.config.ts` | `Test Files  10 passed (10)` | `Tests  82 passed (82)` |

Type checks (`tsc --noEmit`): `apps/admin` exit 0, `apps/api` exit 0 (after building the shared packages).

## Database step `20261224060000_pwfix_claims_01_code_answer.sql`
| Check | Result |
| --- | --- |
| Full stack that already had it, run twice more | Exit 0 both times |
| Database built from the other 146 migrations | Built |
| Made-up claims added before the step: every method and the site channel, in every status, with the code cases (28 claims, 12 codes) | Added |
| Step applied to that database | Exit 0 |
| Run a second time there | Exit 0, same state |
| Claim and code rows before and after | Same count and checksum |
| Objects after the step | As the file defines them, one function form |
| Every claim tried with each decision input, rolled back | All as the file and `claims.db.test.ts` expect |

## Failures
No test failures. Two setup faults, neither caused by these branches:

1. `pnpm turbo run build` fails here: `ERROR  unable to spawn child process: Exec format error (os error 8)`.
   - Plain main (`dfcf13d55`): the same error.
   - Worked round with `pnpm --filter '...' run build`. Cause not looked into.
   - Before the shared packages were built, the `apps/api` type check failed with `TS2307: Cannot find module '@tonightly/huddle-engine'` (and `@tonightly/geo`). It passed after the build.
2. `scripts/db-start.sh` fails on a machine with no stack network: `Error response from daemon: network supabase_network_tonightly not found`.
   - The file is the same as on main. Not run a second time on a main checkout.
   - Cause: a failed `docker network inspect` still prints an empty line, so the script does not read the network as missing.
   - Worked round by creating the network first with the script's own option.

## Note for the merge session
`apps/admin/scripts/db-apply.sh` does not list `20261224060000`. After that script, run the step again (checked: that puts it right). Not a failure of any test run here.

## Not run
The full suite, unit tests, lint, browser tests and page walks.
