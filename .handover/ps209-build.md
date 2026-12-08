Status: finished
Model and effort I ran as: Opus 5.5, medium

## What I did

Built plan/19 row 2.9, the import route for data Nilay collects himself, to the design in plan/20 (branch oracle/ps03). Work went in the brief's order, with a commit and push after each step:

1. Migrations S1 to S4, S9 and S10: the `own` source type, the `own_collected` licence (rank 7, last), `own_sources`, append-only `source_decisions` and `own_import_blocks`, the switch-on trigger (a named person and a reason of 10+ characters), and new run log modes.
2. The service `services/own-import` (package `tonightly_own`). It reads delivered folders only: `manifest.json` plus `data.jsonl`. Four format plug-ins (places, reviews, events, trends) read allow-listed keys only. A whole file is refused on a wrong hash or count, more than 5% broken records, or a personal-data key in a trend file. Each run is one transaction under a per-source lock. A dry run rolls back and keeps only its log. The run log holds counts and hashes only. The inbox folder is deleted after a successful run. The CLI covers source add/status/on/off, market, import, check, holds, purge, takedown item and drill. B27's pure code (`match`, `clean`, `hours`, `price`, `categories`, `jump_reasons`) is imported, nothing else.
3. Migrations S5 to S8, S11 and S12: the market switch (a city key wins over its country, a missing key means off), the ratings read policy, the own review-text switch (off by default), the hiding rule widened to own data, trend counts with `'*'` and no link, caches cleared at once on pause, purge or takedown, and `private.google_content_on()`.
4. Takedown and purge: `private.own_item_takedown` (place, event or trend) and `private.own_forget_place`. Then the admin console: the sources page now shows own sources with their markets, decisions and blocks. It has an own-item takedown form (`own.takedown`, for curator, ops or founder) and an own review-text switch (founder only, reason 10+ characters). Own sources need a 10-character reason on the sources page.
5. The 45 tests of section 7.3 under their names (see below). The drill command is `python -m tonightly_own drill <folder> --on-a-copy --by <founder id>` (copy databases only).

Choices C1 to C9 follow the design's recommendations: own data ranks last; review text is off by default; phone and WhatsApp are never read; new places wait for a person until the source is onboarded; trend files are counts only; the inbox folder is deleted after success; markets start off; credit names the platform; repo rule 1 is not edited. B27 stays off, and its switch and ours do not touch each other (test 33).

B26 check (the known limit in the brief): B26's writer publishes any `discovery_items` row with visibility `live`. Own events are written with decision `queue`, visibility `pending` and a `discovery_queue` row, so they publish only after a person decides in the console. They never publish on their own. `event_sources` rows appear only after B26 publishes.

## Files changed

- `.handover/ps209-build.md`
- `services/own-import/**`: new service, 45 files with samples and tests.
- `supabase/migrations/20261209100000_ps209_01_own_types.sql` to `20261209100006_ps209_07_own_admin.sql` (7 files)
- `supabase/tests/ps209_own_import_test.sql` (new) and `supabase/tests/001_coverage_test.sql` (three new function names on the app-callable list)
- `apps/admin/app/(console)/sources/page.tsx`
- `apps/admin/src/contract/admin.ts`
- `apps/admin/src/server/data.ts`
- `apps/admin/test/unit/contract.test.ts`, `apps/admin/test/db/actions.test.ts` and `apps/admin/test/db/rights.test.ts`

## Wiring files touched

- `apps/admin/src/contract/admin.ts`: new action `own.takedown`, and `switch.set` gains `own_review_text`.
- `apps/admin/src/server/data.ts`: `ownSourcesOverview`, called from `sourcesOverview`.
- `apps/admin/app/(console)/sources/page.tsx`: the own-data panel, the takedown form and the switch column.
- Not touched: `actions.ts` and `api/local.ts` (both are generic over the contract), the takedowns pages, `services/vendor-import/**` and `apps/api/src/config.ts`. The API has no Google key check today, so S12 is the SQL function plus the importer's refusal.

## Tests run and result

- `services/own-import`: `ruff check .` → "All checks passed!"; `ruff format --check .` → "24 files already formatted"; `python3 -m pytest -m "not db"` → "20 passed, 2 deselected". These ran on Python 3.13, not 3.12.
- `@tonightly/admin`: `pnpm --filter @tonightly/admin typecheck` → `tsc --noEmit` clean; `lint` → `eslint .` clean; `test` → "Test Files 3 passed (3), Tests 39 passed (39)".
- `pnpm install --frozen-lockfile` installed the packages but exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts). That was already the case before this branch.
- vendor-import was not changed, so its tests were not run.

