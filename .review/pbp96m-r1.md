Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261209130000_pbp96_01_tracking_plan.sql:5 The header says this file "sorts after every other migration that holds the plan". That is true on this branch and on main today, but not across open branches. `oracle/pbp32b` (and its build2, fix1, rev1 and rev2 branches) holds `20261207130000_pbp32_trending_feed_tracking.sql`. It sorts before this file and adds `trending` to the `feed` list of `feed_viewed`, `card_impression` and `card_tapped`. If both land, this file wins on a fresh database and `trending` is lost. If pbp32's file is ever applied out of order on a database that already has this one, it removes all 33 pbp96 additions (11 events, 19 words, 3 properties), and the new events get `unknown_event`. I checked this by script. Graded minor because this branch, merged onto main as it is now, loses nothing. Main has no pbp32 migration, and the merge with main is clean (`git merge-tree`). In either merge order, the analytics plan test fails (exact match with the newest block), so the loss cannot land quietly while that test runs. Suggested fix (on pbp32b, not here): when its merge with main is resolved, keep both `trending` and `explore` in `FEEDS`, delete `20261207130000_pbp32_trending_feed_tracking.sql`, and write a new `plan:sql` migration with a stamp after `20261209130000`. Add a row to `docs/OPEN-ITEMS.md` so whoever merges pbp32b sees it.
2. [minor] .handover/pbp96m-build.md:35 The hand-over says "pbp32b-build2 branch carries only the older plans; I did not read it further". That is wrong. `claude/pbp32b-build2-a1-z55bnb` and `oracle/pbp32b` both carry the trending migration (commit da0b530a). `oracle/pbp32b` also now has merge conflict markers committed in `packages/analytics/src/plan.ts` lines 32 to 36 (commit 5c271205, "conflict markers left to resolve"). Suggested fix: correct the hand-over note, and tell the pbp32b merge owner which branch holds the live trending migration.
3. [low] packages/analytics/src/sql.ts:2 The file header still says the block in `…_b32_warehouse.sql` must equal `trackingPlanSql()`. The test now compares with the newest migration that holds the BEGIN line. This was already wrong before this change (the diff did not touch these lines). Suggested fix: say "the newest migration holding the BEGIN line".

## Look for: answers
1. Migration is exactly the `plan:sql` output: yes. Above the BEGIN line there are only 6 header comment lines. Nothing follows END. I ran `plan:sql` myself, and the plan test's exact match passes with the flag false.
2. Nothing removed or narrowed: a script compared the plan blocks of b32, g3 and b46 with pbp96. It found 0 lost events, properties, words or screens, 0 changed kinds, 0 changed `from` or `area`, and 0 newly required properties. Against b46 the new plan adds 11 events, 19 words and 3 properties (`plan_created.run_id`, `plan_shared.via`, `plan_shared.minutes_from_create`). `tracked_screens()` is the same.
3. Stamp order and clashes: `20261209130000` is unique on every remote branch. On `origin/main` (23b835a) the plan migrations are b32, g3 and b46. Main's new migrations since 0459d4ce (pex_01, pladm2, pex_25) do not touch the plan, the ingest function or `events_raw`. Later stamps elsewhere (`20261210120000_plg3k_01_organiser_note.sql` on oracle/plg3k, and others on 1208 and 1209) do not hold the plan. pbp32: see finding 1. This branch, merged onto main as it is, loses no word.
4. Grants, security, search_path and volatility: both function headers are the same in b32, g3, b46 and pbp96 (`language sql immutable set search_path = ''`, invoker). There is no grant, revoke, alter or DML in the file. `create or replace` keeps the ACL from b32's `revoke ... from public`. The new properties are int, bool, uuid or fixed word lists. There is no free text. The one new uuid (`plan_created.run_id`) is on a server-only event, and `ask_*` events already carry the same kind.
5. Database checks that read the plan: `event_prop_ok` handles every kind used (bool, int, uuid, list). There is no `slug` kind in the plan, which the database would always refuse. `event_reject_reason` handles required lists with two names, and `server_only` comes from `from`. `events_raw_guard` reads the plan at run time. The `events_raw.name` check `^[a-z0-9_.]+$` accepts all 11 new names. `wh_export.tracked_events()` and the b31 `wh_export.events_raw` view do not check `area`, so `explore` passes. Warehouse models and funnel filter by event name only and refuse no new value.
6. pgTAP file (read only, not run): helpers `ev` and `track` match g3, and `pg_temp.service()` exists in `_fixtures.psql`. `no_plan()` means there is no count to get wrong. Signatures are right (`throws_ok(sql, '23514', null, desc)`, `is(text[], null)`, `?&`). I checked every accept and refuse case by hand against `event_reject_reason`: each expected reason code is right, including the order of checks (unknown event, then server_only, then properties, then required). I found no wrong expectation.
7. Existing tests made wrong: none. b32 and g3 count no plan events. None of their refusal examples (`made_up`, `hate`, `title`, `phone`, `text`, `source`, `steps` and so on) became accepted words or properties. Nothing outside the analytics package counts events in the plan.
8. `MIGRATION_PENDING` comment: true. It names the migration, says the test demands an exact match, and says when to flip the flag. There is no main change and no secrets. Changed files: the migration, the pgTAP test, `sql.ts` and the build hand-over, all on the build's list.

