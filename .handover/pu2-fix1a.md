Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the earlier fix files (events, places switch, migration rename) with my own commit, then added the plan-keeps-its-places rule (`private.plan_kept_place`, used by `places_read`) with tests.
Fixed `db-unapply.sh`, `b08-suite.sh` and the two old file-name mentions.
Files changed: apps/admin/README.md; apps/admin/app/(console)/quality/sources/page.tsx; apps/admin/src/lib/sourcequality.ts; apps/admin/scripts/db-unapply.sh; apps/admin/scripts/b08-suite.sh; apps/admin/test/db/sourcequality.test.ts; supabase/migrations/20261209130500_pu2_01_source_quality.sql (renamed from 130000); supabase/tests/001_coverage_test.sql; .handover/pu2-fix1a.md
Wiring files touched: apps/admin/scripts/db-unapply.sh, apps/admin/scripts/b08-suite.sh (db-apply.sh unchanged: it globs `*_pu2_*.sql`)
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. "Test Files 5 passed (5) / Tests 86 passed (86)"
- `pnpm --filter @tonightly/admin typecheck`: pass (no output after `tsc --noEmit`)
- `pnpm --filter @tonightly/admin lint`: pass (no output after `eslint .`)
- `bash -n` on db-unapply.sh, b08-suite.sh, db-apply.sh: pass
- Smoke on a throwaway plain Postgres 16 with stub tables (only the new `plan_kept_place` function and `places_read` policy, not the whole migration): member of the plan that pitched the place = 1 row (the staff-hidden place a2 not shown); member of another plan = 0; stranger = 0; signed out (anon) = 0. The full migration SQL and the new database tests were NOT run (no Supabase stack here).
- `git ls-tree` of migrations: only `20261209110000_ps2011_01…` and `20261209130500_pu2_01_source_quality.sql` are in the 2026120911–13 range; the old `130000` file is gone.
- `git log --all --name-only -- 'supabase/migrations/*20261209130500*'` after `git fetch origin`: only this branch and `origin/mac/pu2-fix1-a1` (the earlier attempt of this same part). No other branch uses it.
- Part-Token check: prints nothing.
Findings:
1. Events (major): `events_read` and `private.event_is_live` need a live source; grant list updated. Tests: the two event tests in sourcequality.test.ts (owed).
2. Places (major): trigger hides sole-source places and shows them again (copied). New: `private.plan_kept_place(uuid)` (security definer, anon + authenticated may run it) used by `places_read`. A hidden place stays readable to approved members of a plan that has an ACTIVE pitch for it, or a booking for it. It must still be in `private.source_switched_off_places` and hidden, with no takedown hold and no live merge, so a staff-hidden or taken-down place stays hidden for members too. Tests (owed): member reads; stranger, signed-out and other-plan member do not; withdrawn pitch does not keep, a booking does; staff-hidden and takedown-held stay hidden. "Known limit" comment replaced.
3. Migration version (major): single file `20261209130500_pu2_01_source_quality.sql`, README and sourcequality.ts line 4 name it.
4–7. GAP tests are real tests (no "GAP" left: grep prints nothing), freshness uses fetch-time columns, trend-table indexes, label "Rows stored (all tables)": all copied from the earlier branch; unit tests pass.
Where else the plan member can now see the hidden place: only `public.places` rows through `places_read` (and any view or join that reads `places` as the member, e.g. `plan_pitches` joins done in the API with the member's token). Other read paths still treat the place as hidden (see Known limits).
db-unapply.sh / b08-suite.sh, object by object (migration object: what the script does):
- views admin_source_quality, admin_source_quality_areas: dropped (as before)
- table private.source_switched_off_places: places it hid are first set live again (same guards as the switch), then the table is dropped (db-unapply only; b08-suite runs in a rolled-back transaction)
- trigger sources_pu2_switched: dropped
- functions pu2_source_switched, pu2_show_again, place_source_off, plan_kept_place, event_source_live, source_quality_extra: dropped (the last was not `admin_*`, so the old loop missed it)
- policy places_read: put back as B08 wrote it (`listing_status = 'live' or private.is_staff()`)
- policy events_read: put back as B08 wrote it (same shape)
- function private.event_is_live: put back to B08's body (live listing only)
- five optional trend-table indexes `*_pu2_source_idx`: dropped
Database tests owed (server gate, where Docker and Supabase are):
- `pnpm --filter @tonightly/admin test:db -- test/db/sourcequality.test.ts test/db/quality.test.ts test/db/rights.test.ts`
- pgTAP `supabase/tests/001_coverage_test.sql`
- `apps/admin/scripts/b08-suite.sh`
- Also owed: re-check the two tests the earlier attempt saw fail (rights.test.ts "the app roles can call no admin function…" and the trend-counts test in sourcequality.test.ts). Treat them as unproven; I could not run them.
Self-check against the brief:
- Paused/opted-out source events do not show; other live source or no source row stays: SQL reviewed, tests exist, not run (owed).
- Sole-source place hidden and back on resume; staff-hidden stays hidden: SQL reviewed, tests exist, not run (owed).
- Plan members keep the place; others do not: SQL smoke-tested on plain Postgres with stubs (pass); full tests owed.
- Migration file alone and unused by other branches: shown above.
- Unapply removes or restores everything: list above, `bash -n` passes.
- No gap asserted as passing; label right: grep "GAP" prints nothing; unit tests pass.
Known limits:
- Other read paths that call `private.place_is_live` (ratings, photos, external ids, activities, saved lists and similar) still treat the hidden place as gone for plan members. `place_is_live` is defined in `supabase/migrations/20261130100200_b08_03_places.sql`, outside my list. Fix for a later part: in a new migration, make `place_is_live(p)` return true also when `private.plan_kept_place(p)` is true.
- Places hidden by the vendor rule (B27, not in `source_switched_off_places`) are not kept for plans.
- Only active pitches and bookings count as "chosen"; plan winners are read through the winning pitch.
- Events chosen by plans: not in scope (the brief asks for places); a plan's pitched event from a paused source drops out.
What is left or risky: The new SQL and database tests have not run against a real database; the test fixtures assume the plan trigger adds the organiser to `plan_members` and `bookings` accepts the columns used in actions.test.ts. If a database test fails on a fixture column, fix the fixture, not the rule.

## Founder said
nothing
