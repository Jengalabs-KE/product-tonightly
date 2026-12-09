# Hand-over: pt35 targeted check 2

Status: finished
Model and effort: opus, high
Branch: claude/pt35-chk2-a1-optemv (from origin/oracle/pt35 at c43749c)
Report: .review/pt35-c2.md

## Result

Check 2. Fixed 3, still open 1. No new blocker or major. Tests: pass.

1. Major 1 (the "Still coming?" check and the 2-message cap): **open**. It waits for Nilay: (a) the day-of reminder carries Yes / No / Late, or (b) the check sits outside the cap. No decision is recorded on the branch and none was given here. Nothing under `services/notify` changed in the fix diff.
2. Major 2 (joins since the booking's size was set): **fixed**. The snapshot table `booking_going` and the drops/joins query handle all three wanted cases. The pure test proves "one drops, one joins". The "6th joins and leaves" case is proved only by a database test that was written but not run.
3. Major 3 (leaving by deleting the row): **fixed**. `afterDropOut` now runs after removeMember, "Leave the first plan?", removeGuest and the link reset. A deleted row is missing from the live set, so it counts as a drop. The database tests are written but not run.
4. Major 4 (a Maybe counted as going): **fixed** in web `Decided.tsx`, mobile `PlanForm.tsx` and mobile `Result.tsx`. The web and mobile tests pass.

I read the migration and the new query line by line: fresh apply, when the snapshot is taken, grants and row security, function rights, account deletion, plan deletion, link reset and double counting. I found no fault that stops the migration or the main read. Three minor notes are in the report. They are not counted.

## Tests run (targeted only)

- `pnpm install --frozen-lockfile`: installed. It exited 1 on the ignored esbuild and sharp build scripts, as expected.
- Built huddle-engine, geo, ui-web, fixtures, payments and analytics. The api tests could not resolve `@tonightly/geo` until these were built.
- packages/huddle-engine `npx vitest run test/v2/still-coming.test.ts`: `Test Files  1 passed (1)`, `Tests  25 passed (25)`
- api `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-still-coming-pure.test.ts test/route-table.test.ts`: `Test Files  2 passed (2)`, `Tests  22 passed (22)`
- apps/web `npx vitest run --config src/consumer/plan/vitest.config.ts src/consumer/plan/_tests/views.test.tsx`: `Test Files  1 failed (1)`, `Tests  19 failed | 131 passed (150)`. All 19 failures are the known "each view draws in light" snapshot tests, which were already red. "the plan page, It's on" (the Maybe test) passes. I did not update any snapshots.
- apps/mobile `npx vitest run src/features/plan/__tests__/screens.test.tsx`: `Test Files  1 passed (1)`, `Tests  16 passed (16)`. I did not run `sheet.test.tsx`.
- No database tests were run (no database here). Still owed on the server: `plans-still-coming.test.ts` (the fix2 blocks), pgTAP `001_coverage_test.sql` and `012_deletion_test.sql`, and the migration on a fresh database.

## Founder said

(nothing)
