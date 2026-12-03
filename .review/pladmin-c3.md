Check: 3
Fixed: 1
Still open: 0
1. [fixed] 1 apps/admin/e2e/collections-publish.spec.ts:59 Round 2 major 1 (queue keyboard e2e and collections spec never run, no output pasted). Both suites now have pasted runs from the server (jenga-cloud, 3 Dec, quoted by the brief): queue keyboard e2e `13 passed (3.0m)` (fixe) and `13 passed (2.9m)` (fixf); collections spec `5 passed (56.8s)` (fixe, old spec) and `5 passed (51.0s)` (fixf, with the exact spec change that fixg committed). The spec change is a real fix, not just a longer wait. Test 1 used to accept any `admin.collection.define` row from the last 5 minutes, so an old row could pass it. Now it polls for a row written after `clickedAt` (the click time minus 2 s). Test 4 still asserts exactly one `admin.collection.publish` row whose `target_id` is this run's collection id. That id is new every run: setup deletes the `new-this-month` row and `admin_collection_start` inserts a fresh one. So the row it finds was written by this run's publish click.
Tests: pass

## What I ran and what I only read

Ran (cloud container, branch at 8d3188a = oracle/pladmin 4f9ba19a plus my two files). The database was a
throwaway Postgres 16 on 127.0.0.1:54422 with PostGIS 3.4 and pgvector 0.6 from apt, plus my own small stand-ins
for Supabase roles, auth, storage, vault and realtime (in my scratchpad, not committed). 40 of the 43 migrations
loaded. The 3 B25 search files did not load (they need pgvector 0.7+ and `hnsw.iterative_scan`); B25's first file
loaded with `sparsevec` swapped for `text`. I used two databases: `chk_plain` (no collections SQL) and `chk_coll`
(with `apps/admin/src/collections/sql/b21_02_collections.sql` loaded).

- `pnpm install --frozen-lockfile`: ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), as the brief expected.
- `pnpm --filter @tonightly/admin test:db` on `chk_coll` (collections SQL loaded): `Test Files  4 passed (4)` /
  `Tests  99 passed (99)`.
- The same on `chk_plain` (no collections SQL): `Test Files  4 passed (4)` / `Tests  99 passed (99)`.
- Red before: the rights test with the old line (`toBe(actionFns.has(f.name))`, in a temporary copy that I then
  deleted) on `chk_coll`:
  `AssertionError: private.admin_collection_add(uuid,uuid,uuid,text[]): expected true to be false` at line 95,
  `Tests  1 failed | 30 skipped (31)`. This is the same red line the server saw at `rights.test.ts:92`.
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts` on `chk_plain` (clean):
  `Test Files  5 passed (5)` / `Tests  78 passed (78)`.
- `pnpm --filter @tonightly/admin typecheck`: `tsc --noEmit`, exit 0. `lint`: `eslint .`, exit 0.
- NOT RUN: both Playwright suites. There is no Supabase stack (auth, PostgREST, mail inbox) in this container, and
  the brief says they are not a gate in the cloud. My verdict on the major rests on the pasted server runs plus my
  reading of the spec.

Read: `.review/pladmin-c2.md`, `.handover/pladmin-fixg.md`, `git diff b8d0ee01 4f9ba19a`,
`apps/admin/e2e/collections-publish.spec.ts`, `apps/admin/e2e/collections-setup.ts`,
`apps/admin/e2e/collections.config.ts`, the grants at the end of `b21_02_collections.sql`,
`apps/admin/src/collections/contract.ts`, `apps/admin/test/collections/harness.ts`.

## The rights test

The rights test (`apps/admin/test/db/rights.test.ts:85-102`) is not weakened. Here is what I checked:
- The only change to the service-key rule is `|| collectionFns.has(f.name)`. `collectionFns` holds exactly the six
  `sql.fn` names in `collectionActions`: define, start, add, remove, publish, unpublish.
- `expect(f.app, f.sig).toBe(false)` is unchanged. It still runs for every `private.admin_%` function, so anon and
  authenticated may run none of them.
- The new "all six or none" block only adds a check.
- The database agrees. On `chk_coll`, `has_function_privilege` for the 13 collection and venue functions:
  service_role true for the six actions only. It is false for `admin_collection_def`, `_never_check`,
  `_problems`, `_manual_keys`, `_member_ids`, `admin_venue_key` and `admin_venue_opted_out`. anon,
  authenticated and public are false for all 13.
- Two probes, both caught by the new test, then undone:
  - I granted service_role `admin_venue_opted_out`. The test failed: `private.admin_venue_opted_out(uuid):
    expected true to be false` at line 95.
  - I granted authenticated `admin_collection_publish`. The test failed: `private.admin_collection_publish(uuid,uuid):
    expected true to be false` at line 94.

## The red collections vitest in fixf

It passes on a clean database (78/78 above). I also reproduced the red. I made a copy of `chk_coll` and added a single
`curated_collections` row with slug `new-this-month`. That is the row the browser flow leaves behind: its test 5
unpublishes the collection but keeps the row. The db project then gave `Tests  19 failed | 26 passed (45)`. Every
failure is `collection.start as curator failed: conflict this collection is already started`. That is the same
count of 19 that fixf saw on the shared database after its e2e runs. So fixf's red came from seeded state, not from
the fix. See the first note below.

## Notes (new, not from the fix; none starts a round)

- [minor] apps/admin/test/collections/harness.ts:40 The collections db tests are not self-contained on the shared
  local database. That database is their documented target (127.0.0.1:54422), and the browser flow writes to it.
  After `playwright test -c e2e/collections.config.ts` leaves the `new-this-month` row, 19 of the 45 db tests fail
  with "this collection is already started". That is a false red on a correct build. Fix: in `CollectionsDb.open()`,
  delete the `curated_collections` rows the tests start, inside the rolled-back transaction. Or start the tests on
  their own slugs.
- [low] apps/admin/e2e/collections-publish.spec.ts:59 `clickedAt` is the test runner's clock minus 2 s, and it is
  compared with the database's `now()`. That is fine while both run on the same machine, as on jenga-cloud. If the
  database ran on another host with its clock more than 2 s behind, a correct run could time out. No change is
  needed for the local stack.
- Known and unchanged: the rights test matches functions by name, not by full signature (fixg's hand-over says so).
