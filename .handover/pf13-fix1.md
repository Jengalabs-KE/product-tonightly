# pf13-fix1

Status: finished
Run as: the model the brief names, effort medium. No helpers or sub-sessions.

## What was wrong and what changed

1. `packages/analytics/test/explore-events.test.ts`: the alert `freed_up` was added to the alert
   service without a tracked name. Added it to `ALERT_NAME_MAP` and `ALERT_TYPES` (same name in both
   places). The database keeps a copy of the tracking plan, so there is one new migration,
   `supabase/migrations/20261222100000_pf13_tracking_plan_freed_up.sql`. It is generated; only the
   four alert event lines differ from the previous copy. Without it the plan test fails and the
   database refuses the new type.
2. `tests/unit/store-listing.test.ts`: row F01 of the feature table in `docs/store/listing.md` named
   the sign-in screen at its old path. Fixed the path in the document; the test is unchanged.
3. `tests/unit/visible-name.test.ts`: eight storage keys, which no person reads, carry the old name.
   Allowed exactly those keys, each only in its own file and written as it is there. Added three
   checks that another key, or the same key in another file, still fails. No key was renamed.
4. `apps/api/test/contract/plans.test.ts` (the 429 at line 229): the chat limit counts in fixed clock
   minutes by the database clock. If a minute turned over while the test posted its messages, the
   count restarted and the 31st post succeeded. Proven by holding the test until 100 ms before a new
   minute: it failed with "expected 429 rate_limited, but the call succeeded". The test now waits for
   the next minute when fewer than 20 s remain, before its first post, and has a 60 s timeout. With
   the same forced hold it passes. The limit is unchanged.

## Tests run (local database stack, no GitHub Actions)

Five runs each, every run the same line:

- explore-events: `Tests  18 passed (18)`
- store-listing: `Tests  73 passed (73)`
- visible-name: `Tests  5 passed (5)`
- plans (database rebuilt each run): `Built tonightly_api_test from 126 migrations.` `Tests  10 passed (10)`

Also:

- all of packages/analytics: `Tests  124 passed (124)`
- tests/unit: 16 files, `Tests  140 passed (140)`; `fakes` and `flows` did not load until
  packages/fixtures was built, then `Tests  23 passed (23)`
- apps/api freed-alerts contract test: `Tests  7 passed (7)`
- database tests b32_warehouse and g3_pilot_events: `Files=2, Tests=154`, `Result: PASS`
- type check and lint on packages/analytics and apps/api, lint on visible-name.test.ts: no output

## Done when

- Each of the four files passes five times in a row: done (counts above).
- Say what was wrong in each: done (above).

## Known limits

- The plans test can now wait up to 20 s. On a machine so slow that about 30 posts take more than
  20 s, it could still cross a minute.
- `pnpm turbo` could not start its tasks in this cloud machine ("Exec format error"), so type check,
  lint, tests and package builds were run directly.
- This session was given a branch name that does not follow the `cloud/tonightly-<task>` rule in the
  repository rules. Rename it when landing.

## What is left

Land the branch. The new migration must be applied wherever the database is updated.
