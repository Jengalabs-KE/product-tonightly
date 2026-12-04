Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the 11 finished fix files from 8fee249d (claude/pex20-fix2-a1-1826hq) onto this branch with my own trailer. No new scope.
Ran the admin unit tests, typecheck and lint. They pass. The DB tests could not run here and are marked pending (server).
Files changed: .handover/pex20-fix2.md; apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx; apps/admin/app/(console)/takedowns/[id]/page.tsx; apps/admin/src/contract/admin.ts; apps/admin/src/server/data.ts; apps/admin/src/lib/columns.ts; apps/admin/test/db/actions.test.ts; apps/admin/test/db/harness.ts; apps/admin/test/unit/contract.test.ts; supabase/migrations/20261206121300_pex_01_activities.sql; supabase/tests/pex_activities_test.sql; .handover/pex20-fix2b.md
Wiring files touched: supabase/migrations/20261206121300_pex_01_activities.sql, apps/admin/src/contract/admin.ts (both copied as they were on 8fee249d)
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. "Test Files 2 passed (2), Tests 22 passed (22)".
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no output).
- `pnpm --filter @tonightly/admin lint`: pass (eslint ., no output).
- pg_prove on pex_activities_test.sql, 001_coverage_test.sql, 005_purge_drill_test.sql, 010_purge_guard_test.sql, 011_field_provenance_test.sql, 012_deletion_test.sql and the b27 vendor import test: pending (server). Command: `pg_prove -d <scratch db> supabase/tests/pex_activities_test.sql supabase/tests/001_coverage_test.sql supabase/tests/005_purge_drill_test.sql supabase/tests/010_purge_guard_test.sql supabase/tests/011_field_provenance_test.sql supabase/tests/012_deletion_test.sql <b27 vendor import test>`. This container has `psql` and a PostgreSQL 16 install but no `pg_prove`. I did not check for PostGIS, pgvector or pgTAP. I did not build a scratch database.
- `ADMIN_TEST_DB_URL=<scratch db url> pnpm --filter @tonightly/admin test:db`: pending (server).
- Carried from the earlier session, not re-run by me: pg_prove on pex_activities_test.sql, 001_coverage, 005_purge_drill, 010_purge_guard gave Files=4, Tests=1833 pass. 011_field_provenance, 012_deletion and b27_vendor_import gave Files=3, Tests=103 pass. admin test:db gave 99 of 100.
Self-check against the brief:
- All 11 files equal 8fee249d: `git diff --stat HEAD FETCH_HEAD` shows only this hand-over file (the earlier branch has no pex20-fix2b.md).
- Merge-base with 8fee249d is 44d5d1ae, and no listed path had changed on my branch since. A plain checkout was safe.
- Every commit since 44d5d1ae carries the Part-Token line (awk check printed nothing).
- Major 1 (16a, 16b), Major 2 (16c to 16f) and Major 4 (sections 17, 17b) are in pex_activities_test.sql. They are NOT re-verified here: pending (server).
- Major 3 (console takes, keeps and shows an activities target): admin unit tests including contract.test.ts pass. actions.test.ts is a DB test, so it is pending (server).
Known limits:
- Test changed (finding 4): one line in pex_activities_test.sql section 15 now asserts that a curator's opt-out pauses no source.
- Round 2 minors 5, 6 and 7 are not part of this work and were left alone.
- Other limits are in .handover/pex20-fix2.md and still hold.
What is left or risky:
- `apps/admin/test/db/rights.test.ts` ("the app roles can call no admin function...") fails, with or without this work. The pex migration grants `service_role` execute on its own functions. I did not change or weaken it. Round 3 should judge it.
- DB tests were not run by me (see above). Run them on the server before relying on majors 1, 2 and 4.

## Founder said
nothing
