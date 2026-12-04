# Hand-over: pdbgate8-tests (attempt 1)

Status: finished
Model: Opus 5.5 (opus), effort high
Branch: oracle/pdbgate8-tests-a1, tree = main e2405b92 plus this hand-over and the report.
Started: 4 Dec 2026, 09:38 EAT. Finished: 09:48 EAT.

Push: this session's header says "never push (the orchestrator reads your folder)", so every commit stays local.
Not pushed on purpose (Step 0's push is overridden by the header, as the brief allows).

## Result in one line

Main e2405b92 passes the full database pass: every row ran and passed, with no failures and no skips.
Report: `.review/pdbgate8-r1.md` (Round 1, Findings 0, Tests: pass, Verdict: clean).

## Set-up

- Step 1: `git diff --name-only e2405b92...HEAD` shows only `.handover/pdbgate8-tests.md` (and the report at the end).
  `origin/main` was fetched at 09:39 and is still e2405b92, so the tested tree is main as it stands.
- Step 2: `pnpm install --frozen-lockfile` ended with the known `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp); packages
  were all linked. Built the workspace dependencies of api, admin, notify, ranking, agents and web in one
  `pnpm --filter "<pkg>^..." build` (geo, huddle-engine, fixtures, payments, ui-web), then `@tonightly/web`.
- Migration count: 59 (every database built from the tree reports 59).
- Every heavy command went through `heavy`. The API run was started in the background (nohup) so the other steps could
  use the second gate slot; its log was read when it ended.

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

No reruns: nothing failed.

## Known faults, as seen this run

- `apps/api/test/contract/approvals-standing.test.ts` (clock): ran in hour 09 EAT, passed.
- Order faults `plans-lifecycle.test.ts:401` and `wiring2.test.ts:103` (fix only on oracle/pltord): both passed in
  the whole run this time. They are order faults, so a green run does not prove them fixed on main; keep pltord.
- `wiring.test.ts` "Events tonight" (04:00 to 05:00 EAT): not in that window (09:40), passed.
- pgTAP `015_b09_api_test.sql` check 14, red on private `tonightly_b25_*` databases in an earlier session: green here on
  `pdbgate8_tap` (built by `test-db.sh`).

## Anything not run

Nothing. One change from the brief: the guest mock config ran on ports 5186 (web), 5185 (fake API) and 5182 (staging
mode) through the config's own `GUEST_E2E_PORT`, `GUEST_E2E_API_PORT` and `GUEST_E2E_REAL_PORT` settings, because
another session's servers held 5187 and 5188 and the config would have reused them. 5186 was free. All three servers
stopped when the run ended.

## Clean-up

- Dropped `pdbgate8_tap`, `pdbgate8_api`, `pdbgate8_admin`, `pdbgate8_guest`, `tonightly_b24_pdbgate8` and
  `tonightly_b25_pdbgate8`. `select count(*) from pg_database where datname like 'pdbgate8%' or datname in
  ('tonightly_b24_pdbgate8','tonightly_b25_pdbgate8')` returns 0.
- No server of this session is left on 5180 to 5189 (5180, 5187, 5188 and 5189 belong to other sessions and were not
  touched).

## What is left or risky

- The two order faults passed here by chance of order; until oracle/pltord is merged, a later full run can show them
  red again.
- The guest mock run used moved ports (see above); the specs read the same settings, so the run is the same test.

## Founder said

nothing
