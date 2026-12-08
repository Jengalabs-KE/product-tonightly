Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: The drop trigger `places_editorial_drop` now fires only when the listing goes to `removed`. A hidden listing keeps its picks, is left out while hidden and comes back with the listing.
I updated the migration comments, SQL test section 9, the API contract test, the method doc and added a no-database case to the rules unit test.
Files changed: supabase/migrations/20261209092900_ps29_editorial.sql, supabase/tests/ps29_editorial_test.sql, apps/api/test/contract/editorial.test.ts, apps/admin/test/unit/editorial-rules.test.ts, docs/product/24-editorial-lane.md, .handover/ps29-fix1.md
Wiring files touched: supabase/migrations/20261209092900_ps29_editorial.sql (trigger `when` clause and comments only)
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. `Test Files  6 passed (6)` / `Tests  61 passed (61)`
- `pnpm --filter @tonightly/admin run typecheck`: pass. Output was only `$ tsc --noEmit` (no errors).
- `pnpm --filter @tonightly/admin run lint`: pass. Output was only `$ eslint .` (no errors).
- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`: both `Done`.
- `pnpm --filter @tonightly/api run typecheck`: pass. Output was only `$ tsc --noEmit` (no errors).
- I did not run the unit case red before the fix (I wrote it and the fix in one pass). The old trigger text had `'hidden', 'removed'`, so the new assertions (`new.listing_status = 'removed'`, no `hidden`) would have failed on it.
Database tests for the batched gate:
- supabase/tests/ps29_editorial_test.sql: the project's usual pgTAP run on the server (section 9 changed)
- apps/api/test/contract/editorial.test.ts: the api contract test run on the server with Docker
Self-check against the brief:
- Trigger fires on `removed` only: migration `when (new.listing_status = 'removed' ...)`; unit case in editorial-rules.test.ts checks it (passes).
- Hidden keeps picks, left out while hidden, back when live: SQL section 9 (anon count 8 while hidden, 9 after live, same position) and API contract test (9 shown, 10 rows kept, back in order). Not run: no database.
- Removed or purged loses picks, positions close, audit row: SQL section 9 (removed step, audit row, positions 1..8 check kept, purge check kept). Not run: no database.
- Doc and migration comments say what the code does: read and checked. The doc claims about publish are true: publish re-checks every pick with `editorial_problems` (migration line 360), which reports `its listing is hidden`. Hidden picks stay in the count that the 20 limit checks.
- Other users of "hidden has no picks": I searched the admin code, rules.ts and the migration for `listing_status`. Admin lists only live places to add, rules.ts reports a hidden listing as a problem, and nothing assumes a hidden place has no picks.
Known limits: A hidden pick stays in the month and blocks publish until removed or the listing is live. This is the behaviour the finding asked for. A month with a hidden pick can read below 10 shown picks while still holding 10 rows (the admin warning counts rows).
What is left or risky: Findings 2 to 8 are not in this part. Finding 5: the real typecheck and lint output lines are pasted above.
Blocked on (only if blocked): n/a

## Founder said
nothing
