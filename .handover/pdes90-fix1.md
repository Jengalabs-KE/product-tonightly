Status: finished
Model and effort I ran as: sonnet (5.5), high
What I did: `test-db.sh` now leaves realtime policies and their comments out of the schema copy; the migrations create them.
Reproduced the failure first, then checked the build, web `e2e:db` and the failure exit. Commit d1436d70.
The API suite is NOT all green: 3 counting tests in `linkouts.test.ts` fail with and without my change.
Files changed: apps/api/scripts/test-db.sh (and this hand-over)
Wiring files touched: none

## Read this first: the shared database moved
When I ran, the shared `postgres` database was at 22 migrations (last 20261130102000), older than B09
(20261130110000), with 0 realtime policies. So the unchanged script also built at that moment ("Built
pdes90_fix1_db from 48 migrations."). The bug returns whenever `postgres` holds the B09 policy again.
To reproduce without touching `postgres`, I ran a scratch copy of the script that dumps from a database
of my own that had been built from all migrations (so it had the policy).

## Tests run and result
All through the `heavy` gate where they are npm, vitest or build commands.

- Unchanged script, source = my database with the policy: FAIL, as in the brief.
  `ERROR:  schema "private" does not exist` / `Copying the managed schemas failed`
- Fixed script (scratch copy), same source: pass. `Built pdes90_fix1_repro from 48 migrations.`
- `TEST_DB_NAME=pdes90_fix1_db bash apps/api/scripts/test-db.sh`, run twice over the same database: pass, pass.
  `Built pdes90_fix1_db from 48 migrations.` (both)
- `WEB_TEST_DB=pdes90_fix1_web pnpm --filter @tonightly/web e2e:db`: pass.
  `Built pdes90_fix1_web: 315 places, 150 events (22.6 s).`
- Filter function on a made-up dump (multi-line policy with a `;` inside, policy comment, policy last before
  the footer, one `storage` and one `auth` policy): pass. All realtime policies and the comment dropped;
  `storage`, `auth`, ROW SECURITY and the footer kept.
- `TEST_DB_NAME=pdes90_fix1_api pnpm --filter @tonightly/api test`, full run: FAIL.
  `Test Files  7 failed | 21 passed (28)` / `Tests  24 failed | 278 passed | 8 skipped (310)`
- Rerun of privacy + wiring: pass. `Test Files  2 passed (2)` / `Tests  20 passed (20)`
- Rerun of the other five failed files: `Test Files  1 failed | 4 passed (5)` / `Tests  3 failed | 71 passed (74)`
- `linkouts.test.ts` with the ORIGINAL script (85061070): same 3 failures, same numbers.
  `Tests  3 failed | 22 passed (25)`

Not run: lint and typecheck (the change is one shell script), and a second full API run. No CI.

Set-up in this folder, nothing tracked changed: `pnpm install --frozen-lockfile --prefer-offline` (it ended
with ERR_PNPM_IGNORED_BUILDS for esbuild and sharp after adding the packages; I approved nothing), then
builds of `@tonightly/fixtures` and of `@tonightly/api` with its dependencies.

## Self-check against the brief
- Builds from zero, and again over it: yes, the first command run twice, both "Built ... from 48 migrations."
- Web `e2e:db` builds: yes, output above.
- Policy in the built database: yes. `select ... from pg_policies where schemaname = 'realtime'` returned
  `realtime | messages | plan_topic_members_listen` (1 row), both in my own database after the second run
  and in the one built from a source that already had the policy.
- A failed copy still stops the script: yes. The line is `pg_dump | without_realtime_policies | psql || { ...; exit 1; }`
  under `set -euo pipefail`, so a failure in any of the three stages fails the pipeline. Checked by pointing
  a scratch copy at a database that does not exist (first stage fails): `pg_dump: error: ... database
  "pdes90_fix1_missing" does not exist`, `Copying the managed schemas failed`, exit code 1. The last
  stage failing was seen in the reproduction (exit code 1).
- `TEST_DB_FROM_TEMPLATE=1` path: not edited (not run).
- `auth` and `storage`: the filter matches `Schema: realtime` only.
- Hand-over says finished and is committed: this file.

## Known limits
- The filter relies on the `-- Name: ...; Type: ...; Schema: ...` headers of `pg_dump` plain output. If a
  later `pg_dump` changed them, the policy would pass through and the build would fail loudly as before.
- Every realtime policy is left out. Today the only one the migrations know is B09's. A realtime policy
  added by hand, or by Supabase itself, would not reach the test database.
- Only policies are filtered. A future migration that puts a trigger on an `auth` or `storage` table,
  calling our own function, would break the copy in the same way. None does today.
- The fix was not run against a shared `postgres` that holds the policy, only against my stand-in.

## What is left or risky
- `apps/api/test/contract/linkouts.test.ts`, "counting once per user per target per day": 3 tests fail
  (expected 6 got 7, expected 30 got 21, expected 25 got 21). Not caused by this change; cause not looked into.
  Needs its own part.
- 21 other tests failed in the full run and passed when their files were rerun. Cause not established;
  other sessions were running tests on the server.
- `STATUS.md` not updated: it is outside the files this part may touch.
- I dropped my four `pdes90_fix1_*` databases at the end.

## Founder said
nothing
