# pwfix-collections

Status: finished

Model: the one the brief names (left unwritten here, under the rule that nothing in git names it). Effort: medium.
Started from `origin/main` at `dfcf13d55`. Walk report: `.review/pwalk14-r1.md`, faults M7 and M8 only.

## What changed

**M7, taking one venue out took the collection offline and only said "Done."**
- Before: a live collection at its minimum shows "Removing a venue takes this collection offline: it needs N venues."
  Pressing Remove asks "... Remove it anyway?".
- After: the page says "This collection is now offline: it needs N venues. Add venues, then publish it again."
- The same for events collections.
- Files: `apps/admin/src/collections/{after.ts (new), CollectionForm.tsx, EventsCollection.tsx}`,
  `apps/admin/app/(console)/collections/[id]/page.tsx`. The database rule is unchanged.

**M8, the console's order was not the order people see.**
- A published team collection now opens in the curator's order (the order members were added), on every page of it.
  Before, it was ordered by each member's score.
- Members' own public lists and every other feed are ordered as before.
- File: `packages/ranking/src/client.ts`. No migration.

## Tests

Each new test was seen to fail before its fix.

- `packages/ranking`, all database-free tests: `Test Files  19 passed (19)`, `Tests  357 passed (357)`
  (includes the new `test/curated-order.test.ts`; 3 of its 4 failed before the fix).
- `packages/ranking/test/db/feeds.test.ts`, on a local database: `Test Files  1 passed (1)`, `Tests  24 passed (24)`.
  With the old `client.ts` the new case failed: `Tests  1 failed | 23 passed (24)`.
  **This needed a local, uncommitted skip of one table in the test-data loader** (see "Found on the way").
- `apps/admin`, collections unit tests: `Test Files  5 passed (5)`, `Tests  43 passed (43)`.
  Before the fix: the 3 new page cases failed and `after.unit.test.ts` had no module to import.
- Type checks and lint: `@tonightly/ranking` and `@tonightly/admin`, clean.

Not run: the full suite (per the brief), the console's browser tests, the collections database tests (no SQL changed).

## Done when

- M7 fixed, with a test that failed first: yes (page warning, notice after, and where the button goes).
- M8 fixed, with a test that failed first: yes (client order, and against the real database).
- Tests of changed files and neighbours, and type checks: yes, above.
- Other faults left to their own tasks: yes.

## Known limits

- The console was not walked in a browser: the confirm box and the move to the notice are not clicked through.
- A curator still cannot move members up or down. To change the order, remove and add again.
- If two curators remove at once, the warning beforehand can be missing. The notice afterwards still shows.

## Found on the way (not fixed)

- On this `main`, the ranking test data does not load into a fresh database:
  `insert or update on table "menu_items" violates foreign key constraint "menu_items_menu_id_fkey"`.
  So `packages/ranking` database tests that load it cannot start. Needs its own task.

## What is left

Nothing for M7 and M8. The merge session tests the merged result.
