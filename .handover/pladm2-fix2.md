Status: finished
Model and effort I ran as: Sonnet (claude-sonnet-5-5), medium
What I did: Proved the claims db tests (9) and the shared admin db suite (99) on a fresh database on the real local stack; both pass.
The 4 claims browser tests did not run and are moved to the Mac test seat. Unit tests, typecheck and lint pass.
No fault showed in anything that ran, so no code changed.

Files changed:
- .handover/pladm2-fix2.md (new)

Wiring files touched: none

Tests run and result (`heavy --` is `~/Work/repos/Jengalabs-KE/agency-plan/orchestrator/bin/heavy --`; URL is `postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pladm2fix2`):
- `TEST_DB_NAME=tonightly_pladm2fix2 bash apps/api/scripts/test-db.sh`: pass. `Built tonightly_pladm2fix2 from 44 migrations.`
- `ADMIN_TEST_DB_URL=... heavy -- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project db`: pass. `Test Files  1 passed (1)` / `Tests  9 passed (9)`
- `ADMIN_TEST_DB_URL=... heavy -- pnpm --filter @tonightly/admin test:db`: pass. `Test Files  4 passed (4)` / `Tests  99 passed (99)`
- `heavy -- pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts --trace off`: NOT RUN (moved to the Mac test seat, see Known limits).
- `heavy -- pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts --list` (extra, runs no test): `Total: 4 tests in 1 file`
- `heavy -- pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit`: pass. `Test Files  1 passed (1)` / `Tests  27 passed (27)`
- `heavy -- pnpm --filter @tonightly/admin test`: pass. `Test Files  2 passed (2)` / `Tests  21 passed (21)`
- `heavy -- pnpm --filter @tonightly/admin typecheck`: pass. Last line `$ tsc --noEmit`, no errors.
- `heavy -- pnpm --filter @tonightly/admin lint`: pass. Last line `$ eslint .`, no errors.
- Setup, not a test: the folder had no `node_modules`, so I ran `pnpm install --frozen-lockfile --prefer-offline` (all from the local store, 0 downloaded, lockfile unchanged). It exits 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), the notice earlier parts also saw. The commands above ran fine after it.

Self-check against the brief:
- Claims db tests on a fresh database from this branch: TRUE, 9 passed.
- Shared admin db suite there: TRUE, 99 passed.
- Claims browser tests, 4 passed: NOT MET. Not run.
- Every fault fixed with a test: the runs that happened showed none. The browser path is unproven, so faults there are unknown.
- Unit tests, typecheck, lint: TRUE, 27 and 21 passed; typecheck and lint clean.
- Shared database, port 5186, own database left as Step 7 says: TRUE. I changed nothing in `postgres`, started no server, and dropped my database.
  - Query on `postgres` after the drop, columns own_db | audit_log policies | evidence_paths column count: `0|audit_log_staff_read|0`
  - `git status --short`: no output (run before this hand-over was written).
  - Port 5186: still held by the process that held it before (PID 431802), untouched.
- Hand-over finished and committed: `finished` on the orchestrator's instruction (see Founder said), although the browser run did not happen.

Known limits:
- The browser spec has still never run, before or after the fix. Review round 2's major stays open for that third of it. These 4 tests in `apps/admin/e2e/claims.spec.ts` are moved to the Mac test seat, none of them passed yet:
  1. "a curator sees the oldest claim first, with its proof, and never the contact": moved to the Mac test seat.
  2. "rejecting needs a reason; the decision is in the audit trail": moved to the Mac test seat.
  3. "approving needs a reason too, and a website claim needs its place": moved to the Mac test seat.
  4. "a moderator cannot open claims": moved to the Mac test seat.

What is left or risky:
- On the Mac test seat, run `pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts --trace off` (expect 4 passed). Its database needs `venue_claims.evidence_paths` (b22_01) and the policy `audit_log_claims_read` first.
- No `apps/admin/.env.local` exists in this folder. I made none; the browser run will need one (README, "Run it").
- `e2e/global-setup.ts` runs `scripts/db-apply.sh`, which applies only the `*_b21_*` migrations. It adds neither `evidence_paths` nor the claims policy, so both must be there beforehand. No change made (off my file list).
- Findings 2 to 6 of review round 2 were left, as briefed.

Why the browser tests did not run here (found before the move; the orchestrator has since reported port 5186 free):
1. The shared local database `postgres` (container `supabase_db_tonightly`) has no column `public.venue_claims.evidence_paths`. It is added by another task's migration, `supabase/migrations/20261202140000_b22_01_whatsapp.sql` (line 45). The brief forbids applying it. The claims spec inserts into that column, so it cannot run. The policy `audit_log_claims_read` is missing too. Looked in `information_schema.columns` and `pg_policies` with read-only queries.
2. Port 5186 is taken by a `next-server` (PID 431802, started 3 Dec 14:09, working folder `~/Work/state/wt/pladm2-fix1-a1/apps/admin`). It looks left over from an earlier pladm2 part; I did not confirm that and did not stop it. I did not wait the 15 minutes, because blocker 1 stops the browser tests either way.

## Founder said
Received in this session, noted 2026-12-04 00:12 EAT. The message opens as the founder's orchestrator. Word for word:

> Founder's orchestrator: port 5186 is free now (the old pladm2-fix1 web server is stopped). Do not apply b22_01 or run another stack: the server is overloaded. Move the 4 claims browser tests to the Mac test seat: set Status: finished, list those 4 tests under Known limits as 'moved to the Mac test seat', commit, and stop.

What I changed because of it: status `blocked` became `finished` (the brief would have kept it `blocked`); the 4 browser tests are listed under Known limits; I applied no migration, started no stack or app, and ran no further tests.
