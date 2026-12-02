# Targeted check: pguest, after round 2

Check: 2
Fixed: 0
Still open: 1
1. [open] r2-1 apps/api/src/app.ts:43, apps/api/src/modules/guests/routes.ts:36 The five guest-token routes are now written (contract in `packages/contracts/src/guests.ts`, handlers in `apps/api/src/modules/guests/routes.ts`), and their shapes match what the web page sends and checks (`apps/web/app/(guest)/_lib/guest/backend.ts`, `contract.ts`). But the major is not fixed with a test, and merging it as it is would break the page:
   - The handlers read and write G2 tables and columns (`plan_guests`, `votes.guest_id`, `votes.kind`, `plans.mode`, `plans.shape`). The G2 migration (`20261203140000_g2_01_group_loop.sql`) is only on `oracle/p11schema`. It is not on `oracle/pguest` and not on `main`. So the only test of the routes (`apps/api/test/guests/guest-routes.test.ts`) has never run, and it cannot pass on this branch: `test-db.sh` builds the test database from this branch's migrations, which lack those tables.
   - The routes are mounted in `app.ts`. On a database without G2, every guest call fails in SQL (undefined column), so the API answers 500. The web page reads a 500 as "unavailable" and shows "That didn't work on our side". Today, with no route, the API answers 404, and the page falls back to the earlier phone-and-code page (`p/[code]/page.tsx:29`). So if this branch merges before p11schema, every `/p/<code>` link stops working. The fix's hand-over names the missing migration but not this effect.
   - Round 2 also asked for a short follow-up that runs this page and its Playwright suite against the real API. That has not happened. Every browser check still runs on the mock.
   What closes it: merge the G2 migration first (or base this branch on it), then run `pnpm --filter api test:db` on the server with `guest-routes.test.ts` passing, then run the guest Playwright suite against the real API. Until then, record pguest as "built on the mock, routes written, not run".
Tests: pass (only the checks that could run here, listed below; the API database test did not run)

## New issues in the fix (found while reading it; not round 2 findings)

These do not change the count above. They need a fix before or with the DB run.

2. [major] apps/api/src/modules/guests/routes.ts:75 and :192 The card lists every pitch on the plan, and a vote is accepted on any of them, including `withdrawn` and `replaced` pitches (`pitches.status`, b08_05). G2's own `private.guest_plan_card` lists `pi.status = 'active'` only. Pitches really do get withdrawn: removing a member withdraws their pitches (`modules/plans/routes.ts:329`). Result: a guest sees a place that is no longer an option, can pick it, and believes they voted, while the winner rule ignores it. Fix: add `and pi.status = 'active'` to both queries, and add a test that a withdrawn pitch is not shown and a vote on it is refused.
3. [minor] apps/api/src/modules/guests/routes.ts:42 `loadPlan` does not check `p.kind = 'plan'`. A party's link code also opens these routes, so a guest could join a party as a light plan guest. The existing link route (`modules/plans/routes.ts:233`) does check it. Fix: add `and p.kind = 'plan'`.
4. [minor] apps/api/src/modules/guests/routes.ts:197 In Simple mode, a Maybe or Pass on option B deletes the guest's pick on option A (`kind = 'pick' or pitch_id = ...`). The contract says only In moves the pick. The web page does not send Maybe or Pass in Simple mode today, so no guest hits this through the page. Fix: clear the pick only when the value is In, or refuse Maybe and Pass in Simple mode.

## Round 2 minor and low (outside this check's scope, noted for the record)

- r2-2 (minor, what "out" does to a pick): the rule is now written in both contract comments and kept by the handler (out deletes the pick; out guests are left out of totals, "N in" and the winner). Its test is in `guest-routes.test.ts` and has not run (same reason as finding 1).
- r2-3 (low, e2e end state): fixed. The test now expects `you-are-in`, then "Your pick: Saffron Yard" after "Done". It passed at 390 and 1440.

## Checks I ran (cloud container, branch as it is at f74f34a)

- `pnpm install --frozen-lockfile`: dependencies installed (ended with the usual "ignored build scripts" notice).
- `pnpm --filter @tonightly/contracts test`: `Test Files 2 passed (2)`, `Tests 11 passed (11)`.
- `pnpm --filter @tonightly/contracts typecheck`: pass, no output.
- `pnpm --filter "api^..." build`, then `pnpm --filter api typecheck`: pass, no output.
- `pnpm --filter api exec eslint src/modules/guests test/guests src/app.ts`: pass, no output.
- `pnpm --filter api exec vitest run --root test/guests window` (the database-free unit test, run without the database setup): `1 passed`.
- `pnpm --filter "@tonightly/web^..." build`, then `pnpm --filter @tonightly/web build`: pass.
- Playwright guest suite (`apps/web`, `-c "app/(guest)/_e2e/playwright.config.ts" --trace off`, local Chromium, port 5186, started and stopped by Playwright): `22 passed (13.3s)`. Runs on the mock.
- NOT RUN: `pnpm --filter api test:db` (includes `guest-routes.test.ts`). This container has no Docker daemon. And on this branch the test database would be built without the G2 migration, so the test would fail even on the server.

## Rules

- The fix stays in `packages/contracts`, `apps/api` and `apps/web/app/(guest)`. No `main` changes, no secrets, no personal data in fixtures (test names "Amani", "Zuri" are made up). Commits are by "Jenga Labs" with no AI credit line. No CI was run.
- The fix ran on Sonnet, medium. Rule 4 says Sonnet for small fixes. Writing five new API routes on a new schema is a feature build, so Opus would have been the right model.
- Nilay must be told: this targeted check leaves one major open (decision 144).
