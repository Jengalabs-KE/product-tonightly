Status: finished
Model and effort I ran as: sonnet, high

## What I did

I added the good-for database schema as one new migration, with tests.

- The ten tags. Four are new (`birthdays`, `work-drinks`, `cheap-eats`, `quiet-talk`), added once each. Six reuse an existing tag. A guard in the database refuses any good-for tag on the sensitive list or the never-tag list.
- Settings `goodfor` and `goodfor.families` hold the doc 21 values. Both are staff-only.
- `good_for_evidence`: counts, links and dates. A voice is a keyed fingerprint, never a name. No app role reads or writes it.
- `good_for_levels`: the public reads only a shown Fact, Checked, Strong or Likely of a live item and an enabled tag.
- `good_for_reports` (a reporter reads their own; curator, ops and founder read all) and `good_for_samples` (no app role).
- The one write door, `ranking.goodfor_evidence_write(batch)`. It refuses a row that carries text, a Google source or link, a paused or opted-out source, a family that is switched off, a future date, or a venue-says row with weight.
- The public sheet, `ranking.goodfor_evidence_public`. It returns counts, links and dates, and nothing for a tag that is not shown.
- Report functions (add, withdraw, 180-day sweep). A duplicate report adds no row.
- Admin functions `admin_goodfor_decide`, `admin_goodfor_list` and `admin_goodfor_sample`. Each is service-key only, checks the staff role, and writes one audit row (none when refused).
- Hooks:
  - a source purge deletes its evidence and hides the levels that rested on it;
  - removing a place or event deletes its evidence, reports, samples and levels;
  - a deleted Take, a non-live Take, a tag taken off a Take, or an author who shows Takes to friends only removes that evidence;
  - account deletion removes reports, with evidence handled for both Take choices (see Known limits);
  - the nightly `retention_sweep` gains a `good_for_reports` step.
- The view `wh_export.good_for_levels`: item, tag, level and counts only.

## Files changed

- `supabase/migrations/20261208123000_pbp41b_01_good_for.sql` (new)
- `supabase/tests/pbp_good_for_test.sql` (new, 358 checks)
- `supabase/tests/001_coverage_test.sql` (table lists and one fixture row)
- `supabase/tests/012_deletion_test.sql` (good-for report and evidence checks)
- `supabase/README.md` (Good-for note)
- `packages/ranking/sql-tests/b25_001_rights_test.sql` (service-key function list)
- `.handover/pbp41b-build.md`

## Wiring files touched

None outside the allowed paths. No existing migration was edited. `ranking.goodfor_*` and `private.admin_goodfor_*` are new. `private.retention_sweep` is redefined with `create or replace` in the new file (one step added; a diff against the old body shows only that step).

## Tests run and result

How the database was built: Postgres 16 in the container, with stand-in `auth`, `vault`, `realtime` and extension schemas, roles `anon`, `authenticated`, `service_role`, and every migration in `supabase/migrations` applied in order. This is not a real Supabase stack. Each test file was run with `psql -v ON_ERROR_STOP=1` from a copy of its folder, and `ok` / `not ok` lines were counted.

Before my migration (baseline): supabase/tests 3038 checks, 0 failed; ranking sql-tests 213 checks, 0 failed.

After, all of `supabase/tests`:

```
pass 001_coverage_test.sql: 1533 checks
pass 002_people_places_test.sql: 71 checks
pass 003_plans_bookings_payments_test.sql: 96 checks
pass 004_takes_audit_test.sql: 58 checks
pass 005_purge_drill_test.sql: 72 checks
pass 006_data_rights_retention_test.sql: 70 checks
pass 007_site_forms_test.sql: 37 checks
pass 008_profile_guards_test.sql: 25 checks
pass 009_plan_privacy_test.sql: 15 checks
pass 010_purge_guard_test.sql: 25 checks
pass 011_field_provenance_test.sql: 13 checks
pass 012_deletion_test.sql: 49 checks
pass 013_payment_guards_test.sql: 20 checks
pass 014_small_guards_test.sql: 18 checks
pass 015_b09_api_test.sql: 35 checks
pass b22_whatsapp_test.sql: 111 checks
pass b27_vendor_import_test.sql: 43 checks
pass b30_takes_test.sql: 52 checks
pass b31_parties_submissions_test.sql: 46 checks
pass b32_warehouse_test.sql: 87 checks
pass g2_group_loop_test.sql: 132 checks
pass g2_holds_approvals_test.sql: 88 checks
pass g2_review_fixes_test.sql: 21 checks
pass g3_pilot_events_test.sql: 67 checks
pass g4_self_booking_test.sql: 42 checks
pass pbp_good_for_test.sql: 358 checks
pass pex_affinity_test.sql: 149 checks
pass pex_dayparts_test.sql: 102 checks
total 3435 checks, 0 failed, 0 files with problems
```

