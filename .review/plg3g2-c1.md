# plg3g2 targeted check 1 (after fix1c)

Check: 1
Fixed: 1
Still open: 0
1. [major] fixed packages/contracts/src/guests.ts:121,156 `resetPlanLink` now carries `query: ResetPlanLinkQuery` (`z.strictObject({ confirm: z.enum(["true"]).optional() })`), so `RequestOf<"resetPlanLink">` gets an optional `query` (packages/contracts/src/routes.ts:293) and `createClient` writes it to the URL on any method, POST included (packages/contracts/src/client.ts:38-46). The server parses the query for every route from the contract, method-blind (apps/api/src/lib/http.ts:109-111), before the handler runs, so other keys and values are 400 with no DB work. The handler reads `query.confirm === "true"` (apps/api/src/modules/plans/guests-admin.ts:119); `asOrganiser` still runs first (line 120: members 403, others 404), and the 409 is thrown before the `update public.plans` at line 134, so a refused reset writes nothing. Proof in tests: apps/api/test/contract/plans-guests.test.ts:170 (typed call, no query, expects `ApiCallError` 409 with both numbers), :179-183 (raw 409 body read under `error`, which closes the related minor 2), :189 (confirmed reset through `org.client.call("resetPlanLink", { query: { confirm: "true" } })`), :229-235 (five bad query strings get 400); packages/contracts/test/guests.test.ts:22-30 (schema strict, route has a query and no body).
Tests: pass

## Notes on fix1c's own diff (no new blocker or major)

- Empty call on an open plan: the query is optional and `{}` parses (guests.test.ts:23); the existing typed calls with no query at plans-guests.test.ts:97, 116, 152 and 214 are unchanged and typecheck.
- Callers: no code in `apps/` or `packages/` outside the API module and its tests calls `resetPlanLink` or `/link/reset`, so no app still sends the old body. A raw caller that still sends `{ "confirm": true }` as a body has it ignored (the route has no body schema) and gets the 409: the safe direction.
- The exemption in packages/contracts/test/contracts.test.ts:32 names `resetPlanLink` only (`n !== "resetPlanLink"`); the body-not-on-GET check on line 33 and the staff-roles check on line 31 are unchanged. No other test or check in the diff was loosened.
- Other route binders (bookings/self, seen, takes, ask, whatsapp) read `def.query` the same way, but this route is mounted only through `mountRoutes` (apps/api/src/app.ts:103 via plans/routes.ts:96), so they are not involved.
- Behaviour change, not a defect: `?confirm=false` and `?confirm=` are now 400 where the old body `{ confirm: false }` meant "not confirmed". The fix1c hand-over names this.

## Test runs

Install and the `@tonightly/geo` and `@tonightly/huddle-engine` builds: pass.

- `packages/contracts` `pnpm exec vitest run`: pass. "Test Files  2 passed (2) / Tests  14 passed (14)"
- `apps/api` `TEST_DB_REUSE=1 pnpm exec vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`: pass. "Test Files  3 passed (3) / Tests  12 passed (12)"
- `pnpm --filter @tonightly/api typecheck`: pass (no errors). `pnpm --filter @tonightly/contracts typecheck`: pass (no errors).
- `apps/api` `test/contract/plans-guests.test.ts` (DB tests, first run ever): pass. "Test Files  1 passed (1) / Tests  13 passed (13)", none skipped.
  Database: a local Postgres 16 cluster on port 54422 in this cloud box, with PostGIS 3.4 and pgvector 0.8.7, the Supabase roles (anon, authenticated, service_role, supabase_admin) and small stand-ins for the auth, storage, realtime and vault schemas; all 48 files in `supabase/migrations` applied in order. Run with `TEST_DB_REUSE=1 TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test` (the box sets a stray `TEST_DATABASE_URL` for another project, so it had to be overridden). The stand-ins are not the real Supabase stack, so a run on `jenga-cloud` is still the final word, but every test in the file, including the typed-client 409, the typed-client confirm and the five 400s, passed against the real migrations.
