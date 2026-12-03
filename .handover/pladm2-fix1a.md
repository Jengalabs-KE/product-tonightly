Status: finished
Model and effort I ran as: fable (configured model ID claude-fable-5-2), medium
What I did: Both majors of review round 1 are fixed. A curator now reads the decision trail of a decided claim (new read policy on audit_log, venue_claims rows only), and the claims db tests and the shared admin db suite were run here against a local Postgres with all 44 migrations. Minors 3 and 6 are fixed with tests. The browser spec is not run (no Supabase stack here); the command is below.

Files changed:
- supabase/migrations/20261206150000_pladm2_01_claim_audit_read.sql (new)
- apps/admin/app/(console)/claims/data.ts
- apps/admin/app/(console)/claims/page.tsx
- apps/admin/test/claims/claims.test.tsx
- apps/admin/test/claims/claims.db.test.ts
- apps/admin/e2e/claims.spec.ts
- .handover/pladm2-fix1a.md (new)
Not changed: apps/admin/app/(console)/claims/[id]/page.tsx (it already prints `actor_role` from data.ts, which now carries the staff role).

Wiring files touched: supabase/migrations/20261206150000_pladm2_01_claim_audit_read.sql (new file; no existing migration edited). The name is newer than the newest on the branch (20261204120000) and is not one of the taken names.

