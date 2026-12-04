Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved the two conflict blocks left by the merge of main into plg3m2: both `forkHandlers` and `tillyPickHandlers(createLoopPlan)` are in `planHandlers`; the plan schema has both `thenNote` and `card`.
Then built the local packages the API needs (huddle-engine, geo: build output only, not committed), ran typecheck, lint and tests.
No other file needed a change.

Files changed:
- apps/api/src/modules/plans/routes.ts
- packages/contracts/src/plans.ts
- .handover/plg3m2-fixm.md

Wiring files touched: none

Tests run and result:
- `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)"`: prints nothing after the fix (checked before the first marker edit it printed 7 lines in the two files only).
- `pnpm --filter @tonightly/contracts typecheck`, `lint`: pass (no output errors).
- `pnpm --filter @tonightly/contracts test`: pass. "Test Files 3 passed (3), Tests 18 passed (18)".
- `pnpm --filter @tonightly/api typecheck`, `lint`: pass (no errors). Before it, typecheck failed only because `@tonightly/huddle-engine` and `@tonightly/geo` had no build output; building them fixed it.
- DB tests ran on a local Postgres 16 (PostGIS, pgvector 0.8, stand-in auth/realtime/storage/vault, all migrations applied, port 54422), with `TEST_DATABASE_URL` overridden and `TEST_DB_REUSE=1`:
  `npx vitest run test/contract/plans-fork.test.ts test/contract/plans-repeat.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-card.test.ts test/plans-repeat-time.test.ts test/route-table.test.ts test/coverage.test.ts`: pass. "Test Files 8 passed (8), Tests 102 passed (102)".
- App typechecks outside contracts and API: not run.
- No GitHub Actions run.

Self-check against the brief:
- No marker in the tree: the `git grep` of step 2 prints nothing.
- Both handler spreads are in `planHandlers`: route-table, coverage and plans-fork pass.
- Plan schema has `thenNote` and `card`: typecheck passes; plans-fork and plans-card pass.
- plg3m3 repeat routes: plans-repeat (API), plans-repeat-time and the contracts tests pass; the merge did not change those files in this part.
- fix1 (approval-needed fork plus "yes" is 409, nothing changes): covered in plans-fork, which passes.
- Typecheck and lint pass for contracts and API.

Known limits:
- A first test run on a local database with pgvector 0.6 failed 67 tests because the migrations need `sparsevec` (pgvector 0.7 or newer). After upgrading pgvector the same files all passed. Not a code problem.
- I did not check whether `afterMemberLeaves` in `fork.ts` still matches main's `removeMember` body beyond what the passing tests show.
- The App typecheck of apps that import contracts was not run.

What is left or risky: nothing

## Founder said
nothing
