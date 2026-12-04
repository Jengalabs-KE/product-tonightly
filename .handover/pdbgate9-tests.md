# pdbgate9-tests: one full database pass on main e5260c04

Status: started
Model: opus (Opus 5.5), effort high
Branch: oracle/pdbgate9-tests-a1 (folder ~/Work/state/wt/pdbgate9-tests-a1)
Started: 4 Dec 2026, 11:18 EAT

Push: not done. The session header says "Commit there; never push"; the brief says a header that forbids push wins
for this step. All work is committed only; the orchestrator reads the folder.

## Set-up

- Step 1: origin main is still e5260c04 (fetched 11:19 EAT). `git diff --name-only e5260c04...HEAD` lists only this
  hand-over. None of the six database names existed before the build. pnpm 12.23.0, container supabase_db_tonightly.
- Step 2: `pnpm install --frozen-lockfile` linked 1192 packages and ended with the known `ERR_PNPM_IGNORED_BUILDS`
  (esbuild, sharp). `pnpm --filter "@tonightly/{api,admin,notify,ranking,agents}^..." build` built geo, fixtures and
  huddle-engine.

## Results

| step | command (database) | result | counts | first failures | start (EAT) |
|---|---|---|---|---|---|
| 3 | `TEST_DB_NAME=<name> bash apps/api/scripts/test-db.sh` for pdbgate9_tap, pdbgate9_api, pdbgate9_ask, pdbgate9_admin | pass | 4 databases, 59 migrations each (expected 59): `Built pdbgate9_tap from 59 migrations.` `Built pdbgate9_api from 59 migrations.` `Built pdbgate9_ask from 59 migrations.` `Built pdbgate9_admin from 59 migrations.` | none | 11:21 |
| 4 | `node_modules/.bin/supabase test db --remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate9_tap` | pass | `Target: custom Postgres (127.0.0.1:54422)`; `Files=27, Tests=3038`, `All tests successful.` `Result: PASS` (gate 8: 27 files, 3038) | none (one harmless NOTICE in 005: `b27_purge_touched` already exists) | 11:22 |
| 5a | in apps/api: `TEST_DB_NAME=pdbgate9_api TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate9_api TEST_DB_REUSE=1 npx vitest run` | pass | `Test Files 49 passed (49)`, `Tests 524 passed \| 15 expected fail (539)`, 0 failed, 0 skipped, 269.65 s (gate 8: 49 files, 539) | none; plans-lifecycle, wiring2 and approvals-standing all green; hour 11 EAT | 11:20:19 |
| 5b | same command as 5a, same database pdbgate9_api, no rebuild or clean-up after 5a | pass | `Test Files 49 passed (49)`, `Tests 524 passed \| 15 expected fail (539)`, 0 failed, 0 skipped, 287.10 s | none; plans-lifecycle and wiring2 green on the reused database (the pltord order faults are gone); approvals-standing green; hour 11 EAT | 11:24:58 |
| 5c | in apps/api: `TEST_DB_NAME=pdbgate9_ask TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate9_ask TEST_DB_REUSE=1 npx vitest run --config src/modules/ask/vitest.config.ts --reporter=verbose` | pass | `Test Files 5 passed (5)`, `Tests 59 passed (59)`, 0 failed, 0 skipped, 19.49 s. Files: ask, level1, level1-route, **catalog-search.test.ts (4 tests, all pass)**, **tilly-unknown-hours.test.ts (7 tests, all pass)** — both plplace files seen run | none (not compared: gate 8 did not run this config) | 11:29:52 |
| 6 | in apps/admin: `ADMIN_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate9_admin npx vitest run --project db` | pass | `Test Files 5 passed (5)`, `Tests 110 passed (110)`, 0 failed, 0 skipped, 6.29 s (gate 8: 5 files, 110) | none | 11:30:21 |
| 7 | in services/notify: `NOTIFY_DB_NAME=tonightly_b24_pdbgate9 NOTIFY_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b24_pdbgate9 pnpm test:db` | pass | `Built tonightly_b24_pdbgate9 from 59 migrations.`; `Test Files 6 passed (6)`, `Tests 86 passed (86)`, 0 failed, 0 skipped, 38.30 s (gate 8: 6 files, 86) | none | 11:30:37 |
| 8 | `RANKING_DB_NAME=tonightly_b25_pdbgate9 bash packages/ranking/scripts/db-create.sh --fresh`, then in packages/ranking `RANKING_DB_NAME=tonightly_b25_pdbgate9 RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_pdbgate9 pnpm test:db` | pass | db-create applied all 59 migrations (`database tonightly_b25_pdbgate9 is up to date`); `Test Files 7 passed (7)`, `Tests 119 passed (119)`, 0 failed, 0 skipped, 64.38 s; the 7 files are all of test/db, affinity.test.ts included (gate 8: 7 files, 119) | none | 11:31:35 |
| 9 | in services/agents: `npx vitest run` (default vitest.config.ts; no live or bake-off config, no paid call) | pass | `Test Files 23 passed (23)`, `Tests 1708 passed (1708)`, 0 failed, 0 skipped, 5.03 s (gate 8: 23 files, 1708) | none | 11:32:50 |

## Founder said

nothing
