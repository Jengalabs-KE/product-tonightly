Round: 1
Findings: 5
Blockers: 0
Majors: 1
1. [major] supabase/migrations/20261207130000_city_bbox_no_overlap.sql (the file name) The version 20261207130000 is already taken. pbp32's `supabase/migrations/20261207130000_pbp32_trending_feed_tracking.sql` uses it, on claude/pbp32b-build-a1-oxvgix, claude/pbp32b-build2-a1-z55bnb and claude/pbp32b-rev1-a1-9mukcy. Supabase keys a migration by its numeric prefix. Once both reach main, `supabase db push` / `migration up` stops on a duplicate version, or treats one as already applied. The brief asks for a name unique against main and open branches; this one is not. Suggested fix: rename to an unused stamp after main's last migration (main ends at 20261207121000), check every open branch with `git ls-tree` before choosing, and keep the same SQL.
2. [minor] docs/ops/reviewer-login.md "Why staging, and what follows from it" and "Still open" The goal (a reviewer signs in and finds a lived-in app) works nowhere yet:
   - production has the sign-in but, by Nilay's 4 Dec decision, no demo data, so a reviewer there sees an empty app;
   - staging has the data path but is not reachable from outside the server, has no reviewer build pointing at it, and its sign-in on `TONIGHTLY_ENV=staging` is unchecked (STAGING.md:126 says sign-in does not work there yet).
   The guide says all this and lists the four open items. They need Nilay (a public staging link) and a build setting, not code in this part. Suggested fix: keep the four items as one open row before any store submission, and add a check that the fixed-number login works with `TONIGHTLY_ENV=staging`.
3. [minor] apps/api/src/modules/auth/otp.ts:40-90 (still open from the first pass on c5a6adc0) Anyone who learns the reviewer number can lock it for up to an hour with wrong tries, which blocks a review in progress. The guide now names it under Known limits. Suggested fix: keep the number only in the private review notes, and consider a smaller per-IP try cap for the reviewer number.
4. [low] apps/api/scripts/seed-reviewer.ts:226 The `test` case accepts any database ending in `_test`, including another project's test database on the same server (the cloud box's `TEST_DATABASE_URL` once pointed at `transport_os_test`). There it fails at the Nairobi lookup before any write, so nothing is harmed. The other way round, `apps/api/scripts/test-db.sh:11` allows `TEST_DB_NAME=other`, a name the guard then refuses, so the seed tests fail on such a database. Suggested fix: allow `tonightly_*_test` only, and make test-db.sh require the `_test` ending.
5. [low] apps/api/.env.example and .env.example (still open from the first pass) The two comment blocks give the reviewer rules differently: the root one leaves out the weak-code rule and the staff/venue refusal. Suggested fix: the same three lines in both.
Tests: pass
Verdict: fix needed

Reviewed: `git diff origin/main...origin/oracle/plsdemo` at 323439c1 (merge base d172d017), build and fix1 together, with the hand-overs .handover/plsdemo-build.md and .handover/plsdemo-fix1.md and pex25's review (daa499dc) and fix (dba81aa4).

This file replaces the first round-1 report on this branch (commit 17f69e09, which reviewed the build alone at c5a6adc0). That report's major (the production seed) is fixed by fix1. Its minors 2 and 6 are findings 3 and 5 here. Its minor 3 (the reviewer's public Takes) no longer applies, because the data lives on staging only. Its minor 4 (rotation) is now in the guide's Known limits.

## Round 1 earned (decision 144 (6))
Yes.
- The build's "Done when" has a test per line and a self-check. It pastes lint, typecheck and the auth runs (`Test Files 4 passed (4)`, `Tests 75 passed (75)` twice).
- fix1 maps each brief line to a test, pastes the guard run (9/9) and lint, and names what is pending (server): the seed DB tests and the SQL test, with the reason (no Supabase stack in its container, and the preset `TEST_DATABASE_URL` belonged to another project, which it rightly did not use).

