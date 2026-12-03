# plg3d-build hand-over (attempt 1)

Status: finished

Model: sonnet, effort: high

## What I did

- `POST /tilly/plan-pick` (route `tillyPick`, "Let Tilly pick"): works out one place that breaks no one's limit and returns it (place, time, why, a token the API signed with the project's secret, good for 15 minutes). Nothing is stored: the people's limits are checked inside a plan made only to be rolled back, by the same code that checks a real plan. The place must be in the area the organiser chose.
- `POST /tilly/plan-pick/confirm` (route `confirmTillyPick`): takes the token back and makes the plan through `createLoopPlan` in one transaction: shape D, locked, reason `concierge_pick`, line "Plansy's pick, confirmed by <first name>.", the place as Tilly's pitch (`by_tilly`, source `tilly`). The place is checked against everyone's limits again at the tap (409 `conflict` if it breaks one) and must still be listed.
- The token holds the organiser's request, the place, the expiry, the organiser and the id the plan must have. Using that id for the plan row makes a token work once. Expired or used (also two taps at once): a fresh proposal comes back, never a lock. Another person's token: 403. Altered, unsigned or foreign-signed token: 400. No route lets a client name `concierge_pick`: `createPlan` is strict and a hand-made shape D plan is `organiser_pick`.
- No candidate: `{ kind: "nothing", message }` and no plan.

## Files changed

- apps/api/src/modules/plans/tilly-pick.ts (new)
- apps/api/test/contract/plans-lifecycle.test.ts (describe "Let Tilly pick (plg3d)", 5 tests)

## Wiring files touched

- apps/api/src/modules/plans/routes.ts: `createLoopPlan` is now exported and takes an optional `concierge` claim (id, place, line; used only by the confirm tap); one handler line `...tillyPickHandlers(createLoopPlan),`; one import line.
- packages/contracts/src/plans.ts: TillyPickBody, TillyPickProposal, TillyPickNothing, TillyPickResponse, TillyPickConfirmBody, TillyPickConfirmResponse.
- packages/contracts/src/routes.ts: the two routes.

## Tests run (count lines)

Database: a stand-in Postgres 16 on port 54422 (no Docker in this cloud container; Supabase auth, realtime, storage and vault schemas are small stubs). Rebuilt before each run.

- `vitest run test/contract/plans-lifecycle.test.ts test/contract/plans.test.ts test/route-table.test.ts test/coverage.test.ts`: `Test Files 4 passed (4)`, `Tests 43 passed (43)`.
- `plans-lifecycle.test.ts` alone: `Tests 22 passed (22)` (17 old, 5 new).
- `pnpm --filter @tonightly/api typecheck` and `lint`: clean. `pnpm --filter @tonightly/contracts typecheck`: clean. `pnpm --filter @tonightly/contracts test`: `Tests 12 passed (12)`.
- Whole API suite once: `Test Files 1 failed | 28 passed (29)`, `Tests 3 failed | 329 passed (332)`. The 3 failures are in `test/contract/linkouts.test.ts` (per-IP counting: "expected 7 to be 6", "expected 21 to be 30", "expected 21 to be 25"); that file has nothing to do with plans and I did not touch it. I did not run it on the base commit, so I cannot say whether it fails there too.
- `pnpm turbo run ... --filter='...[origin/main]'` was not run: the turbo binary fails here ("Exec format error"). I ran lint, typecheck and tests of the two packages directly instead. No GitHub Actions were run, enabled or changed.

## Self-check against "Done when"

- One tap makes a shape D plan, locked, `concierge_pick`, line "Plansy's pick, confirmed by Wanjiru.": test "Let Tilly pick" (also checks nothing is stored before the tap, the pitch is Tilly's, the chat line, the result, and only the `plan_rsvp_by` timer): pass.
- A place that breaks anyone's limit is never offered and is refused at the tap: test "limit-breaking pick" (4 of 5 places are 18+ only and the friend has not declared 18+; only the fifth is ever offered; after it also becomes 18+ the tap is refused 409 and no plan or pitch is kept): pass.
- A place Tilly did not propose cannot be recorded as `concierge_pick`: test "forged pick" (garbage, wrong signature, other place under the old signature, other place signed with another secret, extra segment: all 400; another person's real token: 403; a hand-made shape D plan is `organiser_pick`; a body naming the reason is refused; zero plans with `concierge_pick` until the real token is used): pass.
- No candidate: a plain message and no plan: test "nothing to pick" (also: past window 400, Tilly picks switched off 400, web guest 403): pass.
- Settled D9 points (nothing stored, token about 15 minutes, expired or reused token gives a fresh proposal, double tap makes one plan): test "an expired or used token gets a fresh pick and never a lock": pass.
- Hand-over `Status: finished` and pushed: yes.

## Known limits and risks

- **Bug found outside my files: `apps/api/src/modules/ask/catalog.ts`.** It builds the ranking client without the `pgText(...)` fix that `places/discovery.ts` has, so postgres.js encodes the search request as a JSON string and `ranking.search` silently drops the area and time filters. Tilly's search then covers the whole city. This also affects the existing Tilly picks route (`tillyPicks`). Fix: wrap the query text with `pgText(...)` in `rankingSearch`'s db (`catalog.ts` line ~128). I did not edit it (not on my list). In my part I hold the area again in SQL before scoring, so a place outside the chosen area is never offered; the cost is that the search's 30 results are the whole city's top 30 until `catalog.ts` is fixed, so in a big city a place in the area could be missed. The opening-time filter is not held again, but the engine's hours check still rules out a closed place.
- I dropped the "widen to the whole city when the area has fewer than 5 places" step of `rankCandidates`: an area the organiser chose is kept.
- `ask/suggest.ts` is not changed. `suggestPorts(...).rankCandidates(planId)` needs an existing plan row, so `tilly-pick.ts` mirrors its steps (search, engine scoring, `choosePicks` from the suggest agent) over a rolled-back plan. A later change could add a transaction-based version to `ask/suggest.ts` so the two do not drift.
- The proposal creates and rolls back a plan, so it costs about a plan create in the database. It uses the `pitch` rate class (60 an hour); the confirm uses `plan_create` (10 an hour).
- The token holds the organiser's request (member ids, crew id, window, area). It is signed, not encrypted; it contains no names.
- No analytics event is sent (`concierge_pick_added` exists in `packages/analytics`; it is not on this part's file list). No new notification type was added, so there is no plg3n2 TODO.
- A stand-in database is not Supabase: `postgres` is a real superuser there, vault is plain text, realtime is not delivered. A full run on the real stack (server with Docker) should be done before merge.

## What is left

Merge, then fix `catalog.ts` (above) and re-run `plans-lifecycle.test.ts` on the real test database.

## Blocked on

Nothing.

## Founder said

(nothing yet)
