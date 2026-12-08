Status: finished
Model and effort I ran as: sonnet, medium
What I did: Finding 1: `addLoopPitch` and the older (non-loop) path of `createPitch` now run `loadCards` (the plan-creation rule) after the existing `not_listed` 404 check. An ended or cancelled event or a closed place is 409 `conflict` with the plain reason alone (`loadCards` has a `single` flag: no "Leave it out", the path is `placeId`/`eventId`, not `request.cards.0`).
Finding 2: `reason` is gone from `RequestCardInput` (400 now); `keptCard` always writes `reason: null`; `requestOut` reads any older saved reason back as null. `PlanRequestCard.reason` stays nullable. Comments fixed.
Files changed: apps/api/src/modules/plans/from-request.ts, apps/api/src/modules/pitches/routes.ts, packages/contracts/src/plans.ts, apps/api/test/plans-from-request.test.ts, apps/api/test/contract/plans-from-request.test.ts, packages/contracts/test/plans-request.test.ts, .handover/pbp62-fix1.md
Wiring files touched: apps/api/src/modules/pitches/routes.ts (import and two calls). plans/routes.ts not changed.
Tests run and result:
- `cd packages/contracts && npx vitest run test/plans-request.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  11 passed (11)`.
- `cd packages/contracts && pnpm typecheck && pnpm lint`: pass (no output).
- `cd apps/api && TEST_DB_REUSE=1 npx vitest run test/plans-from-request.test.ts test/plans-repeat-time.test.ts test/route-table.test.ts`: pass. `Test Files  3 passed (3)`, `Tests  41 passed (41)`.
- `pnpm typecheck` and `pnpm lint` in apps/api: pass (no output).
- NOT RUN (no database here): `apps/api/test/contract/plans-from-request.test.ts` (typechecked and linted only) and the older database plan tests.
Self-check against the brief:
- Ended event (also no end time, 3 h after start), cancelled event, closed place (temporarily, permanently) refused with 409 and no pitch row: written as a database test ("an ended, cancelled or closed item cannot be added...", counts pitch rows before and after); NOT RUN. The rule itself is `whyNotPitchable`, covered by the existing pure tests, and a new no-database test of `loadCards` with `single` (ended event: 409, message is the reason alone) passes.
- A live, open item can still be added; an unlisted item still gets 404 `not_listed`: same database test (not run). The 404 check runs first, unchanged.
- Body whose card carries `reason` is 400: contracts test, passes. Also a database test through `createPlan` (not run).
- A kept card's `reason` is null: `apps/api/test/plans-from-request.test.ts` (keptCard given a reason, and requestOut on older settings), passes.
Callers of `addLoopPitch` (all in `createLoopPlan`'s transaction, so a 409 rolls the whole plan back and leaves no half-made plan):
- older create path `options`: now refuses an ended or closed option with 409 (before, it only checked "live"). Two exceptions (cancelled, closed) are the same rule as the request path.
- repeat of an earlier plan (`repeatOfPlanId`): its options go through the same loop, so an ended event or a closed place from the old plan now refuses the repeat with 409 and the reason. This is a behaviour change to note.
- request path: the cards were already checked by `loadCards`; the second check inside `addLoopPitch` is the same rule, same transaction.
- Tilly's pick (`addConciergePitch` in tilly-pick.ts): does not call `addLoopPitch`; it checks only "live". That file is outside this part, so it is unchanged.
Known limits:
- Tilly's pick still checks only "live" (finding 1's text named `addLoopPitch` only).
- Database tests are written, typechecked and linted, not run.
- Minor findings 3 to 9 left alone, as the brief says.
What is left or risky: Round 2 with a fresh reviewer. The repeat path now refuses a repeat whose old option is over; if that is not wanted, repeat needs its own handling.

## Founder said
nothing
