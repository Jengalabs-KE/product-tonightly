# Hand-over: plsblock, targeted check 1 (chk)

Status: finished
Model: opus. Effort: high.
Branch: claude/plsblock-chk-a1-pxbkfg (base: origin/oracle/plsblock at 2e364347)

## Result
Report: `.review/plsblock-c1.md`. Fixed 1, still open 1. Tests: pass.
- Blocker (migration versions): still open. Main moved after fix1b and now has `20261206130000_pltrend_01_trending_now.sql`, the same version as the renamed plsblock_01. Rename both plsblock files again to versions after main's newest, 20261207100000.
- Major (tests never ran): fixed. All the targeted tests pass on a stand-in database.

## Version listing against current origin/main (e7010886, 2026-12-04 04:31 +0300)
Main's newest files, with the two plsblock files from this branch added and sorted:
```
20261206121200_g3_01_pilot_events.sql
20261206130000_plsblock_01_comment_blocks.sql
20261206130000_pltrend_01_trending_now.sql
20261206130100_plsblock_02_plan_messages.sql
20261206160000_pltrend_02_trending_schedule.sql
20261206160100_pltrend_03_inputs_people_rsvp.sql
20261207100000_b46_04_buzz_tracking_plan.sql
```
Duplicate versions in that merged set:
```
DUP 20261206130000  20261206130000_plsblock_01_comment_blocks.sql
DUP 20261206130000  20261206130000_pltrend_01_trending_now.sql
```
Main alone has no duplicates. The merged set is 58 files. Putting its 58 versions in a primary-key table, as the Supabase migration log does:
```
ERROR:  duplicate key value violates unique constraint "schema_migrations_pkey"
DETAIL:  Key (version)=(20261206130000) already exists.
```
The SQL of all 58 files does apply in file order with plain psql (`applied 58 files to plsb_merged`), so only the version numbers clash.

## Test counts (stand-in Postgres 16, PostGIS 3.4.2, pgvector 0.8.0, pgTAP 1.3.2, stubbed auth/storage/realtime/vault)
- Branch set: `applied 50 files to plsb_branch`. Merged set: `applied 58 files to plsb_merged`.
- pgTAP:
```
plsb_branch plsblock_01_comment_blocks_test.sql: ok=11 notok=0 plan=1..11 errors=0
plsb_branch plsblock_02_plan_messages_test.sql: ok=10 notok=0 plan=1..10 errors=0
plsb_merged plsblock_01_comment_blocks_test.sql: ok=11 notok=0 plan=1..11 errors=0
plsb_merged plsblock_02_plan_messages_test.sql: ok=10 notok=0 plan=1..10 errors=0
```
- API (`TEST_DB_REUSE=1 npx vitest run test/contract/plsblock.test.ts test/route-table.test.ts test/coverage.test.ts`), on each set:
```
 Test Files  3 passed (3)
      Tests  31 passed (31)
```
  20 of the 31 are in plsblock.test.ts, all passed.
- `pnpm --filter @tonightly/api typecheck`: pass.
- Not run: the real Supabase image (cloud containers cannot pull it). Run the pgTAP files and API tests there once on jenga-cloud.

## What is next
- A new fix part: rename `20261206130000_plsblock_01_comment_blocks.sql` and `20261206130100_plsblock_02_plan_messages.sql` to versions after 20261207100000 (for example 20261207110000 and 20261207110100), SQL unchanged; list main's versions again just before merging, since main keeps moving.
- fix1b's note that TRACKER.md line 172 names the old versions is wrong: that line is about plfeeds. No script or test uses the old names.

## Founder said
(nothing)
