Status: finished
Model and effort I ran as: sonnet, medium
What I did: Merged origin/main (G2 migration is now on main; conflicts in app.ts and contracts routes.ts resolved by keeping both import sets). Fixed check-2 findings 2, 3, 4 in apps/api/src/modules/guests/routes.ts and added three DB tests.
Files changed: apps/api/src/modules/guests/routes.ts, apps/api/test/guests/guest-routes.test.ts, apps/api/src/app.ts and packages/contracts/src/routes.ts (merge conflict resolution only), .handover/pguest-fixf.md

| Finding | Change | Test |
|---|---|---|
| c2-1 (major, G2 tables missing) | Closed by the merge: `20261204130000_g2_01_group_loop.sql` is now in this branch via origin/main | `guest-routes.test.ts` must run with `pnpm --filter api test:db` (NOT RUN here: no Docker on this Mac) |
| c2-2 (major, withdrawn pitches) | `pi.status = 'active'` in the card query and in the vote lookup | "a withdrawn option is not shown and a vote on it is refused" |
| c2-3 (minor) | `and p.kind = 'plan'` in loadPlan | "a party link code does not open the plan guest routes" |
| c2-4 (minor) | Simple mode: In moves the pick; Maybe/Pass clears only that option | "Maybe or Pass on another option keeps the pick" |

Tests run and result:
- `pnpm --filter api typecheck`: pass, no output
- `pnpm --filter api exec eslint src/modules/guests test/guests src/app.ts`: pass, no output
- `pnpm --filter @tonightly/contracts typecheck`: pass
- `pnpm --filter @tonightly/contracts test`: Test Files 2 passed (2), Tests 11 passed (11)
- `vitest run --root test/guests window`: Tests 1 passed (1)
- `pnpm --filter api test:db`: NOT RUN (no Docker on the Mac; heavy gate path is the server's)
- Guest Playwright suite against real API: NOT RUN

Self-check against the brief:
- Each blocker/major has a fix and a test: yes, table above. The new tests are written but have not been executed.
- No file outside the list changed: app.ts and contracts routes.ts changed only by the merge conflict resolution (allowed paths apps/api/**, packages/contracts/**). The merge also brought in other files from main; that is the merge, not my edit.
- Hand-over finished and pushed: yes.

Known limits: DB tests and the real-API Playwright run have not run. The first merge commit accidentally included two macOS sed backup files; removed in the next commit. The server should run `pnpm --filter api test:db` and the guest Playwright suite against the real API.
What is left or risky: the three new DB tests are unrun; the open major c2-1 needs that DB run to close fully.

## Founder said
nothing
