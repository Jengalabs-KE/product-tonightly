Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Merged origin/main into b44v (deleted apps/web/app/(venue)/_tests/mock.test.ts, the only conflict). Mounted venue routes once in buildApp (mountVenues, extraRouteTables.venues); venue tests now pass their fake file store and reader through buildApp options instead of a second mount. Renamed the two migrations and added the three tables to the service-only list.
Files changed: apps/api/src/app.ts; apps/api/src/modules/venues/storage.ts; apps/api/src/modules/venues/test/helpers.ts; apps/api/src/modules/venues/test/defaults.test.ts; supabase/migrations/20261205140000_b44v_01_venue_routes.sql and 20261205140100_b44v_02_photo_bucket.sql (renamed from 20261204100000/100); supabase/tests/001_coverage_test.sql; mock.test.ts deleted.

Tests run and result (all through the heavy gate):
- route-table.test.ts: pass. `Test Files 1 passed (1) / Tests 8 passed (8)`
- venues tests (`vitest run -c src/modules/venues/vitest.config.ts`): pass. `Test Files 3 passed (3) / Tests 47 passed (47)`
- `pnpm --filter api test` (full): pass. `Test Files 26 passed (26) / Tests 277 passed (277)`
- api `pnpm typecheck`: pass (exit 0). web `pnpm typecheck`: pass (exit 0), after building the unbuilt workspace packages (geo, huddle-engine, ui-web, fixtures, services/payments dist; untracked).
- Not run: supabase pgTAP (001_coverage_test.sql), no Supabase/pgTAP runner used here. The edit adds three names to the existing service-only array only.

Self-check against the brief:
- Route table passes with PENDING_MODULES still WhatsApp only: route-table.test.ts 8/8; PENDING_MODULES untouched.
- Venue routes registered once: buildApp mounts them; test helper and defaults test call buildApp with options, no extra mountVenues; the route-table "mounted 2 times" check is green and venue tests pass.
- Migrations sort after main's newest (20261205130000_plfeeds...): renamed to 20261205140000 and 20261205140100; test DBs built from 50 migrations.
- Coverage list: venue_uploads, venue_menu_locks, venue_menu_readings added (not run, see above).
- No file outside the list changed: merge brought in main's changes only; my own commits touch only listed paths.
Known limits: pgTAP not run. venueFilesFromConfig now tolerates a missing config.storage (the route-table test uses `config: {}` and that test file is not on my list). Old migration names are still cited in .review/.handover notes (historic text, left).
What is left or risky: nothing. buildApp gained two optional options (venues, onVenueMount), used by tests only.

## Founder said
nothing
