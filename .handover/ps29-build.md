Status: finished
Model and effort I ran as: opus (claude-opus-5-5), medium

What I did: wrote the editorial-lane method (docs/product/24), the pure rules and admin actions and screen (Editorial picks), the
migration (table, row-level security, five curator/founder actions with audit rows, guards, takedown drop, read-time check) and
public `GET /editorial`, with unit tests run green and database tests written for the batched gate.

Files changed:
- docs/product/24-editorial-lane.md (new)
- supabase/migrations/20261209092900_ps29_editorial.sql (new)
- apps/admin/src/editorial/rules.ts, contract.ts, data.ts, EditorialForm.tsx (new)
- apps/admin/app/(console)/editorial/page.tsx (new)
- apps/admin/test/unit/editorial-rules.test.ts, editorial-contract.test.ts, editorial-page.test.tsx (new)
- apps/admin/test/db/rights.test.ts (dummy inputs for the five new actions, so its role-gate loop typechecks and covers them)
- packages/contracts/src/editorial.ts, packages/contracts/test/editorial.test.ts (new)
- apps/api/src/modules/editorial/routes.ts, vitest.config.ts, test/editorial.test.ts (new)
- apps/api/test/contract/editorial.test.ts (new)
- supabase/tests/ps29_editorial_test.sql (new); supabase/tests/001_coverage_test.sql (one block: editorial_picks is public-readable)

Wiring files touched:
- apps/admin/src/contract/admin.ts (import + `...editorialActions` block at the end of adminActions)
- apps/admin/src/lib/roles.ts (one `editorial` screen, curator and founder; Nav.tsx reads SCREENS, so it needed no change)
- packages/contracts/src/routes.ts (import + `...editorialRoutes` block at the end)
- packages/contracts/src/index.ts (`export * from "./editorial"`)
- apps/api/src/app.ts (import + `...editorialHandlers` line at the end of allHandlers)
- supabase/migrations/** (the new migration); supabase/tests/001_coverage_test.sql (separate block)
- Not touched: apps/admin/src/server/api/local.ts and apps/admin/src/components/Nav.tsx (both pick the new entries up on their own).

Tests run and result:
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/editorial/vitest.config.ts`: pass
  ` Test Files  1 passed (1)` / `      Tests  6 passed (6)`
- `pnpm --filter @tonightly/admin test`: pass
  ` Test Files  6 passed (6)` / `      Tests  61 passed (61)`
- `pnpm --filter @tonightly/contracts exec vitest run`: pass
  ` Test Files  4 passed (4)` / `      Tests  29 passed (29)`
- typecheck of api, admin, contracts: pass (all three `Done`). Note: api's typecheck needs `@tonightly/huddle-engine` and
  `@tonightly/geo` built first (`pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`); without that it shows 56
  errors, all in other modules and none in mine. Build output is not committed.
- lint of api, admin, contracts: pass.
- Extra, not required: api `test/coverage.test.ts` and `test/route-table.test.ts` run without a database: 2 files, 13 tests passed
  (every route has a handler and a calling test; no duplicate route).
- Extra smoke, not the gate: the migration applied cleanly on a throwaway local Postgres 16 with a stub of the tables it uses, and a
  script exercised every rule (role refusal, trimmed reason, 9/10/20/21, duplicate, other area, closed, stale, paused, takedown, past
  and far month, Nairobi midnight, remove keeps a live month, takedown and purge drop picks, audit rows with the actor). All behaved as
  written. The server was stopped; nothing of it is in the repo.

Database tests for the batched gate:
- supabase/tests/ps29_editorial_test.sql: `pnpm exec supabase test db` (from the repo root, local stack running, after `pnpm db:reset`)
- supabase/tests/001_coverage_test.sql (changed: editorial_picks added to the public-readable list): `pnpm exec supabase test db`
- apps/api/test/contract/editorial.test.ts: `bash apps/api/scripts/test-db.sh` then
  `pnpm --filter @tonightly/api exec vitest run test/contract/editorial.test.ts`
- apps/admin/test/db/rights.test.ts (changed: the five editorial actions join its role-gate loop): needs this migration applied to
  the local database first (`pnpm db:reset`), then `pnpm --filter @tonightly/admin test:db`

Self-check against the brief:
- Publish refused with 9 or 21, allowed with 10 and 20: rules unit test (`publishProblem`, `monthState`) passes; database test steps
  6 (9 refused, 10 allowed, 20 allowed, 21st refused by the action and by the table's trigger).
- No or too short a reason, a duplicate, a place outside the area refused: rules unit tests pass; contract input test; database
  test steps 3 and 4 (action and table both refuse).
- Month turns at midnight Nairobi time, not UTC: rules unit test (20:59:59Z is December, 21:00Z is January; UTC would still say
  December); same check in the contracts test, the API unit test and the database test (`private.editorial_month`).
- GET /editorial gives only this month's published picks of live places, in order, and an empty list otherwise: API unit test with
  a fake database that applies the SQL filters (draft, last month, next month, other area, not showable left out; order kept; empty
  list when not published); database test apps/api/test/contract/editorial.test.ts.
- Only curator and founder can run the actions, each writes an audit row: admin contract unit test (roles, and each SQL function
  calls `admin_begin(..., ['curator','founder'])` and `admin_log`); database test steps 1, 2, 6, 8, 10 and admin rights.test.ts.
- Admin page shows the count, adds, removes and publishes: admin page unit test (count "3 of 10–20 picks", add form with reason,
  remove form per pick, Publish disabled at 3 and enabled at 10, full at 20, warning on a live month below 10, and the add/remove/
  publish going through the console's one door).
- Method doc exists: rules unit test reads docs/product/24-editorial-lane.md and checks every number and heading against the
  constants, and checks the migration uses the same numbers and sentences.
- Hand-over lists the database tests, says finished and is pushed: this file.

Known limits:
- No reorder action: a pick's position is the order it was added; removals close the gap. A curator reorders by removing and
  re-adding. Easy to add later (`editorial.move`).
- Admin's preview cannot see takedowns or opt-outs (those tables are closed to staff reads); the database refuses them on add and
  publish, and the read leaves them out.
- A listing that goes to hidden (a takedown hide) loses its picks for good, even if the takedown is later rejected; the curator adds
  it back. Chosen so a bad venue is gone the same day.
- The opt-out check copies the collections' logic under `private.editorial_*` names, because the collections SQL
  (apps/admin/src/collections/sql) is not in supabase/migrations yet. When it lands, the two can share one function.
- GET /editorial reads with the service key (it must check takedowns and opt-outs, which app roles cannot read) and returns only
  public card fields. The row-level security policy still guards direct reads.
- No real picks committed; all fixtures are made-up places and areas.

What is left or risky:
- Shared files other parts also edit (ps25, ps30): admin.ts, roles.ts, routes.ts, index.ts, app.ts, 001_coverage_test.sql. My
  lines are separate blocks at the end of each list, so merges should be simple, but the integrator should expect conflicts there.
- Database tests are written, not run (brief). The migration was only smoke-checked against a stub, not the full migration chain.
- The Today row in the app waits for prototype v3 (P4.3); no app or web screens were built, as the brief says.

## Founder said
nothing
