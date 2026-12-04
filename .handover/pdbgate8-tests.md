# Hand-over: pdbgate8-tests (attempt 1)

Status: started
Model: Opus 5.5 (opus), effort high
Branch: oracle/pdbgate8-tests-a1, tree = main e2405b92 plus this hand-over and the report.
Started: 4 Dec 2026, 09:38 EAT.

Push: this session's header says "never push (the orchestrator reads your folder)", so every commit stays local.

## Results

| step | command (database) | result | counts | first failures | start (EAT) |
|---|---|---|---|---|---|
| 3 | `TEST_DB_NAME=<db> bash apps/api/scripts/test-db.sh` (pdbgate8_tap, pdbgate8_api, pdbgate8_admin) | pass | 3 of 3 built; "Built pdbgate8_tap from 59 migrations." "Built pdbgate8_api from 59 migrations." "Built pdbgate8_admin from 59 migrations." | none | 09:39 |
| 4 | `node_modules/.bin/supabase test db --remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate8_tap` | pass | Files=27, Tests=3038, all ok, 0 skipped; "Target: custom Postgres (127.0.0.1:54422)"; 27 rollbacks in pdbgate8_tap in pg_stat_database | none | 09:40 |
| 5 | `TEST_DB_NAME=pdbgate8_api TEST_DATABASE_URL=.../pdbgate8_api TEST_DB_REUSE=1 npx vitest run` in apps/api (test/scenarios included) | pass | files 49 passed (49), 0 failed; tests 524 passed, 15 expected fail (539), 0 failed, 0 skipped; 310.4 s. pdbgate8_api took 39,311 commits and 526 rollbacks in pg_stat_database. Ran 09:40:52 to about 09:46 EAT (hour 09 for approvals-standing.test.ts) | none | 09:40 |
| 6 | `ADMIN_TEST_DB_URL=.../pdbgate8_admin vitest run --project db` in apps/admin | pass | files 5 passed (5); tests 110 passed (110), 0 failed, 0 skipped; 7.0 s; 5 rollbacks in pdbgate8_admin | none | 09:41 |
| 7 | `NOTIFY_DB_NAME=tonightly_b24_pdbgate8 NOTIFY_DB_URL=.../tonightly_b24_pdbgate8 pnpm test:db` in services/notify | pass | "Built tonightly_b24_pdbgate8 from 59 migrations."; files 6 passed (6); tests 86 passed (86), 0 failed, 0 skipped; 37.6 s | none | 09:41 |
| 8 | `RANKING_DB_NAME=tonightly_b25_pdbgate8 bash packages/ranking/scripts/db-create.sh --fresh`, then `RANKING_DB_URL=.../tonightly_b25_pdbgate8 pnpm test:db` in packages/ranking | pass | db-create applied all 59 migrations ("database tonightly_b25_pdbgate8 is up to date"); files 7 passed (7, affinity.test.ts included); tests 119 passed (119), 0 failed, 0 skipped; 68.4 s | none | 09:42 |
| 9 | `vitest run --config vitest.config.ts` in services/agents (no live or bake-off config) | pass | files 23 passed (23); tests 1708 passed (1708), 0 failed, 0 skipped; 6.7 s | none | 09:43 |
| 10a | `GUEST_E2E_PORT=5186 GUEST_E2E_API_PORT=5185 GUEST_E2E_REAL_PORT=5182 npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off` in apps/web (no database) | pass | 44 passed (44; 22 tests x phone-390 and desktop-1440; files guest-real.spec.ts, guest-v2.spec.ts), 0 failed, 0 skipped; 32.5 s. Ports moved because 5187 and 5188 were held by another session's servers (the config would have reused them); 5186 was free. Playwright's own Chromium rev 1255, no PW_CHROMIUM | none | 09:45 |
| 10b | `GUEST_REAL_DB_URL=.../pdbgate8_guest npx playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts" --trace off` in apps/web (ports 5183, 5184, both free) | pass | "Built pdbgate8_guest from 59 migrations."; 20 passed (20; 10 tests x phone-390 and desktop-1440; file guest-real.e2e.ts), 0 failed, 0 skipped; 27.4 s | none | 09:46 |

## Founder said

nothing
