Status: finished
Model and effort I ran as: Sonnet (claude-sonnet-5-5), medium
What I did: the admin db harness now applies the ps30 advisory migration after ps2011.
The rights test lists the three good-for functions the service key may call. Ran the brief's checks on my own database, then dropped it.
Files changed: apps/admin/test/db/harness.ts, apps/admin/test/db/rights.test.ts, .handover/ps30rs-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile`: packages added (1192); exit 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), which the brief allows.
- `pnpm --filter @tonightly/fixtures run build`: pass.
- `env TEST_DB_NAME=ps30rs_api bash apps/api/scripts/test-db.sh`: pass, "Built ps30rs_api from 70 migrations."
- `vitest run --project db test/db/rights.test.ts` on ps30rs_api: pass, "Test Files 1 passed (1) / Tests 35 passed (35)".
- `pnpm --filter @tonightly/admin run typecheck`: pass.
- `eslint test/db/rights.test.ts test/db/harness.ts`: pass (no output).
- `drop database if exists ps30rs_api with (force)`: pass, "DROP DATABASE".
Self-check against the brief:
- Db.open() applies the ps30 migration after ps2011: yes, the loop follows the ps2011 loop in harness.ts (commit bc7d491c); command 4 passed.
- advisory.raise and advisory.lift role-gate cases pass: yes, all 35 tests in the file passed.
- Re-applying the migration raises no error: yes, command 3 had applied it and the harness applied it again in command 4.
- "App roles can call no admin function" passes with the three good-for functions: yes, part of the 35.
- Typecheck and lint pass: yes.
- Database dropped: yes, command 7 succeeded.
- Hand-over says finished and is committed: yes, this commit.
Known limits: the test ran only on a database that already had the ps30 migration. I did not run it on a database without it, so loading it onto an older stack is not shown by a test.
What is left or risky: apps/admin/scripts/db-apply.sh still does not apply the ps30 file (outside this part).

## Founder said
nothing
