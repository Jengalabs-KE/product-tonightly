Status: finished
Model and effort I ran as: sonnet, medium
What I did: Built the five guest-token API routes (round 2 major) in `packages/contracts` and `apps/api`, mounted them, and wrote the "out" rule into the contract (minor 2). Extended the e2e test (minor 3).
Files changed: packages/contracts/src/{guests.ts,routes.ts,index.ts,common.ts}, packages/contracts/test/guests.test.ts, apps/api/src/app.ts, apps/api/src/modules/guests/routes.ts, apps/api/test/guests/{guest-routes,window}.test.ts, apps/web/app/(guest)/_lib/guest/contract.ts (comment only), apps/web/app/(guest)/_e2e/guest-v2.spec.ts, .handover/pguest-fix4.md

| Finding | Change | Test |
|---|---|---|
| 1 major: guest routes don't exist | `guestRoutes` (GET card, POST join, PUT vote, PUT answer, PUT name; access public, token in `x-guest-token`) in contracts; handlers in `apps/api/src/modules/guests/routes.ts` on the G2 tables (`plan_guests`, `votes`); error codes `link_gone` and `guest_token_invalid` added; route paths match what the web page already calls | contracts: `test/guests.test.ts` (3 pass). API: `test/guests/guest-routes.test.ts` calls all five routes (join, wrong/foreign token 401, unknown link 404, simple-mode pick moves, out, locked 409, winner). NOT RUN: needs the DB. |
| 2 minor: what "out" does to a pick | Rule in `contract.ts` comment and `guests.ts`: out clears the pick; out guests' votes are left out of option totals, "N in" and winner. Handler deletes the pick on out; `buildCard` counts only non-out members and guests | `guest-routes.test.ts` "Out clears the pick and the guest stops counting" (not run: DB) |
| 3 low: e2e end state | Test now also expects `you-are-in`, then after "Done" the "Your pick: Saffron Yard" button | Playwright 22 passed |

Tests run and result:
- `pnpm --filter @tonightly/contracts typecheck`: pass. `test`: `Test Files 2 passed (2)`, `Tests 11 passed (11)`.
- `apps/api: npx tsc --noEmit`: pass (no output, after building workspace deps). `npx eslint src/modules/guests test/guests`: pass.
- `windowOf` checked by hand with tsx (Postgres range -> ISO): correct. Its vitest file cannot start here (api vitest global setup needs Docker/Supabase).
- apps/web: `pnpm typecheck` pass, `pnpm lint` pass, `pnpm test`: `Test Files 17 passed (17)`, `Tests 184 passed (184)`.
- Playwright `app/(guest)/_e2e` after `pnpm build`: `22 passed (13.0s)`.
- NOT RUN: all API database tests (`test:db`, including the new guest-routes test and the coverage test that checks each route has a handler and a test call). Cloud has no Docker/Supabase.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: the one major has routes plus tests (table); contracts test ran, DB test written but unrun.
- No file outside the list changed: `git diff --stat` shows only the files above, all under the allowed paths.
- Hand-over says finished and is pushed.

Known limits:
- The handlers use the G2 migration (`20261203140000_g2_01_group_loop.sql` on `oracle/p11schema`), which is not on this branch's base. They will not run until that migration is merged. I did not copy it (not in my file list).
- Handlers were not run against a real database; SQL is checked only by reading it against the G2 migration. The first DB run may find a column mismatch (for example `plans.occasion` used for the title, `places.locality` for the area).
- Option `photoUrl` is always null and `meta` is only the category (no licensed photos or prices in the schema yet). `winner.why` is null.
- The huddle engine ("most picks wins") is not changed here; it must also skip out guests' picks (this branch deletes the pick on out, so the pick row is gone, but out guests' "vote"-kind rows stay and are left out of totals only on the card).
- Rate limit is per IP via the existing route classes; no extra per-link limit.

What is left or risky: run `pnpm --filter api test:db` on the server once p11schema is merged; then a short follow-up to run the Playwright suite against the real API instead of the mock.

## Founder said
nothing
