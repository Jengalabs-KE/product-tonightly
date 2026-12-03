Status: finished
Model and effort I ran as: fable, medium

What I did:
- The 17 venue routes are now mounted once, in `buildApp`. The venue tests no longer mount them a second time.
- The two b44v migrations now sort after main's newest. The three venue tables are in the service-only list.
- Review round 3 major 1 is fixed: the admin seed's venue_page takedown row has place_id, requested_by and venue_kind.

Base: the branch was at 6cba83d9 when I started, behind 8b4c03da. I fetched `oracle/b44v` and fast-forwarded to
8b4c03da (no merge commit). Nothing was pushed (the brief's first paragraph: commit only).

Files changed:
- apps/api/src/app.ts
- apps/api/src/modules/venues/storage.ts
- apps/api/src/modules/venues/test/helpers.ts
- apps/api/src/modules/venues/test/defaults.test.ts
- supabase/migrations/20261205140000_b44v_01_venue_routes.sql (renamed from 20261204100000_, contents unchanged)
- supabase/migrations/20261205140100_b44v_02_photo_bucket.sql (renamed from 20261204100100_, contents unchanged)
- supabase/tests/001_coverage_test.sql
- apps/admin/scripts/seed.ts
- .handover/b44v-routes2.md (new)

Wiring files touched: apps/api/src/app.ts; supabase/migrations (two renames)

Tests run and result (all on 3 Dec 2026, on the server, each on its own database built from all 50 migrations by
`apps/api/scripts/test-db.sh`; the shared `postgres` database was not reset or changed):
- `pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts` before the change: fail, as the brief says.
  `Tests  1 failed | 7 passed (8)`, 17 lines "module venues: <METHOD path> is not mounted".
- The same after the change: pass. `Test Files  1 passed (1)` / `Tests  8 passed (8)`
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/venues/vitest.config.ts`: pass.
  `Test Files  3 passed (3)` / `Tests  47 passed (47)`
- `pnpm --filter @tonightly/api test`: pass, first run (the chat limit test did not need a re-run).
  `Test Files  28 passed (28)` / `Tests  310 passed (310)`
- `pnpm --filter @tonightly/admin test`: pass. `Test Files  2 passed (2)` / `Tests  21 passed (21)`
- `pnpm --filter @tonightly/admin test:db` (with ADMIN_TEST_DB_URL set to my own clean database): pass.
  `Test Files  4 passed (4)` / `Tests  99 passed (99)`
- `supabase test db --db-url <my own clean database>`: pass, every file ok, 001_coverage_test.sql included.
  `Files=23, Tests=2691` / `Result: PASS`
- `pnpm --filter @tonightly/api typecheck` and `lint`: pass (no output from tsc or eslint).
- `pnpm --filter @tonightly/admin typecheck` and `lint`: pass (no output from tsc or eslint).
- `pnpm --filter @tonightly/admin seed` on a fresh database (ADMIN_SEED_DB_URL), run twice: pass both times.
  `Seeded: 4 staff, 1 member, 41 places, 12 events, 70 queue items, 4 takedowns, 3 reports, 2 claims, 3 bookings.`
  The b21 scripts did not need a separate step: the b21 migration is one of the 50 already applied.
- Not run: the admin browser tests (they need an access gateway and a mail server; the brief says not to require
  them). No GitHub Actions were run or changed.

Self-check against the brief:
- The 17 venue routes are mounted, each once, with `PENDING_MODULES` still WhatsApp only: route-table.test.ts passes
  8 of 8 (it fails on a route mounted twice and on an unmounted module); `PENDING_MODULES` is unchanged and the test
  file is unchanged.
- The venue tests do not mount the routes a second time, and no-Storage uploads still answer 503: `mountVenues` is
  now called only in app.ts (grep over apps/api/src and apps/api/test); the venue suite passes 47 of 47, including
  "with no Storage, uploads answer 503".
- `buildApp` with `config: {}` does not throw: route-table.test.ts builds the app that way and passes
  (`venueFilesFromConfig` now reads `deps.config.storage ?? {}`).
- Both b44v migrations sort after main's newest and apply on a fresh database: they are now 20261205140000 and
  20261205140100; main's newest is 20261205130000_plfeeds_event_collections.sql and nothing newer has arrived. Four
  fresh databases were built from all 50 migrations without an error.
- The three venue tables are in the service-only list: 001_coverage_test.sql is ok in `supabase test db`.
- The admin seed runs and its venue_page row has the three columns: the brief's query on the seeded database gave
  `venue_page | t | t | remove_event` (one row).
- Running the seed a second time succeeds and adds nothing: second run printed the same "Seeded:" line; row counts
  before and after were the same (takedown_requests 4, places 41, events 12, users 8, venue_claims 2, takes 3,
  bookings 3).
- The full API suite passes: 310 of 310.
- The hand-over says `Status: finished`: this file, committed (not pushed, as this session's rules say).

Known limits:
- The seed and the admin database tests were checked on my own fresh databases, not on the shared `postgres`
  database. The shared one may not have the b44v migrations yet; the seed's new columns need b44v_01 there.
- My first two route-table runs used the default test database name, so they rebuilt the shared
  `tonightly_api_test` database. Later runs used my own databases (tonightly_b44v_r2, _r2seed, _r2tap), which I
  dropped at the end.
- Any database that already applied the b44v migrations under their old names (20261204100000, 20261204100100)
  needs a rebuild or a reset; the contents are the same, only the names changed.

What is left or risky:
- Review round 3 major 2 (staff cannot open claim documents) is still open. It was not in this part and I did not
  build it.
- The admin browser tests (specs/ and claims.spec.ts) were not run. Round 3 asked for them to be run once the seed
  is fixed; that still needs the access gateway and the mail server.
- Older documents still name the migrations by their old file names: .review/b44v-r1.md, .review/b44v-r2.md,
  .review/b44v-r3.md, .handover/b44v-fix1.md, .handover/b44v-routes.md. They are outside my file list and are a
  record of the time, so I left them.
- `apps/api/src/modules/venues/index.ts` has a doc comment that still says to add `mountVenues(app, deps);` to
  app.ts. It is done now; the comment is harmless and I left it to keep the change small.

## Founder said
3 Dec 2026 15:11 UTC, typed in this session: "Please finish: write .handover/b44v-routes2.md with Status: finished (or blocked, with why), listing what you changed, the test counts and the shared test database note, then commit, and end."

What I changed because of it: nothing in the code. This file already had `Status: finished`, the changed files, the
test counts and the shared test database note (under "Known limits"); I added these words and committed again.