Checked before keeping the patch:
- `private.is_staff(roles text[] default null)` exists with that signature (b08_02 line 265, replaced in b21_01 line 1632 with the active-account and second-factor checks). `authenticated` may run it (b08_09 line 689).
- `grant select on public.audit_log to authenticated` exists (b08_02 line 391). No later migration takes it back.
- The older policy `audit_log_staff_read` (ops, founder, every row) is untouched. Policies add up, so ops and founder read as before.

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed; it ends with the known "Ignored build scripts" notice (esbuild, sharp). Lockfile unchanged.
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no output).
- `pnpm --filter @tonightly/admin lint`: pass (eslint ., no output).
- `pnpm --filter @tonightly/admin test`: pass. `Test Files  2 passed (2)` / `Tests  21 passed (21)`.
- `pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit`: pass. `Test Files  1 passed (1)` / `Tests  27 passed (27)` (was 22).
- `pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project db`: pass on the stand-in database (see Known limits). `Test Files  1 passed (1)` / `Tests  9 passed (9)` (was 4).
- Both projects in one run (`... -c test/claims/vitest.config.ts`): `Test Files  2 passed (2)` / `Tests  36 passed (36)`.
- The same db project with the new policy dropped from the database: `Tests  4 failed | 5 passed (9)`; the first failure is `curator: expected [] to have a length of 1 but got +0`. That is finding 1, so the new tests catch it. The policy was put back and the run passed again.
- `pnpm --filter @tonightly/admin test:db`: pass on the stand-in database. `Test Files  4 passed (4)` / `Tests  99 passed (99)`.
- pgTAP, run with psql on the stand-in (extra, not asked for): `supabase/tests/002_people_places_test.sql` 71 of 71 ok, including "a curator cannot read the audit log" (line 78; no venue_claims row exists there). `supabase/tests/004_takes_audit_test.sql` 58 of 58 ok. `supabase/tests/001_coverage_test.sql`: 1 of 1392 fails, test 11 "service-only tables are not granted to anyone", extra records `plan_night` and `upload_links`. It fails the same way with my policy dropped, so it is not from this part (the tables come from 20261204120000_b42_01; the test's list does not name them). Not fixed, as the brief says. It may also be the stand-in, so check it on the server.
- NOT RUN: the browser spec, 4 tests. Reason: it needs the full local Supabase stack (auth sign-in by email link, the mail inbox on port 54424, the REST API) and `scripts/db-apply.sh`, which calls Docker. This container has no Docker daemon. Only `playwright test -c e2e/claims.config.ts --list` was run: it lists 4 tests in 1 file, so the spec loads. Command for a server database-test part, after the database the app reads has every migration of this branch (it must have `venue_claims.evidence_paths` and the policy `audit_log_claims_read`):
  `pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts --trace off`
- NOT RUN on the real stack: the db suites. They passed here on a stand-in only. Commands for the server, on a fresh database built from this branch:
  `TEST_DB_NAME=tonightly_pladm2fix1 bash apps/api/scripts/test-db.sh`
  `ADMIN_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pladm2fix1 pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project db`
  `ADMIN_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pladm2fix1 pnpm --filter @tonightly/admin test:db`
  Expected: 9 passed and 99 passed.

Self-check against the brief:
- A curator, ops and founder each read the decision, staff role and reason of a decided claim: claims.db.test.ts "a curator, ops and the founder each read the decision, the staff role and the reason" (reject by a curator) and "an approval is readable the same way" (verify by ops). Both pass on the stand-in.
- A moderator, a member and a suspended curator read nothing: claims.db.test.ts "a moderator, a plain member and a suspended curator read nothing" (0 rows for the claim and 0 rows in the whole log). Passes.
- A curator reads no audit row about any other table: claims.db.test.ts "a curator reads no audit row about any other table". Ops reads the `places` row, the curator reads 0; every row the curator reads has target_table `venue_claims`; a row with no target table is closed to the curator too. Passes.
- The detail page shows the staff role, never `service_role`: claims.test.tsx "shows the decision, the staff role and the reason, never service_role" (fixture shaped like a real row: actor_role "service_role", detail.staff_role "curator"; expects `<td>curator</td>` and no "service_role"). Passes.
- 201 pending claims show "showing the oldest 200 of 201"; exactly 200 show no note: claims.test.tsx, the two tests under "the pending list says when more claims are waiting than it shows". Both pass.
- Browser spec and db suites: db counts pasted above (stand-in); browser spec named as not run, with reason and command.
- The hand-over says `Status: finished` and is pushed: this file.

Beyond the patch in the context pack (small additions):
- db test: a curator without the second factor reads nothing where it is required (aal1 0 rows, aal2 1 row).
- unit tests: a row with no staff role shows a dash; the audit read is filtered to this claim; below the limit the total is the number waiting.
- e2e/claims.spec.ts, test 2: two more lines. The audit trail contains "curator" and does not contain "service_role". Not run (see above).

Known limits:
- The database here was a stand-in, not Supabase: stock Postgres 16 with PostGIS 3.4, pgvector 0.8.0 built from source, and hand-written stubs for the `auth`, `vault` and `realtime` schemas and the `anon`, `authenticated` and `service_role` roles, with the same default grants as apps/api/scripts/test-db.sh. No `storage` schema (the migrations skip it when it is missing). `postgres` is a superuser here; on Supabase it is not. All 44 migrations applied in order without error. Row-level security and policies are plain Postgres, so the policy result should hold, but a server run is the real proof. Cost: nothing (Ubuntu packages and the PGXN source archive). The server was stopped at the end; it lived outside the repo.
- The policy reads by `target_table = 'venue_claims'` only. A curator can read the decision rows of every claim, not only the one on screen. That matches the claims role (they can open every claim).
- The pending count uses an exact count on each list load. Fine at pilot size.
- supabase/tests/002_people_places_test.sql line 78 still says "a curator cannot read the audit log". It still passes, but the wording is now too broad: a curator can read venue_claims rows. Left as it is (no pgTAP run on the real stack here).

What is left or risky:
- Minor 4 (left, as the brief says): approve without a reason is still possible with a forged call to the shared `claim.decide` action. Needs apps/admin/src/contract/admin.ts (refine for verify), a new migration that adds `private.admin_need_reason(p_reason)` to the verify branch, and a reason in test/db/actions.test.ts lines 80, 86, 95 and test/db/rights.test.ts line 27.
- Minor 5 (left): the claims tests and the browser spec are still outside the shared configs, so `pnpm test`, `test:db` and `e2e` do not run them. Needs apps/admin/vitest.config.ts and moving the spec under e2e/specs.
- The browser spec has never been run with this fix. A server part must run it.
- The harness (apps/admin/test/db/harness.ts) applies only the b21 migrations inside its transaction. The new claims db tests need a database that already has 20261206150000 applied; on the lagging shared `postgres` database they will fail 4 of 9.
- 001_coverage_test.sql test 11 fails on this branch without my change (plan_night, upload_links). Someone who owns b42 should add the two tables to the list or close the grant.

## Founder said
nothing
