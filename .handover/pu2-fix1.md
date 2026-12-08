# pu2-fix1 hand-over (Mac seat A, run pu2-fix1-a1)

Status: finished

Model: opus, effort high. Branch: mac/pu2-fix1-a1, from origin/oracle/pu2. Fixes .review/pu2-r1.md.

## Findings and fixes
1. [major] Events: new `private.event_source_live(event)`, which is true while one of the event's sources is neither paused nor opted out, or while the event has no source row. `events_read` and `private.event_is_live` (event sessions) now need it. Staff still see every event. Added to the grant list in supabase/tests/001_coverage_test.sql. The GAP test is now two real tests: the event hides on pause and comes back on resume; an event with no source row stays, and so does one that another live source found.
2. [major] Places: new trigger `sources_pu2_switched` for every source that is not a vendor (vendor sources keep B27's rule). Pausing or opting out a source hides each live place whose name came only from paused or opted-out sources, and records it in `private.source_switched_off_places`. Turning a source back on shows those places again, except one that still has no live name source, is under a takedown hold, or was merged away (the same rules as B27's show-again). Tests: hide then show; a place that another live source names stays live; a place that staff hid stays hidden. Default applied (no blocking question): like B27, a hidden place also drops out of plans that chose it, because `places_read` shows live places only. The review's "keep it visible inside plans" would need a change to the places policy. That is left as an open point for the reviewer or Nilay.
3. [major] Migration renamed to `20261209130500_pu2_01_source_quality.sql`. No other branch on origin uses that version (I checked every remote branch). The harness matches `_pu2_` by pattern. scripts/db-apply.sh, db-unapply.sh and b08-suite.sh do not exist on this branch.
4. [minor] Both GAP tests are now real tests (see 1 and 2). No test asserts a gap any more.
5. [minor] Freshness now uses fetch-time columns only: place_field_values.fetched_at, place_sources.fetched_at, event_sources.last_checked, buzz_observations.observed_at and the optional trend tables. The other tables count towards rows stored only. The freshness test now adds a newer photo and checks that it does not move the time.
6. [minor] A DO block indexes `source_id` on each optional trend table that exists. Known limit: a table that another branch adds later gets no index from here.
7. [low] The column is now "Rows stored (all tables)".

## Also fixed (found while running the tests)
- The view called `private.admin_source_extra_newest`, which was revoked from `authenticated`. A function's execute right is checked against the caller, not the view owner, so every staff read of `admin_source_quality` failed with "permission denied". This also failed on unchanged oracle/pu2. Fix: the helper is renamed `private.source_quality_extra` (rights.test forbids any app-callable `private.admin_*`), granted to `authenticated`, and answers zero to anyone who is not staff. It is in the coverage grant list, and the old name is dropped.

## Tests (raw, run under the heavy lock against supabase_db_tonightly)
`pnpm exec vitest run --project db test/db/sourcequality.test.ts test/db/quality.test.ts test/db/rights.test.ts`
```
     × the app roles can call no admin function; the service key can call only the actions 8ms
     × trend counts: a paused source's rows are refused, and its counts no longer feed the hourly buzz 27ms
 Test Files  2 failed | 1 passed (3)
      Tests  2 failed | 72 passed (74)
```
Unchanged origin/oracle/pu2, same command: `      Tests  9 failed | 62 passed (71)`
The 2 failures that remain also fail on the unchanged branch. Neither comes from this change: rights.test reports `admin_trending_decide` not callable by the service key, and the trend-counts test stays at 0 after `ranking.refresh_buzz()`. Both point to the shared DB container missing the trending work, not to pu2.
Unit: `pnpm exec vitest run --project unit test/unit/sourcequality.test.tsx`
```
 Test Files  1 passed (1)
      Tests  30 passed (30)
```
`tsc --noEmit` for apps/admin: no errors. eslint on the page and the db test: no output.
Not run: supabase/tests/001_coverage_test.sql (pgTAP). It needs the full migration set applied to a database, so it gates on the server.

## Files
supabase/migrations/20261209130500_pu2_01_source_quality.sql (renamed), supabase/tests/001_coverage_test.sql, apps/admin/test/db/sourcequality.test.ts, apps/admin/app/(console)/quality/sources/page.tsx, apps/admin/README.md (helper name), .handover/pu2-fix1.md.
