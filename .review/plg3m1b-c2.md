Check: 2
Fixed: 1
Still open: 0
1. [low] apps/api/test/contract/plans-move.test.ts:264 Of the four new tests, only "a friend can still suggest after an older open-vote plan is moved to tonight" fails without the fix. The refusal test sets the organiser's own cutoff in the past, so it never reaches the computed K3 counted from `moved_at`. The fallback test only shows that a bad `moved_at` does not throw. There is no committed test for a Simple Plan with "Suggest another" on, or for a second move. My throwaway probe covered all three (see Tests), so nothing is wrong in the code. Suggested fix (optional): add a refusal test that backdates `settings.moved_at` by about 2h40m with no `custom_deadline`, and a Simple Plan with "Suggest another" case.
Tests: pass

## In short
- Round 2 major (K3 "friends stop suggesting" counted from `created_at`): **fixed**. A friend's suggestion is accepted after an older open-vote Plan, or a Simple Plan with "Suggest another" on, is moved to tonight. It is refused once the new cutoff has passed. A Plan that was never moved behaves as before.
- Nothing open. One low finding (test coverage); the code needs no change.

## The major: fixed
- `timers.ts:54` `loopStartOf(row)` = `max(created_at, movedAtOf(row))`. `clockPlan` (`timers.ts:68`) and `suggestionsCloseAt` (`timers.ts:80`) both use it, and `loadLoop` (`loop.ts:139`) imports the same helper. So the route's K3, the stored `deadline` and the shape D K4 all count from the same start.
- `pitches/routes.ts:123` is the only reader of `suggestionsCloseAt`, and `clockPlan` has no other reader. So in the API, fix2 changes only the K3 check on a friend's suggestion. The scheduled jobs (`plan_deadline`, `plan_lock_confirm`, `plan_rsvp_by`) come from `settleLoop` in `loop.ts`, which already counted from `moved_at` before fix2. Their values do not change.
- K4 for shape D: `suggestionsCloseAt` gives undefined for shape D (no cutoff), so the route is unchanged there. `rsvpByOf` in `loop.ts` gets the same number as before fix2, because `movedAtOf` was only moved, not changed.
- A missing, non-string or unparseable `moved_at` gives 0, so the start falls back to `created_at`. A `moved_at` of JSON null, a number or "not a date" is covered by the fallback test.
- Nothing else in `apps/api` still counts K3 from `created_at`. `services/whatsapp/src/people/deadlines.ts` has its own K3 for WhatsApp-only plans; it reads neither `public.plans` nor `moved_at`, so it is outside this fix.
- Import cycle: `loop.ts -> timers.ts -> bookings/self/routes.ts -> plans/read.ts -> loop.ts` already existed before fix2 (`loop.ts` already imported `LOOP_TIMER_KINDS` and `scheduleNightTimers` from `timers.ts`). fix2 adds one more function import, used inside `loadLoop` when it is called, never while the module loads. It cannot break at load, and all six test files load and pass.

## Look-for items
1. Re-run the case: test "a friend can still suggest after an older open-vote plan is moved to tonight" passes with the fix and fails without it. A throwaway probe (deleted, not committed) also checked these cases:
   - A Simple Plan with "Suggest another" on, made 3 days back and moved to tonight: the friend's suggestion is accepted, and the K3 time is in the future. **Fails without the fix.**
   - The same Simple Plan with "Suggest another" off: still refused, with 403.
   - Second move (first to tomorrow, then to tonight): `moved_at` moves to the later time. The route's K3 equals the stored `deadline` minus 30 minutes, so the card and the route agree. The friend's suggestion is accepted. **Fails without the fix.**
   - Computed K3 with no organiser cutoff: with `moved_at` set to 2h40m ago, K3 has passed and the route refuses with 409.
   - A Plan made tonight and never moved: no `moved_at`, and the suggestion is accepted.
2. Other readers: covered above. A Plan that was never moved behaves as before, and fallback and refusal both work.
3. Import cycle: no break (see above).
4. Do the new tests fail without the fix? Only the main one does (1 failed, 18 passed in `plans-move.test.ts`, with `timers.ts` and `loop.ts` put back to `4c288f2d` in the working tree only). The other three are guards that pass either way (finding 1).
5. Typecheck and `plan-flow.test.ts`: with a complete `pnpm install`, `tsc --noEmit -p apps/api` exits 0 (src and test included). `test/integration/plan-flow.test.ts` passes 4 of 4 with the fix. fix2's typecheck errors and plan-flow failure came from its own container, not from fix2. eslint on the three changed files exits 0.

## Tests
- Test database: local Postgres 16 on port 54422, database `tonightly_api_test`, PostGIS 3.4.2 (apt) and pgvector 0.8.0 built from the PGXN source (apt only has 0.6, and the migrations need `sparsevec` and `hnsw.iterative_scan`). Stand-in `auth`, `realtime`, `storage` and `vault` schemas and Supabase roles, then all 59 migrations applied in order. `TEST_DB_REUSE=1`. `@tonightly/geo` and `@tonightly/huddle-engine` built first.
- `TEST_DATABASE_URL=<local> TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/plans-move.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-timers.test.ts test/contract/bookings-self.test.ts test/contract/plan-rules.test.ts`: `Test Files 6 passed (6)`, `Tests 114 passed (114)`. This matches fix2.
- Without the fix, `plans-move.test.ts` gives `Tests 1 failed | 18 passed (19)`. The failing test is "a friend can still suggest after an older open-vote plan is moved to tonight".
- Throwaway probe: 5 of 5 pass with the fix, and 2 fail without it (Simple Plan with "Suggest another", second move).
- `test/integration/plan-flow.test.ts`: 4 passed.
- `tsc --noEmit` in `apps/api`: exit 0. eslint on the changed files: exit 0.
- Not run: the full suite and CI (per the brief and rule 11).
