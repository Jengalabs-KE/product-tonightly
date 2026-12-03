Status: finished
Model and effort I ran as: fable, high

What I did:
- Link-out tracking is now served by `buildApp`: `mountLinkouts(app, deps)` runs before `mountRoutes`, and the new `linkoutRoutes` table (three routes) is in `extraRouteTables.linkouts`.
- The two tables come from a new migration, a byte-for-byte copy of `linkouts.sql` (which is unchanged); the coverage test lists both tables as service-only.
- The database test now uses the real wiring (no manual SQL load, no manual mount); new tests keep the migration, the contract table and the code in step.

Files changed:
- apps/api/src/modules/linkouts/contract.ts (new)
- apps/api/src/modules/linkouts/index.ts (re-exports `linkoutRoutes`; header comment updated)
- apps/api/src/app.ts
- supabase/migrations/20261205140000_lo_01_linkout_counts.sql (new; sorts last, after 20261205130000_plfeeds_event_collections.sql)
- supabase/tests/001_coverage_test.sql
- apps/api/test/contract/linkouts-db.test.ts
- apps/api/test/contract/linkouts.test.ts
- apps/api/test/route-table.test.ts
- .handover/pllomount-mount.md

Wiring files touched:
- apps/api/src/app.ts: one import line, one line in `extraRouteTables`, one `mountLinkouts(app, deps)` line in `buildApp`.
- supabase/migrations/20261205140000_lo_01_linkout_counts.sql: new file, same bytes as `linkouts.sql`.
- supabase/tests/001_coverage_test.sql: `linkout_daily` and `linkout_seen` added to the service-only list (the check is an exact set match, so it needs them).

Tests run and result (all through the heavy gate, private database `pllomount_api_test`):
- `TEST_DB_NAME=pllomount_api_test bash apps/api/scripts/test-db.sh`: pass.
  `Built pllomount_api_test from 49 migrations.`
- `TEST_DB_NAME=pllomount_api_test TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/pllomount_api_test pnpm --filter @tonightly/api test`: pass.
  `Test Files  28 passed (28)`
  `Tests  316 passed (316)`
  `Duration  138.43s`
- The three link-out files on their own (route-table, linkouts, linkouts-db): pass.
  `Test Files  3 passed (3)`
  `Tests  47 passed (47)`
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no findings).
- Coverage pgTAP, on a fresh rebuild of the private database only:
  `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/pllomount_api_test supabase/tests/001_coverage_test.sql`: pass.
  `Files=1, Tests=1480 ... Result: PASS`

Self-check against the brief:
- The three link-out routes are served by `buildApp`, once each: `route-table.test.ts`, new test "link-outs: the redirect and the two staff reads are in the table, once each..." counts each of the three exactly once on `buildApp(fakeDeps)`; the main test still finds no route mounted twice. `fakeDeps` has an empty `db`, so mounting touches no database.
- `extraRouteTables.linkouts` lists exactly those routes: the same new test compares the table to the three routes; the main route-table test returns no problems, so "mounted but in no contract" and "not mounted" are both empty.
- The migration builds `linkout_daily` and `linkout_seen` from zero: test-db.sh built the database from 49 migrations (48 before), and `linkouts-db.test.ts` no longer loads the SQL itself, so its inserts and reads only work because the migration made the tables.
- The migration's SQL equals `linkouts.sql`: `linkouts.test.ts`, "the migration holds the same SQL as the module's linkouts.sql" (exact text match, and only this migration creates the two tables).
- Through `buildApp` on the real database a tap is counted and staff read the counts; signed-out gets 401 and a member 403: `linkouts-db.test.ts` uses `testEnv().app` (built by `buildApp`) with no manual mount. "place and event links come from the record" taps and reads the counts as staff (the answer is parsed with the contract's `LinkoutCounts`); "staff only" checks 401 and 403 on both the place and the event read.
- App roles cannot read or write the two tables: new case in `linkouts-db.test.ts` (select, insert, update, delete as anon and as a signed-in user all give 42501; row-level security is on; the service role can read), and the coverage pgTAP file passes with both tables in the service-only list.
- The hand-over says `Status: finished` and is committed: this file.

Known limits:
- The API suite reads its database from `TEST_DATABASE_URL`, not `TEST_DB_NAME` (`apps/api/test/helpers.ts` line 13). With only `TEST_DB_NAME` set, the build goes to the private database but the tests run on the shared `tonightly_api_test`. I set both, as shown above.
- The contract table documents the routes; no binder enforces it. `mountLinkouts` keeps its own handlers. Tests tie the two together (same kinds, targets, map and ride names; every route in the table is served; real answers parse with `LinkoutCounts`).
- The table says what the code does, which differs from other tables in three small ways: a bad kind, target or id on `/out` answers 404, not 400; all three routes use the `read` limit counted per IP, also for signed-in staff (not the `staff` class); any staff role may read the counts.
- The migration keeps the header comment from `linkouts.sql` ("The integrator copies this file to ..."), because the two files must hold the same text.
- I ran only `001_coverage_test.sql` from the pgTAP suite, not the other pgTAP files.
- Set-up I needed in this folder, none of it committed: `pnpm install` (no `node_modules` at start) and a build of `@tonightly/huddle-engine` and `@tonightly/geo` (the API typecheck needs their `dist`).
- The private database `pllomount_api_test` is still on the local server. It can be dropped.

What is left or risky:
- The migration is not applied to any shared, staging or live database; that happens when it is merged and deployed.
- The held b44v venue-routes work also edits `apps/api/src/app.ts`; expect a small merge conflict at the import list, `extraRouteTables` or the mount lines. Nothing was copied from it.
- No app screen sends people through `/out` in this part; this part only makes the API serve it.

## Founder said
nothing
