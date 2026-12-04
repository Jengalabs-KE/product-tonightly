Round: 1
Findings: 5
Blockers: 0
Majors: 1
Minors: 3
Lows: 1

Reviewed: `git diff 85061070...c36cae43` (oracle/pdes90 against main). Code change: `apps/api/scripts/test-db.sh`
(+11 −1). Hand-over: `.handover/pdes90-fix1.md`.

## Does it do what the goal says?

Yes. The goal is "the test database builds again when the shared `postgres` holds B09's realtime policy".
The copy of `auth`, `realtime` and `storage` now goes through an awk filter that drops every
`Type: POLICY; Schema: realtime` object and its `COMMENT`. Migration `20261130110000_b09_01_api.sql:319`
then creates `plan_topic_members_listen` itself, after `private.plan_topic_member` exists. Nothing extra
changed. The `TEST_DB_FROM_TEMPLATE=1` path is untouched, which is right (it copies `postgres` whole).

I ran the filter, copied word for word, over a made-up dump in the pg_dump 17 shape (`\restrict` header,
a storage policy, a realtime policy, its comment, an ACL after it, a multi-line realtime policy as the last
object before the footer, `\unrestrict`). Result: both realtime policies and the comment are gone;
the table, ROW SECURITY, the storage policy, the ACL, the footer and `\unrestrict` are kept. The output is
valid SQL. Error handling holds: the line runs under `set -euo pipefail`, so a failure in `pg_dump`, `awk`
or `psql` still reaches the `|| { ...; exit 1; }` branch.

I checked every migration for other objects in the three copied schemas (policies, triggers, functions,
tables, grants). Only B09's realtime policy exists today; B42 only inserts a storage bucket row, which a
schema-only dump does not copy. So the filter covers every current case.

Other callers of this script get the same fix: `services/vendor-import/bin/test-db.sh`,
`services/notify/scripts/db-create.sh`, the web `e2e:db` build (`apps/web/src/consumer/e2e/setup/build-db.ts`)
and `infra/staging/deploy.sh init`, which builds a new staging database with it. For staging this is still
right, because the migrations recreate the policy.

## Was round 1 earned? (decision 144 (6))

- Definition of done with a test per edge case: yes, as a self-check list in the hand-over, with a result
  for each item (build twice, web `e2e:db`, policy present after the build, failed copy still exits 1,
  auth and storage untouched).
- Full tests pasted: yes, but the full API run is red (24 failed, 3 of them every time in
  `linkouts.test.ts`, shown to fail the same way on main's script).
- Lint pasted: no. See finding 1.
- Builder's self-check: yes.

## Findings

1. [major] `.handover/pdes90-fix1.md:37` Lint and typecheck were not run ("the change is one shell script"),
   and the full API run is not green. The brief makes a missing full test or lint run a major on its own.
   The 3 `linkouts.test.ts` failures are shown to come from main, and the other 21 passed on rerun, so the
   risk to this change is low. Fix: run `pnpm --filter @tonightly/api lint` and `typecheck` plus
   `shellcheck apps/api/scripts/test-db.sh` on the server and paste the count lines. Log the
   `linkouts.test.ts` failures in `docs/OPEN-ITEMS.md` or as a new part, so they are not lost.
   This review ran `@tonightly/api` typecheck and lint and both pass (see Tests below), so what is left is
   shellcheck and a note on the red suite.
2. [minor] `apps/api/scripts/test-db.sh:68` The filter's edge cases (multi-line policy, the comment, policy
   last before the footer, storage and auth policies kept) were tested only on a scratch dump that is not
   in the repo. The next pg_dump upgrade or edit to this awk can break it with nothing to catch it. Fix:
   move the function to a small file (for example `apps/api/scripts/without-realtime-policies.awk`), check
   in a sample dump, and add a test that runs the filter over the sample and compares the output to an
   expected file. It needs no database, so it can run anywhere.
3. [minor] `apps/api/scripts/test-db.sh:70` Every realtime policy is dropped, not only the ones our
   migrations create. If Supabase ever ships a default realtime policy, or one is added by hand, the test,
   e2e and new staging databases will silently lack it, and tests will pass against a database that is
   not like the live one. Fix: drop only the policy names a migration creates (gather them with
   `grep -ohE "create policy [a-z_]+ on realtime\." supabase/migrations/*.sql`). Or, after the build, compare
   the realtime policy names in `$DB` with those in `postgres` and fail if any is missing.
4. [minor] `apps/api/scripts/test-db.sh:65` The same failure can come back from other object types:
   a trigger on `auth.users` or `storage.objects`, or a column default in those schemas, that calls a
   function in `public` or `private`. The hand-over names this, but nothing in the script warns the next
   person. Fix: say it in the comment ("if a migration adds any object to auth, realtime or storage that
   calls our own schemas, filter it here too"), or use the name-based filter from finding 3 for all object
   types that migrations create in these schemas.
5. [low] `apps/api/scripts/test-db.sh:71` A skipped object also eats the opening `--` line of the next
   object's header, so the piped SQL has uneven comment blocks. It is harmless (comments only), but the
   code comment "skipped whole, up to the next header" is slightly off. Fix: none needed, or say so in the
   comment.

## Notes (not findings)

- The brief points to a `## pdes90` section in `docs/design/FIX-SPEC-2026-12-04.md` on
  `oracle/plansy-design-audit-mac`. That file has sections `pdes01` to `pdes12` and System rules only; it
  has no `pdes90` section, and its design rules do not apply to a test database script. I reviewed to the
  goal line and the fix1 hand-over instead.
- After screenshots: none for pdes90 in `.shots/` (only `pui01` and `pui02`). None are needed: the change
  has no screen.
- Repo rules: no secrets, no personal data, no hard-coded paths (`$ROOT` and env names only), no workflow
  change, no AI vendor name in the commits or the script. Commits are by `jenga-cloud`.
- `STATUS.md` was not updated by the builder (outside its file list); the merge should add a line.

## Tests

- No test file in the diff. One is missing (finding 2).
- Database tests (`bash apps/api/scripts/test-db.sh`, the API suite, web `e2e:db`): not run. This cloud
  session has no Docker and no shared Supabase stack.
- Filter alone, over a made-up pg_dump 17 dump: pass (output checked by eye, as described above).
- Set-up: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (esbuild and sharp builds left
  unapproved), then `pnpm --filter "@tonightly/api^..." build` (geo, huddle-engine: Done).
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors, exit 0). A first run before the
  build failed only because `@tonightly/huddle-engine` and `@tonightly/geo` had no built types.
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no output, exit 0). ESLint does not read the shell script.
- `bash -n apps/api/scripts/test-db.sh`: pass (no syntax errors).
- `shellcheck`: not run, not installed in this session.
- Docker daemon: not running here (`docker ps` cannot reach `/var/run/docker.sock`), so no database test ran
  and none is counted as passed.

Tests: pass
Verdict: fix needed
