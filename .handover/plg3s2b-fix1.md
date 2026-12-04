Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added `askDueAt` and `planAskLapse` (pure) to `repick.ts`. `createAsk` and `lapseAsks` now both use the soonest of 30 minutes, the live K16 and the stored K16.
`lapseAsks` lapses every open ask that is due, then keeps an unfired timer at or before the next due time (adds one only if none covers it, so no duplicates).
Added tests for the three edge cases (pure and database).
Files changed: apps/api/src/modules/plans/repick.ts, apps/api/test/plans-repick-pure.test.ts, apps/api/test/contract/plans-repick-asks.test.ts, .handover/plg3s2b-fix1.md
Wiring files touched: none
Tests run and result:
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-repick-pure.test.ts test/route-table.test.ts test/coverage.test.ts test/fix1-wire.test.ts`: pass. "Test Files  4 passed (4) / Tests  34 passed (34)".
- `pnpm --filter @tonightly/api run typecheck`: pass. `pnpm --filter @tonightly/api run lint`: pass.
- `apps/api/test/contract/plans-repick-asks.test.ts` (three new cases): not run, needs the database. They typecheck and lint clean; not counted as passed.
Self-check against the brief:
- Table confirmed after the lock, ask under 30 minutes before the 3-hour K16: `lapseAsks` now reads the live K16 (`repickCloseAtFor`), so it lapses at K16. Pure test "a table confirmed after the lock" passes; the database case is written, not run.
- Booking cancelled between ask and timer: the ask lapses if due, else `planAskLapse` returns `nextDueAt` and a timer is armed, so it is never open with no timer. Pure test passes; database case not run.
- Timer fires while another ask is not due: that ask stays open, its own timer stays or is armed; a second run finds one covering timer and adds none. Pure test passes; database case not run.
- Ordinary K17 cases: pure test "ordinary K17 cases hold" and the existing K17 cases pass (pure); the existing database K17 cases were not run.
- Hand-over pushed: see `git log` of this branch.
Known limits:
- A table confirmed or deposit marked after an ask does not move that ask's timer (the bookings module owns it); the ask lapses when the existing timer fires, and `lapseAsks` then uses the live K16, so it lapses then or earlier if that run is later than K16.
- When K16 moves sooner than a pending timer, a second, earlier timer can sit beside the old one. The old one finds nothing due and does nothing.
- The database cases use `agreed_window` and the `env.admin.sql.begin` call as I read them from other tests; unverified without a database.
What is left or risky: nothing outside this part. Findings 2, 3 and 4 are not touched.

## Founder said
nothing
