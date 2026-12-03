Status: finished
Model and effort I ran as: sonnet, high
What I did: Added the things-to-do schema in one new migration: `activities`, `activity_field_values`, `activity_sources`, `ranking.activity_docs`, the ten kinds, row rules, the purge hook and takedown by item, source, venue and domain. Wrote `pex_activities_test.sql` (111 checks) and wired the new tables into `001_coverage_test.sql`.
Migration number: renamed to `20261206121300_pex_01_activities.sql` after the orchestrator's note (newest on main is 20261206121200; I did not use 20261205140000 or 20261205160000). The brief named `20261206120000_pex_01_activities.sql`; that name is not on the branch any more.
Files changed:
- supabase/migrations/20261206121300_pex_01_activities.sql (new)
- supabase/tests/pex_activities_test.sql (new)
- supabase/tests/001_coverage_test.sql (wiring only: `activities` in the public-readable list, `activity_has_source` in the policy-helper list, one fixture thing to do with a link and a value, four checks for the new tables)
Wiring files touched: supabase/tests/001_coverage_test.sql. No older migration edited. No older purge function redefined: the purge reaches the activity tables through a new trigger on `purge_runs` (`pex20_purge_started`, after insert) and a second trigger (`pex20_purge_report`) that adds the activity counts to the purge report.
Tests run and result:
- The repo's way (Docker, `pnpm db:start`): not possible, no Docker in this cloud session (`failed to connect to the docker API at unix:///var/run/docker.sock`).
- Instead: local PostgreSQL 16 with PostGIS 3.4, pgvector 0.8.7 and pgTAP, a small stand-in for the Supabase parts the migrations expect (roles `anon`, `authenticated`, `service_role`; schemas `auth`, `vault`, `realtime`; stubs only, not in the repo). All 48 older migrations applied in name order with no error, then the new one.
- `pg_prove -h /var/tmp -p 54329 -U postgres -d postgres 0*.sql b*.sql g*.sql pex_activities_test.sql` on the branch (older migrations + mine): `Files=24, Tests=2807` ... every file ok except `015_b09_api_test.sql` test 29 ("it carries the totals", `have: 0 want: 1`). That test fails the same way on the database before my migration is applied (checked on the base), because my stand-in for `realtime.send` does not build the payload the test reads. It is not caused by this part.
- `pex_activities_test.sql`: `pex_activities_test.sql ............... ok` (111 checks, all pass). `005_purge_drill_test.sql` and `010_purge_guard_test.sql`: ok. `b32_warehouse_test.sql`: ok.
- On top of main as of b31b48f3 (its four newer migrations g2_04, pex_02_dayparts, lo_01, g3_01 applied first, then mine): my migration applies with no error; `pex_activities_test.sql` ok. The branch's own `001_coverage_test.sql` then fails test 11 only for `linkout_seen` and `linkout_daily`, which are main's new tables (main's own 001 lists them). A three-way merge of main's 001 with mine (`git merge-file`, no conflicts) passes: `001_coverage_test.sql .. ok`, `Tests=1509`, `Result: PASS`.
- The real server run was not done (see "What is left or risky").
Self-check against the brief:
- Signed-out and signed-in reads see only live activities: test section 2. Anon, a stranger and venue staff each read exactly the 3 live cards with a readable source; hidden, removed, live-with-no-source and paused-source cards read 0; staff read all 7.
- Only the service can write the new tables: section 3. Anon, a stranger, venue staff and a curator get 42501 on insert, update and delete; the service key can insert a thing to do, a link and a value.
- A purge of a source removes its values, links and search documents; an activity left with no source is hidden: section 6. After `purge_source` of source A: 0 values and 0 links from A, the two-source card falls back to B's facts and keeps its (rebuilt) document, the one-source card is hidden with `review_reason = 'source_purged'` and its document is deleted, and the purge report carries the counts. `005_purge_drill_test.sql` still passes.
- A takedown by item, source, venue or domain removes the activity from reads: sections 8 to 11, one each (`private.activity_takedown`). Also B21's own `admin_remove_listing('places', ...)` removes a venue's activities through a trigger. A removed activity stays removed and empty when a job tries to bring it back or a loader adds a link.
- A removed source cannot write activities back: section 7 (55000 for a link and for a value), using B08's shared source check.
- The coverage check lists the new tables and passes: `001_coverage_test.sql` (new checks: the three tables are listed, `ranking.activity_docs` has row-level security and no grants, the takedown and purge functions are service-only). Passes on the branch, and merged with main's 001.
- Every older pgTAP file passes: yes on this stand-in, except the one stub-caused failure in 015 that also fails before my migration (see above). Needs the real run.
- The migration is later than the latest and applies cleanly: yes, on top of all older migrations and on top of main's four newer ones.
Known limits:
- Left out as agreed: `saves.activity_id` and `wh_export.activities`. No existing coverage or warehouse test forced either (`b32_warehouse_test.sql` passes without them). Both still need a row.
- No warehouse tombstone is written for an activity (the older `warehouse_tombstones.kind` list has no `activity`; changing it is outside this part). It goes with `wh_export.activities`.
- `day_parts` already exists on `activities` here (a list, checked against the five parts). The pex24 migration must not add it again for activities (use `add column if not exists`) and only add `day_parts_week`. Day-part computing is not here. The pex_02 migration on main does not touch activities.
- B21's `admin_takedown_act` still accepts only places and events. The activity takedown is the new `private.activity_takedown(scope, target, request)` for the service key; a later row must call it from the staff action. A takedown by venue through B21's place removal already covers the venue's activities.
- A place that is only hidden (not removed) does not hide its activities.
- When a purge removes the only source of `title`, `kind` or `area_id`, the column stays (it cannot be empty) and the activity is hidden; a lost `point` goes back to the city centre. `area_id` is not re-derived.
- Kinds: `wellness` is the existing top-level category; the other nine are new rows (not top level). The list that says which categories are things-to-do kinds is `app_config` `activities.kinds`.
- The 90-day re-check is only an index (`activities_recheck_idx`) and `last_checked`; the job belongs to a later row.
What is left or risky:
- FIRST: run `supabase db reset` and the full `pnpm exec supabase test db` for pex20 on the server (Docker). Everything above ran on a local PostgreSQL 16 with hand-made Supabase stand-ins, not the repo's Postgres 17 stack.
- Merge order: main's `001_coverage_test.sql` and mine touch different lines and merge without a conflict (checked). After the merge, main's new tables and mine must both be in the lists.
- The `categories` table now holds nine rows with no parent that are not top level. Nothing in the older tests reads them; check the app's category lists on the server if they list every row.
Blocked on (only if blocked): not blocked.

## Founder said
nothing
(The only extra message in the session was from the orchestrator about migration numbers; it is covered above under "Migration number".)
