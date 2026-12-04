Status: finished
Model and effort I ran as: Sonnet 5.5, medium

What I did: resolved the FEEDS marker (explore and trending), regenerated the tracking-plan block in the pbp32 migration,
set MIGRATION_PENDING to false (settles pbp96's owed migration), and updated the one test expectation.

Files changed:
- packages/analytics/src/plan.ts
- packages/analytics/src/sql.ts
- packages/analytics/test/plan.test.ts
- supabase/migrations/20261207130000_pbp32_trending_feed_tracking.sql
- .handover/pbp32b-resolve1.md

Wiring files touched: supabase/migrations/20261207130000_pbp32_trending_feed_tracking.sql

Tests run and result (heavy commands through the gate):
- `pnpm --filter @tonightly/analytics test`: pass. "Test Files  5 passed (5)", "Tests  124 passed (124)"
- `pnpm --filter @tonightly/analytics typecheck`: pass. `tsc --noEmit`, no errors printed
- `pnpm --filter @tonightly/analytics lint`: pass. `eslint .`, no errors printed
- Fresh database (own throw-away database, `TEST_DB_NAME=tonightly_pbp32b_resolve1 bash apps/api/scripts/test-db.sh`):
  pass. "Built tonightly_pbp32b_resolve1 from 63 migrations."
- `supabase test db --remote=<that database>` on b32_warehouse_test.sql and g3_pilot_events_test.sql: pass.
  "Files=2, Tests=154" and "Result: PASS"

Self-check against the brief:
- No conflict marker left: the `git grep` from Step 2.1 prints nothing.
- FEEDS holds "explore" and "trending": plan.ts line edited; analytics tests pass.
- Migration block equals trackingPlanSql(): written from that function by a small script, not by hand; the exact-match
  test passes with the flag false.
- MIGRATION_PENDING is false: set in sql.ts, so that test no longer returns early.
- Migration accepts the merged feed list: "the newest plan migration accepts it as a feed name" passes.
- All migrations apply to an empty database, no stamp clash: 63 files built; no duplicate stamps.
- Database plan passes its own rules: both pgTAP files pass.
- Analytics test, typecheck and lint pass: above.
- Hand-over finished and committed: this commit.

Known limits:
- The fresh database was built the way apps/api/scripts/test-db.sh does it (managed schemas copied from the running
  local stack, then every migration in order), not by `supabase db reset`, because a shared stack was already running
  and I did not start it. I did not reset or stop it. I dropped my throw-away database afterwards.
- The migration block was written with a script that calls trackingPlanSql() directly, instead of pasting the
  `plan:sql` output (same function).
- MIGRATION_PENDING is now typed `boolean`, so it can be flipped later without the type narrowing to `false`.

What is left or risky: nothing in this part.

Blocked on: not blocked

## Founder said
nothing
