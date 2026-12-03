Status: finished
Model and effort I ran as: fable, medium
What I did: ran the full API suite, typecheck, lint and the g4 database test on this branch's own tree, and pasted the results below. All pass. No code change.
Files changed: .handover/plself-fixz.md (new). Nothing else.
Wiring files touched: none
Behind main: 43 behind, 19 ahead when measured (`git rev-list --left-right --count origin/main...HEAD` gave `43	19`: the 18 of `oracle/plself` plus my first hand-over commit; 20 ahead after this commit). That is far behind. Main was not merged.

Tests run and result:
- Commit the runs were on: 3e850b2 (this branch). Its tree is `oracle/plself` at eef12381 plus this hand-over file only.
- Main commit of the three G2 files: 7cf1cff0f51766b641809f68d2d6640914073c6b. They were placed untracked for the run and deleted after it.
- Set-up: `pnpm install --frozen-lockfile` (ended with ERR_PNPM_IGNORED_BUILDS, as expected); built `@tonightly/geo` and `@tonightly/huddle-engine`; started dockerd in this cloud container; `pnpm exec supabase db start` (database only, real Supabase image 17.12.0.002, container `supabase_db_tonightly`, port 54422, network bound to 127.0.0.1). It applied all 47 migrations with no error.
- `TEST_DB_NAME=plself_fixz_test TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/plself_fixz_test pnpm --filter @tonightly/api test`: pass, exit 0. Raw tail:
```
$ vitest run

 RUN  v5.1.2 /home/user/product-tonightly/apps/api

Built plself_fixz_test from 47 migrations.

 Test Files  21 passed (21)
      Tests  235 passed (235)
   Start at  15:33:44
   Duration  71.69s (tests 87%, import 9%, transform 4%)
```
- `pnpm --filter @tonightly/api typecheck`: pass. Raw:
```
$ tsc --noEmit
exit code: 0
```
- `pnpm --filter @tonightly/api lint`: pass. Raw:
```
$ eslint .
exit code: 0
```
- `pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/plself_fixz_g4 supabase/tests/g4_self_booking_test.sql`: pass, on a second database built fresh by `test-db.sh` (`Built plself_fixz_g4 from 47 migrations.`) and not used by anything else. Raw tail:
```
/home/user/product-tonightly/supabase/tests/g4_self_booking_test.sql .. ok
All tests successful.
Files=1, Tests=42,  0 wallclock secs ( 0.03 usr  0.00 sys +  0.00 cusr  0.01 csys =  0.04 CPU)
Result: PASS
exit code: 0
```

Failures: no failures. All 235 API tests passed on the one full run; the earlier "234 of 235" did not happen again (one run only, so it is not ruled out). The two base failures of round 2 (`sign-in.test.ts`, `privacy.test.ts`) also passed here: that round used a bare Postgres image with stubs, this run used the real Supabase database.

One set-up problem, outside my list, not touched:
- `apps/api/scripts/test-db.sh` failed on its first try, before any test ran: `Copying the managed schemas failed`, log `ERROR:  schema "private" does not exist`. Cause: `supabase db start` applies every migration to `postgres`, so `postgres` holds the policy `plan_topic_members_listen` on `realtime.messages` (made by `20261130110000_b09_01_api.sql`, line 319). The script's dump of the `realtime` schema carries that policy, and it calls `private.plan_topic_member`, which the new database does not have yet.
- What I did for the run only: dropped that one policy from the scratch `postgres` database (`drop policy plan_topic_members_listen on realtime.messages`). The script then built the test database from all 47 migrations, and the b09 migration made the policy again there. No file changed.
- Change needed (file `apps/api/scripts/test-db.sh`, not mine to touch): leave app-made policies out of the managed-schema copy, for example drop that policy from the dump or create an empty `private` schema and skip policies, so the script works on a `postgres` that already has the migrations. Severity: minor (test tooling only; no product effect).

Self-check against the brief:
- Full API suite pasted with `Test Files`, `Tests` and `Duration`, the commit and the main commit of the G2 files: yes (21 files, 235 tests, 71.69s; 3e850b2; 7cf1cff0).
- Typecheck and lint pass, pasted with exit codes: yes (both exit 0).
- g4 database test gives 42 ok, 0 not ok: yes (`Tests=42`, `All tests successful`, `Result: PASS`). pg_prove prints the count, not each `ok` line.
- Every failure has a line, or "no failures": no failures.
- No migration committed or left behind, main not merged: yes. After clean-up `git status --short` printed nothing. `git diff --stat origin/oracle/plself...HEAD` printed:
```
 .handover/plself-fixz.md | 6 ++++++
 1 file changed, 6 insertions(+)
```
  (taken before this final hand-over commit; the only file is still this one.)
- Hand-over says `Status: finished` and is pushed: yes.

Clean-up done: the three G2 files deleted; databases `plself_fixz_test` and `plself_fixz_g4` dropped; the scratch Supabase stack stopped with its data removed. No `supabase db reset` was run.

Known limits:
- The suite ran once. A rare flaky test (the earlier 234 of 235) would not show in one run.
- The run was in a cloud container, not on jenga-cloud. The database image is the one the Supabase CLI 3.4.0 pulls (17.12.0.002).
- The branch is far behind main (43). The result holds for this branch's tree plus the three G2 files, not for main as it is now.
- I had to drop one policy from the scratch `postgres` database to get `test-db.sh` to run (see above).

What is left or risky: nothing for this part. Round 2 minors 2 and 3 are not in this part. The `test-db.sh` note above is for whoever owns that script.

## Founder said
nothing