Where each of the 45 tests lives:
- Python, in-memory store, all passing: 1, 2, 3, 4, 5, 7 (`tests/test_formats.py`); 8, 9 (`tests/test_delivery.py`); 11, 14, 15, 16, 17, 18, 34, 43, 44 (`tests/test_import.py`); 45 (`tests/test_network.py`).
- Python, marked `db`: 10 and 40 (`tests/test_db.py`). They skip without a database.
- pgTAP (`supabase/tests/ps209_own_import_test.sql`): 6, 12, 13, 19 to 26, 28 to 33, 35 to 39, 41 and 42.
- Admin database test: 27 (`curator_cannot_change_own_market` in `apps/admin/test/db/actions.test.ts`).

## Database tests owed

This container has no PostGIS, pgTAP or Supabase roles, and no Docker daemon. No migration or database test has run against Postgres. Run these on jenga-cloud:

1. `pnpm exec supabase db reset`, then `pnpm exec supabase test db`. This applies the 7 migrations and runs every pgTAP file, including `ps209_own_import_test.sql`, `b27_vendor_import_test.sql` and `001_coverage_test.sql`.
2. `pnpm --filter @tonightly/admin test:db`. This covers the new `own.takedown` gate in `rights.test.ts` and `curator_cannot_change_own_market`.
3. `cd services/own-import`, then `OWN_TEST_DB_URL=postgresql://…/tonightly_own_test python3 -m pytest -m db`, on a copy whose name starts with `tonightly_own`. This runs `test_error_midway_keeps_nothing` and `test_purge_proof_own_source`.
4. `cd services/vendor-import`, then `bin/run.sh --pytest -m db`. B27's functions were widened to `own_collected`.
5. The drill, on a copy only: `bin/run.sh drill samples/places-example --on-a-copy --by <founder id>`.

Expect a first round of fixes. The pgTAP file and the replaced functions were written against the migration text and never run.

## Self-check against the brief

- Only branch `claude/ps209-build-a1-a8prky` was pushed. No force-push, no merge, no deleted branches.
- Every commit carries the trailer. The check command printed nothing before each push.
- Commits use the "Jenga Labs" identity, with no AI credit line and no mention of the AI vendor.
- Files were written with Write or Edit only. Shell commands were plain, one per call. The one exception: early in this part I chained `ruff format . && ruff check . && git status` once.
- Migration names: the brief's pattern `20261209100000_ps209_NN_<name>.sql` would give all seven files the same version, which Supabase refuses. They run from `20261209100000_ps209_01` to `20261209100006_ps209_07`, so the step number sits in the version.
- `type='own'` and `licence_class='own_collected'` are used throughout, never vendor. B27's switch is not touched (test 33).
- No scraper, no fetch, no deploy, no live data, no messages, no secrets read. Test 45 checks that no HTTP client is imported and that nothing opens a socket.
- Only allowed files changed. Samples are made up, with `.example` addresses.
- Admin: switching a source on stays founder-only; the item takedown has the same roles as other takedowns.

## Known limits

- An event takedown cannot delete its copies in `discovery_history`. That table is append-only outside a purge, so the copies go with the source's purge.
- B25's search `bulk` rule counts only open and vendor data as bulk. New places from own data count as "new" there.
- `SourceType` in B26 has no `own` value, so own event payloads use `web_search`.
- Own trend rows use a single `'*'` voice key. `poster_voices` was widened to count those rows as voices.
- The API has no Google key check. S12 refuses in SQL (`private.google_content_on()`) and in the importer and `source on`, but `apps/api/src/config.ts` does not call it yet.
- The admin takedown form takes a place or event ID typed in; it has no picker.
- The rights tests in `001_coverage_test.sql` and the admin `rights.test.ts` were updated by reading, not by running.

## What is left or risky

- **For Nilay to confirm:** DECISIONS #46 says "venue facts and trend counts only", while plan/20 allows review excerpts behind a switch (C2). The code keeps excerpts off by default, and the switch is founder-only with a reason of 10+ characters. Nilay should confirm which rule stands, or keep the switch off.
- The database tests above are the main risk. In particular, the replaced functions (`recompute_place_fields`, `activity_recompute_fields`, `refresh_buzz`, `trending_inputs`, `b27_needs_hiding`, the excerpt read policy) must be run on the server.
- Step 2.13 (the takedown drill with 200 places, 300 excerpts, 40 events and 500 trend rows) is not done. The `drill` command is ready for it.

## Blocked on

Nothing. The database tests are owed to the server (see above).

## Founder said

nothing
