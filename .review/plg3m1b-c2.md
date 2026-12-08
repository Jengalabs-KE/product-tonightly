Check: 2
Fixed: 1
Still open: 0
Tests: not run yet (draft from reading the code; test run follows)

## The major (round 2 finding 1, K3 counted from `created_at`): fixed (by reading; tests pending)
- `timers.ts:54` `loopStartOf(row)` = `max(created_at, movedAtOf(row))`. `clockPlan` (`timers.ts:68`) and `suggestionsCloseAt` (`timers.ts:80`) both use it, and `loadLoop` (`loop.ts:139`) imports the same helper. So K1, K3 and (shape D) K4 count from the same start in the route, the stored deadline and the timers.
- `pitches/routes.ts:123` is the only reader of `suggestionsCloseAt`; it now gets a cutoff from the move time, not the made time.
- `movedAtOf` is unchanged code, only moved: a missing, non-string or unparseable `moved_at` gives 0, so `max` falls back to `created_at`.
- No other place in `apps/api` counts K3 from `created_at`. `services/whatsapp/src/people/deadlines.ts` has its own K3 for WhatsApp-only plans; it does not read `public.plans` or `moved_at`, so it is outside this fix.
- Import cycle: `loop.ts -> timers.ts -> bookings/self/routes.ts -> plans/read.ts -> loop.ts` already existed before fix2 (`loop.ts` imported `LOOP_TIMER_KINDS` and `scheduleNightTimers` from `timers.ts`). fix2 adds one more function import, used only inside `loadLoop` at call time, never at load, so the cycle cannot break at load.
