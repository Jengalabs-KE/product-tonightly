# plg3n1-fixk hand-over

Status: finished (with tests left to the server, see Known limits)

Model: sonnet, effort: medium. Attempt 1.

## What I did
- The walk-in timer now writes `plan_walkin_offer` (the existing catalogue id), in both the `alreadySent` check and the insert in `timers.ts`.
- Used the new name in `plans-timers.test.ts` and `scenarios/driver.ts`.
- Removed `later: true` from the `plan_walkin_offer` row in `services/notify/src/catalogue.ts`.
- In `config-catalogue.test.ts`, moved `plan_walkin_offer` from the "later" list to the "written today" list (now three).
- `git grep -n plan_walk_in -- apps services/notify/src` prints nothing. The tests that assert the old name stays unknown are unchanged.

## Files changed
- apps/api/src/modules/plans/timers.ts
- apps/api/test/contract/plans-timers.test.ts
- apps/api/test/scenarios/driver.ts
- services/notify/src/catalogue.ts
- services/notify/test/config-catalogue.test.ts
- .handover/plg3n1-fixk.md

## Wiring files touched
None.

## Tests run and result
- `pnpm --filter @tonightly/notify test`: Tests 219 passed (219); Test Files 10 passed, 1 failed. The one failed suite is `phone-link.test.ts`: it could not load because `expo/tsconfig.base` is not installed in this container (mobile deps). It did not run, and is not related to this change. `api-written-types` and `config-catalogue` are in the passing files.
- `pnpm --filter @tonightly/notify exec tsc --noEmit`: clean.
- API offline whatsapp tests: could not run here. `@tonightly/huddle-engine` is not built, and `turbo` builds fail with "Exec format error" in this container.
- `plans-timers.test.ts`: could not run here (same build problem, and no database). Left to the server.
- `pnpm turbo run typecheck lint --filter=@tonightly/api --filter=@tonightly/notify`: failed here on the same "Exec format error" in the dependency builds. Not run through. Left to the server.

## Self-check
- API writes `plan_walkin_offer` once per plan: code and test updated; test not run here.
- No written type unknown to notify: `api-written-types` passes.
- Row no longer `later`: done; `config-catalogue.test.ts` passes.
- Hand-over written and pushed.

## Known limits
- The API tests, API lint/typecheck and `phone-link.test.ts` need the server (built workspace packages, Docker database, mobile deps).

## What is left or risky
- Run the API tests and the turbo typecheck/lint on the server before merge.

## Founder said
(nothing so far)
