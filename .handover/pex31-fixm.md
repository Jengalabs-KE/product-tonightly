Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium

What I did: resolved the one conflict in guests.test.ts keeping both sides (commit 70704b6e).
Built three own databases from this tree, ran the database tests pex31's check could not run (all pass), then dropped the databases.

Files changed: packages/contracts/test/guests.test.ts, .handover/pex31-fixm.md
Wiring files touched: none

Tests run and result:

| # | command | pass/fail | counts (passed / failed / skipped) | first failures (test name, error line) |
|---|---|---|---|---|
| 1 | pnpm --filter @tonightly/contracts test | pass | 23 / 0 / 0 (3 files) | none |
| 1b | contracts vitest run test/guests.test.ts --reporter=verbose | pass | 8 / 0 / 0 (3 pointFrom, 5 guest routes) | none |
| 2 | pnpm --filter @tonightly/contracts exec tsc --noEmit (includes test/) | pass | no output | none |
| 3 | notify vitest.db.config.ts producers al-producers | pass | 30 / 0 / 0 (2 files) | none |
| 4 | api vitest run test/contract/consent-switch.test.ts | pass on second run | 11 / 0 / 0 (1 file) | first run: suite did not load, "Failed to resolve entry for package @tonightly/huddle-engine" (not built yet) |
| 5 | ranking vitest.db.config.ts test/db/feeds.test.ts | pass on second run | 23 / 0 / 0 (1 file) | first run: suite did not load, "Failed to resolve entry for package @tonightly/fixtures" (not built yet) |

Between the two runs of 4 and 5 I built the dependencies:
`pnpm turbo run build --filter=@tonightly/api^... --filter=@tonightly/ranking^...` (3 packages, all from turbo cache). No file changed.

Databases built:
- tonightly_api_fixm: 58 migrations applied, none failed
- tonightly_b24_fixm: 58 migrations applied, none failed
- tonightly_b25_fixm: every file in supabase/migrations applied, ending with 20261207120600_pex31_for_you_consent.sql, none failed
All three are dropped.

private.personalisation_on inside ranking.feed: works. Read from tonightly_api_fixm: both functions are security definer and owned by postgres; app roles cannot execute personalisation_on; only service_role (of anon, authenticated, service_role) can execute ranking.feed. The API calls the feed as service_role, and the consent-switch tests that go through GET /feeds/for_you passed.

The new tests' inserts into takes, collections and collection_items ran without a column error.

Self-check against the brief:
- No conflict marker left: the git grep prints nothing.
- Both sides kept: row 1b, 8 of 8.
- Databases built from this tree: see "Databases built".
- Rows 3, 4 and 5 have counts, none skipped.
- Only listed files changed: git diff --stat e49056d6 shows the two files above.
- Three *_fixm databases dropped: the pg_database query prints nothing.
- Hand-over finished and committed: this file.

Known limits: no full suite and no CI, as the brief asks. The ranking database uses its script's small stand-ins for the auth and realtime schemas.

What is left or risky: nothing from this part. For the merge seat: on a fresh folder, build the workspace dependencies before the API and ranking tests (the ranking tests need @tonightly/fixtures, which the brief's api-only build filter may not cover).

## Founder said
nothing
