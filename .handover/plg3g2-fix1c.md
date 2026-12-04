Status: finished
Model and effort I ran as: sonnet, medium
What I did: `resetPlanLink` now has the query schema `ResetPlanLinkQuery` (`confirm` is `"true"` or absent, strict) in place of the body schema. The handler reads `query.confirm` and no longer reads the body.
The 409 DB test now reads `error.code` and `error.message` (typed client and raw), and the confirmed reset goes through `org.client.call("resetPlanLink", { query: { confirm: "true" } })`.
`http.ts` and `client.ts` already handle `query` on a POST, so neither needed a change.
Files changed: packages/contracts/src/guests.ts, apps/api/src/modules/plans/guests-admin.ts, apps/api/test/contract/plans-guests.test.ts, packages/contracts/test/guests.test.ts, packages/contracts/test/contracts.test.ts, .handover/plg3g2-fix1c.md
Wiring files touched: none (`routes.ts` picks up `guestAdminRoutes` unchanged)
Tests run and result:
- install, geo build, huddle-engine build: pass
- packages/contracts `pnpm exec vitest run`: pass. "Test Files  2 passed (2) / Tests  14 passed (14)"
- apps/api `TEST_DB_REUSE=1 pnpm exec vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`: pass. "Test Files  3 passed (3) / Tests  12 passed (12)"
- `pnpm --filter @tonightly/api typecheck`: pass. `pnpm --filter @tonightly/contracts typecheck`: pass.
- eslint on the five changed source and test files: no output (clean).
DB tests: pending (no database stack in this box; `plans-guests.test.ts` was checked by reading against the types and `http.ts`, and it typechecks)
Self-check against the brief:
- Query schema, and the typed client can send `confirm=true`: contract test "the reset query is optional and strict, and the route has no body" passes. The typed call with `query: { confirm: "true" }` in `plans-guests.test.ts` typechecks in apps/api.
- Reset with no query on an open plan still works: the query is optional (`{}` passes in the contract test), and "a reset needs no confirm ..." sends none. DB run pending.
- Decided plan with light guests: the 409 test calls the typed client with no query and reads `ApiCallError` status 409, code and message with both numbers. It also checks the raw body under `error`. Then the confirmed reset goes through the typed client. The reset logic itself is unchanged. DB run pending.
- Unknown query key or another `confirm` value gets 400: contract test covers `yes`, `false` and an extra key. The DB test loops over `?confirm=true&extra=1`, `?extra=1`, `?confirm=yes`, `?confirm=false` and `?confirm=`. DB run pending.
- 409 test reads `error`: `{ error: { code, message } }`, which matches `ApiCallError` in `client.ts` and `ErrorBody`. Not run against a DB.
- This also closes finding 8.
Known limits: DB tests not run. `?confirm=` (empty value) and `?confirm=false` are now 400, not "no confirm". The old body `{ confirm: false }` was accepted; a raw caller who still sends a body gets it ignored.
What is left or risky: I changed `packages/contracts/test/contracts.test.ts`, which said only GET routes may have a query. It now exempts `resetPlanLink`. That file is under the allowed `packages/contracts/test/**`. Any OpenAPI or doc generator that assumed GET-only queries was not checked; `route-table.test.ts` and `coverage.test.ts` pass.

## Founder said
nothing
