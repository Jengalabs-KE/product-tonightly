# pladm2: the runs owed by round 2 finding 1 (Mac, 4 Dec 2026)

Tested: `oracle/pladm2-chk1-mac` at d45826a9 (includes fix3). All run with `TEST_DB_REUSE=1`.

| Run | Database | Result |
|---|---|---|
| claims db (`vitest -c test/claims/vitest.config.ts --project db`) | fresh `tonightly_pladm2fix1`, 44 migrations from the branch | 9 passed, 0 failed |
| `pnpm --filter @tonightly/admin test:db` | same | 99 passed, 0 failed |
| `playwright test -c e2e/claims.config.ts --trace off` | shared local `postgres` plus the pladm2_01 policy; admin dev server on 5186 | 4 passed, 0 failed |

Notes
- The fresh database was built with a temporary copy of `apps/api/scripts/test-db.sh` that skips the copied `CREATE POLICY` lines (the repo script fails on this Mac). No repo file changed.
- The browser run used the shared database, not a fresh one: it holds more migrations than this branch.
- Afterwards: demo rows removed, the policy and the local `admin.require_aal2` row taken out, the fresh database dropped, the sign-in containers stopped. Audit rows stay (append-only).
