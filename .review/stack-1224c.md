# Review: stack-1224c (short test run, report only)

Commit tested: `4b04a107c6195bf5040c4488379f4c658139f916` (`origin/oracle/stack-1224c`, exactly).

## Counts
| Run | Result |
|---|---|
| Step `20261224060000`, applied twice in a row | run 1 exit 0; run 2 exit 0 |
| `apps/admin` `test:db` | Test Files 9 passed (9); Tests 242 passed (242) |
| Claims, `--project db` (`claims.db.test.ts`) | Test Files 1 passed (1); Tests 13 passed (13) |
| Claims, `--project unit` (`claims.test.tsx`) | Test Files 1 passed (1); Tests 45 passed (45) |
| `apps/api` `test/admin/console-actions`, `test/contract/listings` | Test Files 2 passed (2); Tests 81 passed (81) |
| `apps/api` `test/admin/route`, `test/admin/parity` (use the changed `samples.ts`) | Test Files 2 passed (2); Tests 67 passed (67) |
| `apps/admin` unit: `contract`, `trending`, `editorial-contract`, `categories`, `advisory`, `quality` (import the changed contract) | Test Files 6 passed (6); Tests 63 passed (63) |
| WhatsApp module, `vitest.config.ts` | Test Files 10 passed (10); Tests 82 passed (82) |
| WhatsApp module, `test-offline/vitest.config.ts` (with a scratch database) | Test Files 5 passed (5); Tests 37 passed (37) |
| Type check `apps/admin` | exit 0 |
| Type check `apps/api` | exit 0 |
| `apps/admin/scripts/db-apply.sh`, once, right after `supabase db reset` | exit 0; "b21 migrations applied to the shared local database." |
| Web first-screen check | "First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.0 KB." |

## Failures
No test, type check or check failed, so nothing was re-run on plain main.

Set-up problems met on this machine (not failures of the commit):
- `pnpm db:start` stopped with "network supabase_network_tonightly not found" when the network did not exist yet. Creating the network by hand, bound to 127.0.0.1, fixed it. `scripts/db-start.sh` is the same as on main.
- `turbo run typecheck` stopped with "Exec format error (os error 8)". The packages were built and checked with `pnpm --filter` instead.
- The first web check stopped on "Can't resolve '@tonightly/ui-web/v2.css'" because the web app's packages were not built. It passed after building them.

## Verdict: PASS
