# plg3d-build hand-over (attempt 1)

Status: blocked (interim: the code and tests are written, committed and pushed; the database tests have not run yet)

Model: sonnet, effort: high

## What I did

- `POST /tilly/plan-pick` ("Let Tilly pick", route `tillyPick`): works out one place that breaks no one's limit and returns it with a token the API signed (HMAC over the project's secret, 15 minutes). Stores nothing: the people's limits are checked inside a plan made only to be rolled back, by the same code that checks a real plan.
- `POST /tilly/plan-pick/confirm` (route `confirmTillyPick`): takes the token back, makes the plan through `createLoopPlan` (shape D, locked, reason `concierge_pick`, line "Plansy's pick, confirmed by <first name>."), adds the place as Tilly's pitch, in one transaction. The place is checked against everyone's limits again (409 `conflict` if it breaks one).
- The token holds the organiser's request, the place, the expiry and the id the plan must have. Using that id for the plan row makes a token work once. Expired or used (also two taps at once): a fresh proposal comes back, never a lock. Another person's token: 403. A forged or altered token: 400.
- No candidate: `{ kind: "nothing", message }` and no plan.

## Files changed

- apps/api/src/modules/plans/tilly-pick.ts (new)
- apps/api/src/modules/plans/routes.ts (wiring: `createLoopPlan` now exported with an optional `concierge` argument; one handler line `...tillyPickHandlers(createLoopPlan)`; two import lines)
- packages/contracts/src/plans.ts (TillyPickBody, TillyPickProposal, TillyPickNothing, TillyPickResponse, TillyPickConfirmBody, TillyPickConfirmResponse)
- packages/contracts/src/routes.ts (wiring: the two routes)
- apps/api/test/contract/plans-lifecycle.test.ts (describe "Let Tilly pick (plg3d)": 5 tests)

## Tests run

- `pnpm --filter @tonightly/api typecheck` and `lint`: clean. `pnpm --filter @tonightly/contracts typecheck`: clean.
- `pnpm --filter @tonightly/contracts test`: 12 passed (12).
- `route-table.test.ts` and `coverage.test.ts`: 11 passed (11) (so both new routes have handlers and are called by a test).
- `plans-lifecycle.test.ts` (the DB tests): NOT RUN YET. This cloud container has no Docker, so the Supabase test database cannot be built. A stand-in Postgres is being built; if this file still says blocked, the new tests are unproven.

## Self-check

Not yet checkable against a running database. The code paths for each "Done when" line are written and covered by a named test (see the test names in the file).

## Known limits

- `ask/suggest.ts` is not changed. `suggestPorts(...).rankCandidates(planId)` needs an existing plan row, so the proposal mirrors its steps (search, then engine scoring, then `choosePicks` from the suggest agent) over a rolled-back plan inside `tilly-pick.ts`. A later change could add a transaction-based `rankForPlan(tx, ...)` to `ask/suggest.ts` so the two do not drift.
- The candidates come from B25 search without the plan context (no plan yet), so the search itself does not pre-filter by members; the engine does. If all 30 search results fail a limit, the answer is "nothing" even if a place further down would fit.
- The proposal route uses the `pitch` rate class (60 an hour); the confirm uses `plan_create`.
- No analytics event is sent (`concierge_pick_added` exists in packages/analytics; sending it is not on this part's file list). No new notification type was added.

## Blocked on

Running `plans-lifecycle.test.ts` against a real database.

## Founder said

(nothing yet)
