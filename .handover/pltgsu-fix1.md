Status: finished
Model and effort I ran as: sonnet, medium
What I did: Put the setup decision in a pure function `decideSetup(env, exists)` (reuse | build | refuse) and made `global-setup.ts` check, through the same container, whether the database exists. An existing database with no flag now stops the run before anything is dropped, with a message naming both choices.
Added `global-setup.test.ts` (8 tests, written first and seen to fail) and a README paragraph on the three flags.
Files changed: apps/api/test/global-setup.ts, apps/api/test/global-setup.test.ts (new), apps/api/README.md, .handover/pltgsu-fix1.md. No migration.
Wiring files touched: apps/api/test/global-setup.ts
Tests run and result:
- `TEST_DB_REUSE=1 TEST_DATABASE_URL=... pnpm --filter @tonightly/api exec vitest run test/global-setup.test.ts`: pass. "Test Files 1 passed (1)", "Tests 8 passed (8)".
- `pnpm --filter @tonightly/api typecheck`: fails with 109 errors, none in my files (grep for global-setup finds nothing). The ones seen are in `services/notify/src/service.ts` (implicit any); likely missing deps or generated types in this cloud box. Not checked against main.
- Not run: the end-to-end path (existing database refused, no Docker here).
Self-check against the brief:
- Exists, no flag: refuses, names both choices, nothing dropped. Rows "refuses when the database exists" and "names the database and both choices" test it. The refusal throws before the script runs.
- REUSE, FROM_TEMPLATE, REBUILD each have a test row. REUSE wins over REBUILD (own row).
- A database that does not exist builds with no flag, including a custom TEST_DB_NAME (row).
- README paragraph under the Tests heading explains the three flags.
- `test-db.sh` and the vitest configs are untouched (git diff shows only the files above).
Known limits:
- The existence check runs `docker exec <container> psql -X -tA -U supabase_admin -d postgres`. The brief says "against postgres"; I used the same admin user as the script. If docker or the container is unavailable, it falls through to the script as before.
- The typecheck failure above is not resolved.
What is left or risky: A server check should run one test file without any flag against a scratch database name (and one with an existing scratch database) to see the refusal for real.

## Founder said
nothing
