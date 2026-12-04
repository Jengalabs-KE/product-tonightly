# pdbgate2: server database test results

Run on jenga-cloud, 4 Dec 2026, against the local Supabase Postgres (127.0.0.1:54422), own databases only.

| branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|
| main (item 0) | b31b48f3 | `TEST_DB_NAME=pdbgate2_main bash apps/api/scripts/test-db.sh` | built from 52 migrations, 0 failed | none |
| main (item 0) | b31b48f3 | `supabase test db "--remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate2_main?sslmode=disable"` (CLI 3.4.0; it has no `--db-url`) | 2873 / 0 / 0 (26 files, PASS) | none |
| main (item 0) | b31b48f3 | apps/api `vitest run` (all), `TEST_DB_REUSE=1`, fresh `pdbgate2_main` | 351 / 0 / 0 (30 files) | none |
| main (item 0) | b31b48f3 | apps/admin `vitest run --project db`, `ADMIN_TEST_DB_URL` on fresh `pdbgate2_main` | 99 / 0 / 0 (4 files) | none |
| main (item 0) | b31b48f3 | notify `vitest run --config vitest.db.config.ts` on `tonightly_b24_pdbgate2` | 70 / 0 / 0 (5 files) | none |
| main (item 0) | b31b48f3 | notify `scripts/run-sql-tests.sh` on `tonightly_b24_pdbgate2` | 27 / 0 / 0 | none |
| main (item 0) | 86ccbc8f | `TEST_DB_NAME=pdbgate2_main bash apps/api/scripts/test-db.sh` | built from 52 migrations, 0 failed | none |
| main (item 0) | 86ccbc8f | apps/api `vitest run` night-homesafe, wiring2, contract/privacy, parties/privacy, privacy/no-leak | 46 / 0 / 0 (5 files) | none |
| main (item 0) | 86ccbc8f | notify `vitest run --config vitest.db.config.ts test/db/delivery.test.ts` | 32 / 0 / 0 (1 file) | none |
| oracle/plb43 | 9964860d | `TEST_DB_NAME=pdbgate2_plb43 bash apps/api/scripts/test-db.sh` | built from 48 migrations, 0 failed | none |
| oracle/plb43 | 9964860d | `DATABASE_URL=…/pdbgate2_plb43 PYTHONPATH=services/ingest python -m pytest services/ingest/tests -rs -p no:cacheprovider`, run in a throwaway `tonightly-ingest:dev` container (see note 1) | 77 / 0 / 0 (includes test_match.py and test_osm_load.py) | none |
| oracle/plself2 | f8a5d926 | `TEST_DB_NAME=pdbgate2_plself2 bash apps/api/scripts/test-db.sh` | built from 48 migrations (all of the branch, up to `20261205130000_plfeeds_event_collections`, with `20261204130000`–`130200` g2 and `20261205120000_g4_01_self_booking`) | none |
| oracle/plself2 | f8a5d926 | apps/api `vitest run` bookings-self, bookings-self-checkin, approvals-standing, `TEST_DB_REUSE=1` | 57 / 0 / 0 (3 files) | none |
| oracle/pguest | e4687b4f | `TEST_DB_NAME=pdbgate2_pguest bash apps/api/scripts/test-db.sh` | built from 48 migrations, 0 failed | none |
| oracle/pguest | e4687b4f | apps/api `vitest run test/guests`, `TEST_DB_REUSE=1` | 24 / 0 / 0 (3 files) | none |
| oracle/pguest | e4687b4f | `pnpm --filter @tonightly/web build` | built | none |
| oracle/pguest | e4687b4f | playwright `real-api.playwright.config.ts`, `GUEST_REAL_DB_URL` on `pdbgate2_pguest`, ports 5183/5184 | 20 / 0 / 0 (phone-390 and desktop-1440) | none |
| oracle/pguest | e4687b4f | playwright `playwright.config.ts` (mock, no database), port 5186, `--trace off` | 22 / 0 / 0 | none |
