# plg3g2 targeted check 1 (after fix1c)

Check: 1
Fixed: 1
Still open: 0
1. [major] fixed packages/contracts/src/guests.ts:121,156 `resetPlanLink` now carries `query: ResetPlanLinkQuery` (`z.strictObject({ confirm: z.enum(["true"]).optional() })`), so `RequestOf<"resetPlanLink">` gets an optional `query` (packages/contracts/src/routes.ts:293) and `createClient` writes it to the URL on any method, POST included (packages/contracts/src/client.ts:38-46). The server parses the query for every route from the contract, method-blind (apps/api/src/lib/http.ts:109-111), before the handler runs, so other keys and values are 400 with no DB work. The handler reads `query.confirm === "true"` (apps/api/src/modules/plans/guests-admin.ts:119); `asOrganiser` still runs first (line 120: members 403, others 404), and the 409 is thrown before the `update public.plans` at line 134, so a refused reset writes nothing. Proof in tests: apps/api/test/contract/plans-guests.test.ts:170 (typed call, no query, expects `ApiCallError` 409 with both numbers), :179-183 (raw 409 body read under `error`, which closes the related minor 2), :189 (confirmed reset through `org.client.call("resetPlanLink", { query: { confirm: "true" } })`), :229-235 (five bad query strings get 400); packages/contracts/test/guests.test.ts:22-30 (schema strict, route has a query and no body).
Tests: pass (DB tests: pending, see below)

## Notes on fix1c's own diff (no new blocker or major)

- Empty call on an open plan: the query is optional and `{}` parses (guests.test.ts:23); the existing typed calls with no query at plans-guests.test.ts:97, 116, 152 and 214 are unchanged and typecheck.
- Callers: no code in `apps/` or `packages/` outside the API module and its tests calls `resetPlanLink` or `/link/reset`, so no app still sends the old body. A raw caller that still sends `{ "confirm": true }` as a body has it ignored (the route has no body schema) and gets the 409: the safe direction.
- The exemption in packages/contracts/test/contracts.test.ts:32 names `resetPlanLink` only (`n !== "resetPlanLink"`); the body-not-on-GET check on line 33 and the staff-roles check on line 31 are unchanged. No other test or check in the diff was loosened.
- Other route binders (bookings/self, seen, takes, ask, whatsapp) read `def.query` the same way, but this route is mounted only through `mountRoutes` (apps/api/src/app.ts:103 via plans/routes.ts:96), so they are not involved.
- Behaviour change, not a defect: `?confirm=false` and `?confirm=` are now 400 where the old body `{ confirm: false }` meant "not confirmed". The fix1c hand-over names this.

## Test runs

(filled in below as runs finish)
