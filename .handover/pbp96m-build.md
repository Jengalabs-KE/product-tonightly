Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Wrote migration 20261209130000_pbp96_01_tracking_plan.sql with the unedited `plan:sql` block (100 events), set `MIGRATION_PENDING = false` and updated its comment.
Wrote the pgTAP test supabase/tests/pbp96_tracking_plan_test.sql (not run, no database in this session).
Compared the new plan with the b46 plan: nothing lost.
Files changed:
- supabase/migrations/20261209130000_pbp96_01_tracking_plan.sql (new)
- packages/analytics/src/sql.ts (flag false, comment brought up to date)
- supabase/tests/pbp96_tracking_plan_test.sql (new)
- .handover/pbp96m-build.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/analytics test`: pass. `Test Files  5 passed (5)` / `Tests  122 passed (122)`
- `pnpm --filter @tonightly/analytics lint` (`eslint .`): pass, no output, exit 0
- `pnpm --filter @tonightly/analytics typecheck` (`tsc --noEmit`): pass, no output, exit 0
- The migration's BEGIN..END block checked with `diff` against the live output of `plan:sql`: identical.
- `plan.test.ts` now runs the exact-match test (flag false) and the "flag left on" test; both pass.
- Note: `pnpm` printed `ERR_PNPM_IGNORED_BUILDS` (esbuild build scripts) on its install step before running scripts; the scripts still ran and passed. Not touched.
Database tests:
- supabase/tests/pbp96_tracking_plan_test.sql: not run, needs the database
- supabase/tests/g3_pilot_events_test.sql: not run, needs the database
- supabase/tests/b32_warehouse_test.sql: not run, needs the database
- applying all migrations to a fresh database: not run, needs the database
Self-check against the brief:
- New migration holds exactly the `plan:sql` output: `diff` of lines 7 to end against the generator output printed nothing; `plan.test.ts` exact-match test passes with the flag false.
- `MIGRATION_PENDING` is false, analytics tests pass (122/122).
- Nothing from the b46 plan lost: a node comparison of the b46 block and the new block (script in my scratch folder, not committed) printed `old events: 89 new events: 100`, `losses: 0`. The plan test's "only adds" check also passes.
  - Added events (11): alert_muted, alert_unmuted, experiment_shown, explore_viewed, good_for_tapped, handoff_made, not_for_me, trending_tapped, watch_ended, watch_made, why_opened.
  - Widened words: alert_opened.type and alert_sent.type + deal_alert, watch_match, taste_match, saved_trending, take_counted; alert_sent.channel + in_app; card_impression, card_tapped and feed_viewed `feed` + explore; plan_created.from + explore, ask, alert, seen, watch; new properties plan_created.run_id, plan_shared.via, plan_shared.minutes_from_create. No property became required.
- A new client event and a new server event accepted, an unlisted word refused, grants unchanged: the new pgTAP file covers all four (explore_viewed from a phone, handoff_made and alert_muted from the server, `bad_property` / `missing_property` / `unknown_property` / `unknown_event` / `server_only` refusals, a direct insert into events_raw, and `has_function_privilege` false for anon and authenticated on `private.tracking_plan()` and `private.tracked_screens()`). `not run, needs the database`.
- Applies after every earlier migration, by reading: the file only holds two `create or replace function` statements (same signatures, `language sql immutable set search_path = ''`) as b46 and g3 do; no table, type or grant statements. `create or replace` keeps the existing grants (b32 revoked execute from public on both functions). `area` is free text in the warehouse (no check on `explore`), and `explore` is already in `tracked_screens()`. Stamp 20261209130000 sorts after the newest on this branch (20261207121000) and is unused on origin/main and every origin/oracle/* and origin/claude/* branch (newest elsewhere: 20261209120000 on oracle/plsdemo). Not run on a database.
- Hand-over is `Status: finished`, committed and pushed.
Known limits:
- The pgTAP file has never run. It follows g3_pilot_events_test.sql closely (same helpers, same `values` pattern), but a typo would only show at the server's DB gate.
- Other open branches that replace `private.tracking_plan()`: origin/claude/pbp32b-build-a1-oxvgix has 20261207130000_pbp32_trending_feed_tracking.sql, which adds the word `trending` to the `feed` list of feed_viewed, card_impression and card_tapped. That stamp sorts BEFORE mine, so if both merge, mine wins and `trending` is dropped from those three lists; the plan test on that branch would also not hold the Explore events. Whoever merges pbp32 must add `trending` to `FEEDS` in plan.ts and write a new migration with a later stamp (or fold it into this one before it is applied anywhere). pbp32b-build2 branch carries only the older plans; I did not read it further.
- Rule: the later stamp wins. Words the later one would drop if it was written from an older plan.ts: all eleven new events, the five new alert types, `in_app`, `explore` feed word, the five new `plan_created.from` words and the three new plan properties.
What is left or risky: The server's DB gate must run the four database items above. Rows pbp97 and pbp98 wait on this. If the pbp32 trending migration merges first or later, see Known limits.

## Founder said
nothing
