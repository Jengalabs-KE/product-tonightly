# plmn04-fix1 hand-over

Status: finished (2 of 4 findings fixed; 2 named under what is left)
Model: sonnet, effort: medium

## What I did
- Finding 1 (K22 skipped self bookings waiting for the organiser's OK): fixed in `timers.ts`. `expirePlan` no longer filters on `awaiting_approval is null`. It expires those bookings too, stops their self checks, and clears `awaiting_approval` and `approval_reasons` together (the table check `bookings_awaiting_has_reasons` needs both null).
- Finding 4 (`alreadySent` scanned `notifications`): fixed in `timers.ts`. K4 and K13 now insert with `dedupe_key = '<type>:<planId>'` and `on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing`, using the existing unique index `notifications_dedupe_idx`. The old count query is gone. No migration.

## Files changed
- apps/api/src/modules/plans/timers.ts
- .handover/plmn04-fix1.md

## Tests run
- Typecheck (`tsc --noEmit` in apps/api): fails in this session on unbuilt workspace packages (`@tonightly/huddle-engine`, `@tonightly/geo` not found), across many files. The only error in `timers.ts` is that missing-module import at line 18. No error comes from my edited lines.
- Database tests (`apps/api/test/contract/plans-timers.test.ts`): not run. They need Docker and a database, which this session lacks.

## Self-check against "Done when"
- Every finding fixed with its test or named: findings 1 and 4 fixed, 2 and 3 named below. NOT met for tests: no new test was written (see known limits).
- No file outside the list changed: met.
- Targeted tests and typecheck pass: not shown; see Tests run.

## Known limits
- No tests added. The K22 and K13 tests need a database and live in `apps/api/test/contract/plans-timers.test.ts`, which is outside the allowed list (`tests/**`). Suggested test for finding 1: a `handed_off` self booking with `awaiting_approval` set and reasons set; run `expirePlan` past K22; assert booking state `expired`, both approval columns null, self checks stopped, plan `expired`.
- Finding 4 side effect: a plan whose K4 or K13 notification was sent before this change has no `dedupe_key`, so it could get one more notification at most once. No effect on new plans.

## What is left or risky
- Finding 2 (booking-log cause `'user'` for the K22 expiry): not done. It needs `changeBooking` in `apps/api/src/modules/bookings/self/routes.ts` to take a cause. That file is off the list and needs its owner's OK (decision D7). Then pass `'timer'` here and assert `cause = 'timer'` in the K22 test.
- Finding 3 (no walk-in offer when a `booked` plan falls back to `locked` after K13 time): still true on main, not done. The re-arm belongs where the plan falls back (`bookings/self/routes.ts` around line 337, off the list). A handler-only fix in `timers.ts` cannot see the fall-back.

## Blocked on
Nothing.

## Founder said
(nothing yet)