## Attacks (all by reading or by scripts kept outside the repo; no database)
1. An event in b46, g3 or b32 missing from pbp96 (script): failed, none.
2. A property dropped from an existing event (script): failed, none.
3. A word dropped from an existing list (script, three earlier plans): failed, none.
4. A list changed into bool, int or uuid, or the reverse (script): failed, none.
5. An optional property made required (script): failed, none.
6. An existing event's `from` flipped between client and server (script): failed, none.
7. An existing event's `area` changed (script): failed, none.
8. A screen dropped from `tracked_screens()` (script): failed, the list is the same.
9. Extra SQL hidden in the migration (grant, drop, DML, a second BEGIN block) (script and reading): failed. The file has one BEGIN line, only comments above it and nothing after END.
10. `create or replace` changing volatility, security definer or search_path (script comparing headers): failed, the headers are the same.
11. App roles gaining execute on `private.tracking_plan()` or `tracked_screens()` (reading): failed. There is no grant, and the ACL is kept.
12. A phone sending each of the 6 new server events (reading, script on `from`): failed. All 6 are `server`, so `server_only` refuses them.
13. Free text through a new property (script on kinds): failed. Only int, bool, uuid and lists, and no `slug`.
14. A phone number in a new int property (`party_size`, `minutes_from_create`) (reading): failed. Ints are capped at 7 digits and 1,000,000.
15. An account ID smuggled in `plan_created.run_id` from a phone (reading): failed, the event is server-only.
16. A direct insert with an off-list word on a new event (reading the guard): failed. The guard reads the replaced plan at run time.
17. A new event name breaking the `events_raw.name` check (script): failed, all match.
18. The warehouse refusing area `explore` or a new name (reading wh_export and the warehouse service): failed, there is no such check.
19. Same-stamp clash on any remote branch (git log over all remotes): failed, the stamp is unique.
20. A main migration since 0459d4ce changing the ingest or the plan (git grep): failed, none.
21. A merge conflict with main (`git merge-tree`): failed, clean.
22. A later-stamped migration on an open branch replacing the plan (git log -S over all remotes): failed. Only pbp32 replaces the plan, and it sorts earlier (finding 1).
23. pbp32's trending file landing with this one and quietly dropping `trending` (script and the test logic): failed as a quiet loss. The plan test's exact match fails in either merge order. The risk is recorded as finding 1.
24. Re-applying the migration (reading): failed. `create or replace` is idempotent.
25. A stale cached value of the immutable plan in `track_events` after the replace (reading): failed. Postgres drops cached plans that depend on a replaced SQL function. This is the same pattern as b46 and g3.
26. Leaving `MIGRATION_PENDING` true, or making the block drift from plan.ts (test run): failed. Both tests pass, and the flag test would catch it.
27. An old app sending b46-era words (script): failed. The b46 plan is a strict subset of the new one.
28. An earlier pgTAP refusal now accepted under the new plan (reading b32 and g3 tests): failed, none.
29. A wrong reason code expected in the new pgTAP file (reading against `event_reject_reason`): failed, all expectations match.
Attacks: 29
Attacks that worked: 0

## Tests
- `timeout 900 pnpm --filter @tonightly/analytics test`: `Test Files  5 passed (5)`, `Tests  122 passed (122)`
- `timeout 900 pnpm --filter @tonightly/analytics lint` (`eslint .`): pass, no output
- `timeout 900 pnpm --filter @tonightly/analytics typecheck` (`tsc --noEmit`): pass, no output
- `pnpm install --frozen-lockfile` installed all packages, then printed `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts). The tests above ran.
- Not run, needs the database: `supabase/tests/pbp96_tracking_plan_test.sql`, `supabase/tests/g3_pilot_events_test.sql`, `supabase/tests/b32_warehouse_test.sql`, and applying all migrations to a fresh database (the server DB gate runs them).
Tests: pass
Verdict: minors only
