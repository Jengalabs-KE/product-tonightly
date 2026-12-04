Status: finished
Model and effort I ran as: sonnet, medium
What I did: Took `private.admin_remove_activity(uuid, text)` out of the `grant execute ... to service_role` list in the pex_01 migration (it stays in the revoke list, and a comment says why).
Added a new assert in `001_coverage_test.sql`: service_role, anon and authenticated all have no EXECUTE on it. The test file uses `no_plan()`, so no plan count changed.
Callers checked: every call is inside a `security definer` function (`activity_place_removed`, `activity_remove_by_domain`, `activity_takedown`, the admin takedown action), so none needs the grant. No call from `apps` or `services`.
Files changed: supabase/migrations/20261206121300_pex_01_activities.sql, supabase/tests/001_coverage_test.sql, .handover/pex20-fix3.md
Wiring files touched: supabase/migrations/20261206121300_pex_01_activities.sql
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. "Test Files 2 passed (2), Tests 22 passed (22)".
- pg_prove on pex_activities_test.sql, 001_coverage_test.sql, 005_purge_drill_test.sql, 010_purge_guard_test.sql, 011_field_provenance_test.sql, 012_deletion_test.sql, b27_vendor_import_test.sql: pending (server). No PostgreSQL server with PostGIS, pgvector and pgTAP in this container (only the psql client). Command: `pg_prove -d <scratch db> supabase/tests/pex_activities_test.sql supabase/tests/001_coverage_test.sql supabase/tests/005_purge_drill_test.sql supabase/tests/010_purge_guard_test.sql supabase/tests/011_field_provenance_test.sql supabase/tests/012_deletion_test.sql supabase/tests/b27_vendor_import_test.sql`
- `ADMIN_TEST_DB_URL=<scratch database> pnpm --filter @tonightly/admin test:db`: pending (server). Expected 100 of 100 per the round 3 reviewer's scratch run with the same revoke.
Self-check against the brief:
- service_role cannot execute admin_remove_activity: the grant is gone from the migration; new assert in 001_coverage_test.sql. "Fails before the fix" not shown: no database here (pending server).
- anon and authenticated still cannot: they were never granted; the revoke list is unchanged; the new assert and the existing line 229 assert cover it.
- Service key can still remove through `activity_takedown('item', id)`: that function is security definer and keeps its grant (existing assert kept). Venue, source and console paths call the function from other security definer functions. Run of pex_activities_test.sql is pending (server).
- rights.test.ts unchanged: not edited; `git diff oracle/pex20 -- apps/admin/test/db/rights.test.ts` shows no change from my commits.
- Every DB test not run is marked pending (server).
Known limits: DB tests not run here, so the fix is checked by reading and by the unit tests only.
What is left or risky: Round 3 findings 2, 3 (minor) and 4 (low), and earlier rounds' minors, left as the brief says. The earlier fix2 hand-over advice to widen rights.test.ts is not followed; the review overrides it.

## Founder said
nothing
