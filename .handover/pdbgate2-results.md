# pdbgate2: server database test results

Run on jenga-cloud, 4 Dec 2026, against the local Supabase Postgres (127.0.0.1:54422), own databases only.

| branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|
| main (item 0) | b31b48f3 | `TEST_DB_NAME=pdbgate2_main bash apps/api/scripts/test-db.sh` | built from 52 migrations, 0 failed | none |
| main (item 0) | b31b48f3 | `supabase test db "--remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate2_main?sslmode=disable"` (CLI 3.4.0; it has no `--db-url`) | 2873 / 0 / 0 (26 files, PASS) | none |