After, `packages/ranking/sql-tests`:

```
pass b25_001_rights_test.sql: 14 checks
pass b25_002_privacy_test.sql: 9 checks
pass b25_003_docs_test.sql: 36 checks
pass b25_004_purge_lock_test.sql: 2 checks
pass b46_001_buzz_test.sql: 42 checks
pass b46_002_buzz_hourly_test.sql: 27 checks
pass pltrend_001_trending_test.sql: 56 checks
pass pltrend_002_schedule_test.sql: 8 checks
pass pltrend_003_people_rsvp_test.sql: 19 checks
total 213 checks, 0 failed, 0 files with problems
```

The tests found three things that I fixed in the migration or the lists: a row with no fact line failed the fact check; the tag guard did not refuse never-tag words (vegan); and two lists (coverage and service-key functions) needed the new names. I ran no TypeScript tests and no CI.

## Self-check against the brief

- Public level visibility, signed out and in: tested for every state and level, a disabled tag, and a non-live item. Yes.
- anon and authenticated cannot read or write evidence or samples, nor run the write or admin functions: tested with direct statements and `has_function_privilege`. Yes.
- Public evidence read: counts, links and dates only; no voice, Take id or person id in the sheet; nothing for a hidden, waiting, rejected or hidden-on-reports tag. Yes.
- The write function refuses a Google source or link, a row carrying text, a paused source, an opted-out source, and a family that is off. Yes.
- Source purge: evidence gone, other sources untouched, levels that rested on it hidden. Yes.
- Removing a place or an event removes evidence, reports, samples and levels. Yes. A deleted Take removes its evidence. Yes.
- Account deletion and export, both Take choices (pgTAP plus `012_deletion_test.sql`). Yes.
- A reporter reads only their own reports; a duplicate adds no row; reports over 180 days go. Yes.
- Ten tags exist, four new ones once, none sensitive. Yes.
- Settings hold the doc values. Yes (about 50 checks).
- Admin functions refuse a wrong role and write one audit row each. Yes.
- Warehouse view holds no voice and no link. Yes.
- All older pgTAP files pass, counts pasted above. Yes.

## Known limits

- Levels are not worked out here. No level-refresh job exists yet (pbp46 is not in the repo). A purge therefore hides every level that had evidence from the purged source, and it stays hidden until a refresh writes it again.
- `private.retention_sweep` is redefined in my file because it is one function. If another branch also redefines it and merges after mine, its copy must keep the `good_for_reports` step, or reports older than 180 days stop being removed. The same applies the other way round.
- Account deletion is handled by a before-delete trigger on `public.users` plus foreign-key cascades. `private.delete_account` is not redefined. If it is rewritten later, keep that trigger.
- With "keep my Takes", evidence on a kept Take stays but is re-keyed to the Take, so no fingerprint links to the person. The evidence of a deleted Take goes with it.
- Families 7 (social) and 9 (licensed reviews) are off in settings, so the write function refuses them. Switching them on needs a settings change and the vendor and licence decisions.
- An activity kind is refused for now (the write function skips it). The doc plans it later.
- The local database is a stand-in, not real Supabase. Differences in `auth`, `vault` or role grants could hide a problem. Run `supabase test db` on the server before merging.
- The ranking `sql-tests` were run with my own runner (psql per file), not `run-sql-tests.sh`.

## What is left or risky

- Run the same tests on `jenga-cloud` with a real Supabase stack.
- Build the level-refresh job and have it use `goodfor_evidence_public` and the settings.
- Keep the `retention_sweep` merge-order note in mind (above).

## Blocked on

Nothing.

## Founder said
nothing
