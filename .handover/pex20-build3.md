Status: finished
Model and effort I ran as: sonnet, high
What I did: Copied build2's things-to-do schema (migration, pgTAP file, coverage wiring) onto this branch from `7d6ca332` by file, with this attempt's own trailer on every commit. Ran the full pgTAP suite on a local PostgreSQL 16 (PostGIS, pgvector 0.8.7, pgTAP, hand-made Supabase stand-ins): all 24 files pass. Also checked the migration and test on top of current main.
Files changed:
- supabase/migrations/20261206121300_pex_01_activities.sql (new)
- supabase/tests/pex_activities_test.sql (new)
- supabase/tests/001_coverage_test.sql (wiring)
- .handover/pex20-build3.md (this file)
Wiring files touched: supabase/tests/001_coverage_test.sql (as built by build2; no other change)
Tests run and result:
- The repo's way (`pnpm db:start`, `pnpm db:reset`, `pnpm exec supabase test db`): not run. No Docker daemon in this cloud session: `failed to connect to the docker API at unix:///var/run/docker.sock`. The `supabase` CLI is not installed either.
- Fallback: local PostgreSQL 16 started from the apt packages (`postgresql-16-postgis-3`, `postgresql-16-pgtap`; pgvector 0.8.7 from the PostgreSQL project's own package pool, because Ubuntu's 0.6.0 has no `sparsevec`). Stand-ins for roles `anon`, `authenticated`, `service_role`, schemas `auth`, `vault`, `realtime`, `extensions` live only in my scratch folder, not in the repo.
- Branch (all 53 migrations in name order, no error; `pg_prove` on `0*.sql b*.sql g*.sql pex_activities_test.sql`): `All tests successful. Files=24, Tests=2807, Result: PASS`. `pex_activities_test.sql ... ok`, `001_coverage_test.sql ... ok`, `005_purge_drill_test.sql ... ok`, `010_purge_guard_test.sql ... ok`.
- A first run had `015_b09_api_test.sql` failing at "it carries the totals" (`have: 0 want: 1`). Cause was my stand-in: its message time was `now()`, so two messages in one transaction had the same time and the test's "latest" pick was random. With the stand-in time set to `clock_timestamp()`, `015` passes. build2's note that 015 test 29 also fails on the base is explained by the same stand-in difference. The repo is not changed for this.
- Current main (`041f2282`) in a scratch copy outside the branch: main's migrations plus this one, applied in name order with no error (this one sorts before main's `20261207...` ones). Main's tests, `pex_activities_test.sql`, and `001_coverage_test.sql` three-way merged with main's (`git merge-file`, base `ad6fffae`, no conflict): `All tests successful. Files=27, Tests=3013, Result: PASS`. Nothing from main committed.
- The real Docker run (Postgres 17, `supabase test db`) has still never been done.
Self-check against the brief:
- Three files match `7d6ca332`: `git diff 7d6ca332 HEAD -- supabase/` prints nothing.
- Signed-out and signed-in reads see only live activities; only the service writes: `pex_activities_test.sql` ok (111 checks, sections 2 and 3 per build2).
- A purge of a source removes its values, links and search documents; a card with no source left is hidden: `pex_activities_test.sql` section 6 and `005_purge_drill_test.sql`, both ok.
- A takedown by item, source, venue or domain removes the activity from reads; a removed source cannot write back: `pex_activities_test.sql` sections 7 to 11, ok.
- The coverage check lists the new tables and passes: `001_coverage_test.sql` ok, on the branch and merged with main's.
- Every older pgTAP file passes: yes on the stand-in (24 files, 2807 tests). Not yet on the repo's Docker stack.
- Migration version free on main: `git ls-tree --name-only origin/main supabase/migrations/` at main `041f2282` has no `20261206121300` (newest is `20261207120600_pex31_for_you_consent.sql`). The migration applies on main's migrations in order.
- Diff from `origin/oracle/pex20` holds only the three files and this hand-over: `git diff --name-only origin/oracle/pex20 HEAD` lists exactly those four.
- This hand-over says `Status: finished` and is pushed.
Known limits (carried from build2, each re-checked against the migration still on the branch):
- Left out as agreed: `saves.activity_id` and `wh_export.activities`. Both still need a row. `b32_warehouse_test.sql` passes without them.
- No warehouse tombstone is written for an activity (the older `warehouse_tombstones.kind` list has no `activity`). It goes with `wh_export.activities`.
- `day_parts` already exists on `activities` (a list, checked against the five parts). The pex24 migration must use `add column if not exists` for it and only add `day_parts_week`. Day-part computing is not here. Main's `pex_02_dayparts` migration does not touch activities (its test passes on main with this migration).
- B21's `admin_takedown_act` still accepts only places and events. The activity takedown is `private.activity_takedown(scope, target, request)` for the service key; a later row must call it from the staff action. B21's place removal already covers a removed venue's activities.
- A place that is only hidden (not removed) does not hide its activities.
- When a purge removes the only source of `title`, `kind` or `area_id`, the column stays (it cannot be empty) and the activity is hidden; a lost `point` goes back to the city centre. `area_id` is not re-derived.
- Kinds: `wellness` is the existing top-level category; the other nine are new, not top level. The list of things-to-do kinds is `app_config` `activities.kinds`.
- The 90-day re-check is only an index (`activities_recheck_idx`) and `last_checked`; the job belongs to a later row.
What is left or risky:
- FIRST: run `supabase db reset` and the full `supabase test db` for pex20 on the server (Docker, Postgres 17). Everything here ran on PostgreSQL 16 with stand-ins.
- Main already has newer migrations (up to `20261207120600` on 4 Dec), so `20261206121300` sorts before them. A fresh reset applies it in order (checked). A database already past them may need `supabase db push --include-all`. Not renamed, by instruction.
- Merge order: main's `001_coverage_test.sql` and this one touch different lines and merge with no conflict (checked at `041f2282`). After a merge, main's new tables and these must both be in the lists.
- The `categories` table now holds nine rows with no parent that are not top level. Nothing in the older tests reads them; check the app's category lists on the server if they list every row.
- Review: the code was not re-reviewed here beyond the test runs; it is build2's work copied as is.
Blocked on (only if blocked): not blocked.

## Founder said
nothing
