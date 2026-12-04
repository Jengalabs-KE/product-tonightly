Status: finished
Model and effort I ran as: sonnet, medium
What I did: `expirePlan` now also expires a self booking that waits for the organiser's OK (`draft` or `counter_offered` with `awaiting_approval` set), through the same `changeBooking` call, clearing both approval columns.
Added tests: a real waiting draft (standing approval, party of 7 over a limit of 6, through the route), a real waiting counter-offer (another time outside the window), and dedupe-key / `already_sent` checks for K4 and K13. Updated the doc comments (once per plan for each organiser).
Files changed: apps/api/src/modules/plans/timers.ts, apps/api/test/contract/plans-timers.test.ts, .handover/plmn04-fix1b.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile --filter @tonightly/api...`: did not finish ("Ignored build scripts: esbuild"); some other workspace packages (services/notify, services/agents, packages/ranking) lack their dependencies here.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine --filter @tonightly/contracts run build`: geo and huddle-engine built ("Done"); contracts printed nothing further in the tail I read.
- `npx tsc --noEmit -p apps/api/tsconfig.json`: 65 errors, ALL in `services/notify`, `services/agents` and `packages/ranking` (missing `zod`, `@tonightly/geo` types, because the install did not complete). Zero errors under `apps/`. So the typecheck did NOT pass cleanly in this session; it needs a full install to confirm.
- `npx eslint` on the two changed files: clean (no output).
- `plans-timers.test.ts`: NOT RUN. No Docker and no Supabase stack here (`test-db.sh` needs the `supabase_db_tonightly` container; local Postgres 16 is installed but not running and has no Supabase schemas). It goes to the server database gate. The new tests were not seen to fail before the fix.
Self-check against the brief:
- Waiting draft ends expired, both columns null, plan expired: test "a draft waiting for the organiser's OK ends expired..." (not run).
- Waiting counter_offered does the same: test "a counter-offer waiting..." (not run).
- Approve after expiry gives 409 `plan_closed`: asserted in both new tests (not run).
- Existing `handed_off` case and confirmed table: query still selects `handed_off`; existing tests unchanged (not run).
- K4 and K13 dedupe keys and `already_sent`: asserted in the existing K4 and K13 tests (not run).
Known limits: nothing in this part ran against a database. The new tests rely on `lockedPlan` (plan set to `locked` by hand, no timers), so they insert a due `plan_expire` timer themselves.
What is left or risky: run `plans-timers.test.ts` and a full typecheck on the server. If a new test fails, check the `booking_events` detail key `what` and the exact `approval_reasons` value (`["party_size"]`).

## Founder said
nothing
