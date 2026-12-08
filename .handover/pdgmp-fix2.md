Status: finished
Model and effort I ran as: sonnet, medium
What I did: Both public reads of `place_sources` (`getPlace` credits, ask catalog sources) now add `source <> 'google_maps_web'`, using one shared constant in `places/public-sources.ts`.
Added a no-database test (fake db records SQL and values), a database contract test and an ask label test. A search of `apps/` found no other public read of `place_sources` (the rest are admin tests and README text).
Files changed: apps/api/src/modules/places/public-sources.ts (new); apps/api/src/modules/places/routes.ts; apps/api/src/modules/ask/catalog.ts; apps/api/test/public-sources.test.ts (new); apps/api/test/contract/places-approvals-system.test.ts (one test added, none changed); apps/api/src/modules/ask/test/source-label.test.ts (new); .handover/pdgmp-fix2.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter '@tonightly/api^...' build`: pass
- `TEST_DB_REUSE=1 ... vitest run test/public-sources.test.ts`: pass. "Test Files 1 passed (1)", "Tests 2 passed (2)"
- `pnpm --filter @tonightly/api typecheck`: pass (no errors)
- `pnpm --filter @tonightly/api lint`: pass (no errors)
Database tests owed (server gate): no local Postgres/Docker in this session, so not run:
- `timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/places-approvals-system.test.ts` (new test "a google_maps_web source row gives no credit, signed in or out")
- `timeout 900 pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/source-label.test.ts`
Self-check against the brief:
- getPlace returns no google_maps_web credit, signed out or in: the no-database test checks the credits query for both callers; the contract test covers it on a real database (owed).
- Place with only a google_maps_web row has empty credits: contract test (owed).
- Ask catalog sources leave google_maps_web out; label is the other source, or "Plansy listing": no-database test checks the SQL; `source-label.test.ts` checks the labels (owed).
- No-database test fails without the change: I stashed the edits to routes.ts and catalog.ts and re-ran it: "Tests 2 failed (2)"; with the edits back: "Tests 2 passed (2)".
- Existing credit assertions not weakened: the contract test file's diff only adds one test.
- Round 1's fix stays: no change to the job; no `place_field_values` row is written.
Known limits: the no-database test checks the SQL text and values, not what Postgres returns; the contract test covers that once run on the server.
What is left or risky: finding 3 (low, `services/gmaps/README.md`) left as asked. The label for any other unlisted source still reads "Listing" (unchanged).

## Founder said
nothing