## Look for, point by point
1. The guard. `checkSeedTarget` refuses, with nothing written, with or without `--confirm`:
   - production, unset or empty `TONIGHTLY_ENV`;
   - local, unknown or miscased values;
   - a mismatch, or the shared `postgres` database.
   Staging needs `tonightly_staging` and `--confirm`; test needs `*_test`.
   It runs inside the seed's transaction as its first statement, on `select current_database()`, so it follows the real connection, not the URL. `main` only checks the settings and connects (no default URL, no write). The other exports are constants and types, and the only caller of `seedReviewer` is the tests.
   Attacks, all held:
   - `TONIGHTLY_ENV=staging` or `test` set by hand on production: hosted production is the database `postgres`, refused in every env.
   - Production carrying a staging name: refused by env.
   - `staging ` with a space: trimmed to staging, then refused unless the database is right.
   - `Staging`, `TEST`, `prod`, `dev`, `local`: refused.
   - `tonightly_staging_test` under staging: refused.
   - An unreadable name: refused.
   - `--confirm` on any refusal: still refused.
   - A direct call to `seedReviewer` in a refused case: the DB test compares counts (pending server).
   One loose edge is finding 4.
2. Sign-in, unchanged since the first pass (config.ts, otp.ts, accounts.ts are not in fix1):
   - with the settings unset, the fixed code is a wrong code;
   - the code works only for the exact number, which must be in the `+254 000` fixture range;
   - wrong tries meet the same limits as any number;
   - a staff, venue, claim or claimed-place account is refused (403).
   On production the sign-in still works if the two settings are set there. It just leads to an empty ordinary account, which is harmless; the guide says the settings are not needed on production (finding 2).
3. The seed holds no real name or number (`demo_` handles, no phone or email, "Demo ..." places, the reviewer's number from the settings). It runs twice cleanly (tests unchanged apart from `env: "test"`). Pending (server) here.
4. City boxes:
   - The trigger refuses an overlapping or touching box (`st_intersects`) on insert and on a change of `bbox`, also for a draft city. A null box passes.
   - An advisory lock makes two inserts take turns. The same id or the same slug is left out, so an `on conflict (slug) do nothing` re-register is not an error.
   - Existing rows are not re-checked: safe on main, which has only Nairobi's box.
   - The place trigger is main's 20261130101200 text word for word, plus `order by c.slug`.
   - Both functions are identical to pex25's dba81aa4 (diffed). pex25's own 20261206130000 file, if it merges later, sorts first and is create-or-replace, so the two do not fight.
   - The SQL test covers partial, inside, around, edge-touching, clear, update-onto and self-update, and the deterministic choice.
   - The name clashes with pbp32 (finding 1).
5. Docs and compose:
   - reviewer-login.md and STAGING.md say staging and test only; no line tells anyone to seed production.
   - compose.yaml and staging.env.example carry the two setting names with empty defaults, no values.
   - The test-database example uses the local stack's stock password and a made-up number, which is fine.
6. Rules: no secret or real personal data; no GitHub Actions. Nothing outside the brief's file list except the hand-overs.

## Tests
- `TEST_DB_REUSE=1 npx vitest run test/auth/reviewer-seed-guard.test.ts` (apps/api, this Mac, worktree of 323439c1): `Test Files 1 passed (1)`, `Tests 9 passed (9)`.
- Pending (server DB), not run:
  - `test/auth/reviewer-login.test.ts` and `test/auth/reviewer-seed.test.ts`, including fix1's two "guard sits on the write path" tests;
  - `supabase/tests/city_bbox_overlap_test.sql`.
  This Mac seat does not run Plansy database tests (no `supabase start`).
- `pnpm --filter @tonightly/api typecheck`: not run validly here. There is no fresh install (disk 98% full), and fix1 reports that the package fails on the base without built engine and geo packages. No type error is visible in the changed files by reading. A server run should confirm.
- Incident, for the record: my first run of the guard file left out `TEST_DB_REUSE=1`. The API test global setup then ran scripts/test-db.sh against a local `supabase_db_tonightly` container on 54422, dropped and recreated `tonightly_api_test`, and failed partway. I told the Plansy seats that may use it to rebuild it, and the second run used `TEST_DB_REUSE=1`.
