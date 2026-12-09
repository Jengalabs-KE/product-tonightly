Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Lowered the default rain amount from 1 mm to 0.5 mm in `CONTEXT_DEFAULTS` and in the migration row, so Nairobi rain with no rain chance lowers an outdoor item. The rain chance rule stays as a bonus. Started Docker and the full local Supabase stack in the sandbox and ran both database tests.
Files changed:
- packages/ranking/src/context.ts (default 0.5, comment)
- packages/ranking/test/context.test.ts (new cases, one changed)
- apps/api/src/worker/test/weather.test.ts (global-shaped body case)
- supabase/migrations/20261208120000_pex_33_city_context.sql (`rain_mm` 0.5, edited in place)
- supabase/tests/pex_city_context_test.sql (check for `rain_mm` 0.5, header says how to run it)
- .handover/pex33-fix2.md
Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/ranking exec vitest run test/context.test.ts`: pass. `Tests 47 passed (47)`
- `pnpm --dir apps/api exec vitest run --config src/worker/test/vitest.config.ts`: pass. `Tests 24 passed (24)`
- `pnpm --filter @tonightly/ranking typecheck` and `pnpm --filter @tonightly/api typecheck`: pass (after building geo, fixtures, huddle-engine, contracts)
- `pnpm --filter @tonightly/ranking lint` and `pnpm --filter @tonightly/api lint`: pass, no output after `eslint .`
- `TEST_DB_REUSE=1 pnpm --dir apps/api exec vitest run test/worker/weather-store.test.ts`: pass, against the real local Supabase stack. `Test Files 1 passed (1)`, `Tests 5 passed (5)`
- `supabase/tests/pex_city_context_test.sql` with host psql: pass. `1..40`, 40 `ok`, no `not ok` (39 before I added the `rain_mm` check).
- `pnpm exec supabase test db supabase/tests/pex_city_context_test.sql` (pg_prove in a container): `All 30 subtests passed`, then the file stopped at line 63 with `No such file or directory` for the migration (see Known limits). It is not counted as the pass; the host psql run is.

How the database tests ran (major 2): `dockerd` started in the sandbox and worked. `pnpm db:start` needed the stack network created by hand first (`docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly`), because `scripts/db-start.sh` misreads a missing network. After that it was the real Supabase stack with all migrations, including the pex33 one, applied. No stubs, no throwaway Postgres.

Findings:
- Major 1: fixed. `context.test.ts`: 0.6 mm with no chance lowers an outdoor park; 0.5 mm lowers; 0.4 mm with no chance changes nothing; 0.4 mm with 59% changes nothing; 0.4 mm with 60% lowers. `weather.test.ts`: a global-shaped body (amount only, `rainChancePct` null) gives 0.6 mm lowers (score 0.7) and 0.4 mm does not.
- Major 2: fixed, no stale result. Both database test files ran and pass. The run showed no wrong query or migration. Two script problems are named below.

Self-check against the brief:
- 0.6 mm and no chance lowers a park: `context.test.ts` row and `weather.test.ts` case, both pass.
- 0.4 mm and no chance changes nothing; 60% or more still lowers: `context.test.ts` rows, pass.
- Migration row and `CONTEXT_DEFAULTS` hold the same `rain_mm`, switch still off: `CONTEXT_DEFAULTS.rainMm` is 0.5 and `enabled` false (asserted in `context.test.ts`); the pgTAP file asserts the stored `rain_mm` is 0.5 and `enabled` is false (tests 12 and 13, pass).
- A bad stored `rain_mm` (-3) falls back to the new default: the `parseContextSettings` case now expects 0.5, pass.
- Database tests ran with count lines pasted: above.
- Hand-over pushed: yes.

Known limits:
- `supabase test db` cannot run `pex_city_context_test.sql` end to end. Its section 3 does `\ir ../migrations/...` (to prove the migration is safe to run twice), and the pg_prove container sees only the tests folder. Use host psql as in the file header. Making `supabase test db` work needs the migration copied into the tests folder or section 3 removed; I did not do either.
- `bash apps/api/scripts/test-db.sh` (the full rebuild) fails with `schema "private" does not exist` while copying the auth, realtime and storage schemas. The newer Supabase image seems to have a `private` schema those dumps refer to. I used the script's template route instead (copy of the migrated `postgres` database, which is the CI route). That route's own copy loop failed once on its own because the stack's workers held sessions; a manual terminate and `create database ... template postgres` worked. `apps/api/scripts/` is outside this part's files, so I did not change it. The vitest global setup runs the full rebuild unless `TEST_DB_REUSE=1`, and a failed rebuild leaves an empty test database.

What is left or risky:
- Before the switch goes on: Nilay must accept the MET Norway terms and choose the User-Agent contact. Only then record one real global answer for Nairobi (I did not call the API) and add it as a test, to confirm it has `precipitation_amount` and no `probability_of_precipitation`.
- 0.5 mm is the reviewer's suggested threshold; Nilay may want a different value. It is one number in `app_config` (`ranking.context`), no deploy needed.
- A later part could fix `apps/api/scripts/test-db.sh` (the `private` schema) and `scripts/db-start.sh` (the missing-network check). Neither file was in this part's list.

## Founder said
nothing
