Check: 1
Fixed: 0 (provisional: line 2 waits on the test run)
Still open: 1
1. [blocker] still open supabase/migrations/20261206130000_plsblock_01_comment_blocks.sql:1 Main moved after fix1b. Current origin/main (e7010886) now holds `20261206130000_pltrend_01_trending_now.sql` (added in 1ec1fc0, pltrend), the same version as the renamed plsblock_01. A merge again gives two migrations with one version, so `db:reset`, `supabase start` and `db push` stop on a duplicate key. Main also holds three versions that sort after both plsblock files: 20261206160000 and 20261206160100 (pltrend) and 20261207100000 (b46_04, plmon). The rename itself was right for the main it saw (both after 20261206121200, 01 before 02, SQL unchanged, 100% similarity), but it no longer holds. Fix: rename again to versions after 20261207100000 (for example 20261207110000 and 20261207110100), and check main once more just before merging.
2. [major] pending apps/api/test/contract/plsblock.test.ts supabase/tests/plsblock_02_plan_messages_test.sql The four test edits match the product: reads go through `postgres.toCamel` so `dueBy`/`firstLookBy` is right; `places.is_claimed` is generated from `claimed_by` (b08_21 line 12); `FIRST_LOOK_HOURS` is only harm 1 and legal 4, safety is due in 24 hours (`services/trust/src/moderation.ts:63,68`; `apps/api/src/modules/takes/shared.ts:105`); the fixture writes one Bob message "Test message" in plan P (`supabase/tests/_fixtures.psql:93`). No test removed or skipped; the safety case is stricter. Test run pending.
Tests: not yet run

## Notes (not counted)
- The old file names: no script, test or package file names 20261205140000 or 20261205150000; only past hand-overs do. `TRACKER.md` line 172 does not name them either (it is about plfeeds), so fix1b's note on it was mistaken and nothing needs changing there.
- The new filter `body like 'Test %'` in plsblock_02 line 13 counts nothing less: the fixture's body "Test message" matches too, so the count is all five rows. The comment above it ("count only this test's rows") is misleading, but the expected 5 is right.
- The real Supabase image has still not run these migrations or tests; only a stand-in Postgres has.
