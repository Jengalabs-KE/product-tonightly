Status: finished
Model and effort I ran as: sonnet, high
What I did: `POST /plans` takes one new input, `request` (day, window, area, budget a head, head count, and 1 to 6 cards). The plan keeps it and offers the cards as pitches.
The server reads each card's trust label and sources from our own data (the same rules as the Ask's catalog). A card that has ended, was cancelled, closed or is no longer listed refuses the whole plan with 409, naming the card.
The kept request comes back on the plan as `plan.request`. Plans made the old way have none.

Files changed:
- packages/contracts/src/plans.ts (new `PlanRequestInput` and `RequestCardInput`, `CreatePlanBody.request`, `PlanRequest` and `Plan.request`; `planDate` and `proposedWindow` are now needed unless a request brings them)
- apps/api/src/modules/plans/from-request.ts (new)
- apps/api/src/modules/plans/routes.ts (`createPlan` handler, `createLoopPlan` takes an optional request)
- apps/api/src/modules/plans/read.ts (`request` in the plan view)
- packages/contracts/test/plans-request.test.ts (new)
- apps/api/test/plans-from-request.test.ts (new, no database)
- apps/api/test/contract/plans-from-request.test.ts (new, database)
- .handover/pbp62-build.md

Wiring files touched: none (no new route; `createPlan`'s body is extended, so `packages/contracts/src/routes.ts` is unchanged)

Tests run and result:
- `cd packages/contracts && npx vitest run`: pass. `Test Files  4 passed (4)` `Tests  36 passed (36)` (includes the older plans-repeat and contracts tests)
- `cd packages/contracts && pnpm typecheck` and `pnpm lint`: pass
- `cd apps/api && TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/plans-from-request.test.ts test/plans-repeat-time.test.ts`: pass. `Test Files  3 passed (3)` `Tests  40 passed (40)`
- `pnpm --filter @tonightly/api typecheck` and `pnpm --filter @tonightly/api lint`: pass, no output
- `apps/api/test/contract/plans-from-request.test.ts` (8 tests): NOT RUN, needs the database. This cloud container has no Docker daemon. Written and typechecked only.
- The older database plan tests (plans-repeat, plans-lifecycle, plans-slots, plans-card, and the rest): NOT RUN, need the database. I did not change the older create path beyond renaming `body.planDate` and `body.proposedWindow` to local names after a check; the typecheck passes.

Self-check against the brief:
- "An Ask for tonight, Westlands, 4 people, 2,000 each gives a plan with those five fields and 3 pitches with sources": the database test "gives a plan with the five fields and 3 pitches with sources and trust labels" checks the date, window, area, `loop.headCount`, the kept budget (200000 KES), 3 pitches from 2 places and 1 event, each card with a non-empty source and a trust label. Not run (needs the database). The contract and the pure rules behind it are tested and pass (`plans-request.test.ts`, `plans-from-request.test.ts`).
- "an ended card cannot be pitched": pure test "an ended card cannot be pitched" passes (ended event, 3-hour rule for no end time, cancelled, closed place, unlisted). The database tests "an ended event cannot be pitched, and no plan is made" and "a cancelled event, a closed place and a place no longer listed..." check the 409 and that no plan row is left. The database ones are not run.
- "older plan tests pass": the contract tests of older plan bodies pass (`plans-repeat.test.ts`, `plans-request.test.ts` case "without a request, the day and the window are still needed"). The older database tests are not run (no database here). Typecheck of the API passes with them in place.

Known limits:
- The budget a head has no column on `plans` and a migration is outside this part's files, so it is kept inside the plan's `settings.request` (jsonb; the settings check constraint ignores unknown keys; a fork copies only a fixed list of settings, so a fork does not inherit it). It is kept and shown, not enforced: it is not turned into the organiser's private budget and does not flag pitches.
- The ended-card rule runs when a plan is made from a request. The route that adds a pitch later (`POST /plans/:planId/pitches`, `addLoopPitch` in `apps/api/src/modules/pitches/routes.ts`) still checks only that the item is listed. That file is outside this part.
- A card must be a place or an event id. The J-journey case "Unconfirmed card from what the user typed" (no id) is not covered.
- Tilly's line on a card (`reason`) is kept in the plan's request, not written to the pitch's `reason` column.
- 4 or more cards in Simple mode are refused by the older rule (Simple offers 2 or 3); the caller sets `mode: "open"` for up to 6.
- The pitch `source` is `search` for these cards (the add-pitch path does not allow `tilly`).
- Server-side checks on fit (card inside the area, price under the budget) are the Ask's job (`pex44`) and are not repeated here.
- I once wrote a file edit with a shell heredoc (the contract's `CreatePlanFields` change) instead of the Edit tool. The result is the same text; nothing else was affected.

What is left or risky:
- Run `bash apps/api/scripts/test-db.sh` and then `pnpm --filter @tonightly/api test:db` (or the contract folder) on the server where Docker is, to run `test/contract/plans-from-request.test.ts` and the older plan tests. This is the main open check.
- `apps/api/src/modules/pitches/routes.ts`: call the same card check (`loadCards` from `plans/from-request.ts`) in `addLoopPitch` so a pitch added later cannot be an ended card. A follow-up row.
- A column for the budget a head on `plans` (new migration) if later rows (pbp65 re-plan, pbp64 Tilly's picks) want to query it, instead of reading `settings.request`.

## Founder said
nothing
