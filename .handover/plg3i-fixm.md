Status: finished
Model and effort I ran as: sonnet, medium
What I did: Confirmed the failure (8 routes in `guestRoutes`, test expected 7; the 8th is `hereGuestPlan`, `POST /guest/plans/:linkCode/here`, public).
Changed the test title and count to eight, and added an assertion that `hereGuestPlan` is one of the names.
Left `guestAdminRoutes` (7) alone; it does not fail.
Files changed: packages/contracts/test/guests.test.ts, .handover/plg3i-fixm.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/contracts exec vitest run test/guests.test.ts`: pass (before: 1 failed | 9 passed, "expected length 7 but got 8"; after: Test Files 1 passed (1), Tests 10 passed (10))
- `pnpm --filter @tonightly/contracts typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm --filter @tonightly/contracts lint`: pass (`eslint .`, no output)
- `pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts`: not run (needs the database: "Container supabase_db_tonightly is not running. Run pnpm db:start.")
Self-check against the brief:
- guestRoutes expected to have eight routes, all public and under /guest/plans/:linkCode, including hereGuestPlan: the test now asserts length 8, contains hereGuestPlan, and the loop checks path prefix and access "public"; it passes.
- No source file changed: I edited only the test file; apps/api/src and packages/contracts/src untouched.
- Typecheck and lint pass: see above.
- Hand-over pushed: yes.
Known limits: route-table test in apps/api not run (no database here).
What is left or risky: nothing

## Founder said
nothing
