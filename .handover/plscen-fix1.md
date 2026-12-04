Status: finished
Model and effort I ran as: Sonnet 5.5, medium

What I did: Decided the walk was wrong, not the product. The API driver now models K13 and K22 and accounts for the leftover K22 after check-in.
One `it.fails` (sc-05, K22 expiry) is now a plain `it`, because the product does expire the plan.

Files changed:
- apps/api/test/scenarios/driver.ts
- apps/api/test/scenarios/sc-05.test.ts
- .handover/plscen-fix1.md

Wiring files touched: none

## Decision: harness, not product

- The night timers are set correctly. `apps/api/src/modules/plans/loop.ts` calls `scheduleNightTimers` at lock (line 255) and on settle (line 211). `timers.ts` `nightTimes` gives K13 = 2 hours before the table (or the lock if later) and K22 = table + 48 hours, as plan/12 1.6 lines 201 and 210 say. The driver had no `walkin_offer` name and never armed either timer.
- Leftover timers after "We're here": lazy clearing is accepted.
  - `timers.ts` header (lines 13 to 16): a timer that no longer applies does nothing, and the sweep marks it fired.
  - `expirePlan` returns `not_applicable` unless the plan is `locked`, `booking` or `booked` (line 170). `walkInOffer` does the same outside `locked` and `booking` (line 145).
  - plan/12 K22 applies only "with no check-in and no answer". T11 (1.3) does not require timers to be stopped at the tap.
  - G10 (line 615) asks that no timer is left pending. The walk now gets there by letting the sweep fire K22, and checks that nothing happens.
  - The oracle walk (`tests/scenarios/sc-21-30.test.ts` line 48) writes this as `cancel("K22")`. It models that K22 no longer matters, not when the database row is cleared.

## What the walk now checks

- Every step T2, T3, T4 or T5: K13 and K22 are pending at the API's times, and those times equal table - 2h and table + 48h (within 1 s).
- `weAreHere`: fires K13 while `booked`; job result `not_applicable`, no `plan_walk_in` notification, state unchanged.
- `bookAndGo`: after T11, fires K22; job result `not_applicable` (`happened`), no new notification, state unchanged, then no pending timer in walk or database.

## Tests run and result

`TEST_DB_REUSE=1 heavy -- npx vitest run test/scenarios` (in apps/api): pass
```
 Test Files  7 passed (7)
      Tests  27 passed | 15 expected fail (42)
```
`heavy -- pnpm --config.verify-deps-before-run=false turbo run typecheck lint --filter=@tonightly/api`: pass
```
 Tasks:    4 successful, 4 total
```
Nothing under `tests/scenarios` changed, so no extra run there. The full `apps/api` suite was not run; only scenario tests changed.

Set-up needed in this worktree (it had none): `pnpm install --frozen-lockfile --prefer-offline` (it ended with ERR_PNPM_IGNORED_BUILDS for esbuild and sharp after adding the packages; I approved nothing), then a build of `./packages/*`.

## Expected-fail changes (gate run: 6 expected fail, 10 skipped; now 15 expected fail, 0 skipped)

The 10 skipped were all `it.fails` cases behind a failing `beforeAll`. Nine now run and are still expected fails:
- sc-04: shorter trip decides a tie
- sc-05: options keep the offered order; invited silent friend is told at the lock
- sc-06: the decided line says it was the organiser's pick
- shapes-bc: a slot tie goes to the earlier slot (shape B and shape C)
- shipped-app: organiser can record own booking; "We're here" moves to happened; check-in writes a visits row

The tenth, sc-05 "the plan expires at K22 when nobody says anything", is now a plain `it` and passes. Its comment is corrected.

## Self-check against "Done when"

- Decision with code and plan lines: above.
- Every locking step checks K13 and K22: `step()` calls `armNight()`; scenario run passes.
- Leftover timers accounted for: `bookAndGo` and `weAreHere`, as above.
- 10 skipped now run, 0 skipped: count line shows none.
- 0 failed; expected-fail changes named: above.
- Nothing removed or weakened: the only assertion change is `it.fails` to `it` in sc-05; the pending-timers and 1 s time checks are unchanged.
- Hand-over finished and committed: this file.

Known limits:
- After a check-in the K22 row stays pending in the database until table + 48h. This is by design in `timers.ts`.
- The walk does not cover K13 actually offering walk-ins from `locked` or `booking`; `test/contract/plans-timers.test.ts` has K13 tests.
- The other expected fails were not each re-checked for the reason they fail; the K22 one was the only one that changed result.

What is left or risky: If the founder wants the database to hold no pending timer right at check-in, that is a product change (stop the night timers in the check-in route of `bookings/self/routes.ts`), and the walk would then cancel K22 at T11.

## Founder said
nothing
