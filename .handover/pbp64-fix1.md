Status: finished
Model and effort I ran as: sonnet, medium
What I did: the live route `POST /plans/:planId/tilly-picks` now builds `SuggestAgent` with `explore: explorePicksPort(deps, rt.catalog, user.userId)`; old ports stay.
Added a no-database route test, and a database test that calls the route and checks each pick against the Explore reply.
`candidates.ts` was not changed (the route showed no fault in it).
Files changed: apps/api/src/modules/ask/routes.ts; apps/api/test/picks-wiring.test.ts (new); apps/api/test/pitches-candidates.test.ts; .handover/pbp64-fix1.md
Wiring files touched: apps/api/src/modules/ask/routes.ts
Tests run and result:
- `services/agents: npx vitest run test/suggest-explore.test.ts test/go-live.test.ts`: pass. Test Files 2 passed (2), Tests 48 passed (48)
- `apps/api: TEST_DB_REUSE=1 npx vitest run test/picks-wiring.test.ts test/route-table.test.ts`: pass. Test Files 2 passed (2), Tests 11 passed (11). The new test fails (expected explorePicksPort call) when the routes.ts change is removed.
- `apps/api: npx tsc --noEmit`: no error in src/modules/{ask,pitches,plans} or the tests I touched.
- `apps/api: npx eslint src/modules/ask src/modules/pitches test/picks-wiring.test.ts test/pitches-candidates.test.ts`: pass, no output.
- NOT RUN (no database in a cloud session): `test/pitches-group-limits.test.ts` and `test/pitches-candidates.test.ts` (including the new route test). Written and typechecked only.
Self-check against the brief:
- Route passes `explorePicksPort` to the agent: `test/picks-wiring.test.ts` (run, passes; fails without the change).
- Through the route every pick is an Explore reply card, none ended: new test in `pitches-candidates.test.ts` (database; not run).
- Failing `find_things` uses no run and no fallback: `suggest-explore.test.ts` (run, passes).
- No private limit or left-out count in the route answer: the same new database test checks the route's JSON for the secret words, "200000" and "budgetCap" (not run).
Known limits: places only; no plan budget a head in the request yet; `pitches-candidates.test.ts` and `pitches-group-limits.test.ts` must run on the server before merge. The new no-database test is in `apps/api/test/` because the vitest config only includes `test/**`.
What is left or risky: the route database test is unrun; it calls the route over `env.app` with the member token, as the other Ask tests do.

## Founder said
nothing
