Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/plans/slots.ts:136 Shape B and C plans locked between ae68aa8b and this fix keep a stored re-pick close (`plans.repick_close_at`, K16) counted from the window start, not the slot. `createAsk` (repick.ts:199) refuses with "too late" from that stored time, so on such a plan with a slot later than the window start a friend's ask is refused up to the slot's offset early (window 17:00, slot 19:00: closed at 15:30, not 17:30). K13 and K22 heal themselves: their handlers re-read the table time when they fire and re-arm as "early" (timers.ts:149, 176). Only staging test data can hold such plans (no real users yet), so minor. Fix: a one-off staging step that recomputes `repick_close_at` for live locked B/C plans (or re-create them), or note in STATUS that staging B/C plans locked before the merge should be ignored.
2. [low] .handover/plmainfx-fix1.md:2 names the model by its vendor ID ("claude-sonnet-5-5"). Decision 146 asks for no AI vendor mention in files; earlier hand-overs do the same, so this is house habit. Fix: write the model family and effort only ("Sonnet, medium").
Tests: pass
Verdict: minors only

## Tests run (this session, local Supabase stack in Docker, database `tonightly_api_test`)
- `vitest run test/contract/plans-cancel.test.ts test/scenarios/shapes-bc.test.ts`: `Test Files 2 passed (2)`, `Tests 36 passed | 2 expected fail (38)`.
- The same shapes-bc file with the 3 new lines of `slots.ts` taken out (local only, restored, never committed): `15 failed | 1 passed | 2 expected fail`, both new tests among the failures (K13 at slot minus 4 hours). So the tests catch the bug.
- Importers of `slots.ts`: `vitest run test/contract/plans test/guests test/integration/plan-flow.test.ts`: `Test Files 16 passed (16)`, `Tests 257 passed (257)`.
- Every walk that shares the changed driver: `vitest run test/scenarios`: `Test Files 7 passed (7)`, `Tests 33 passed | 11 expected fail (44)`.
- `@tonightly/api` lint (`eslint .`) and typecheck (`tsc --noEmit`): clean. Run as the package's own scripts: `turbo run` failed to spawn here ("Exec format error"), a local tool problem, not the code.
- Set-up note: the tests need `@tonightly/geo` and `@tonightly/huddle-engine` built first (`pnpm --filter ... run build`).
- Full suite and GitHub Actions: not run.

## Round 1 earned (decision 144 (6))
- The fix brief's "Done when" has one test per line (pasted in the review brief): yes.
- The builder ran the touched tests, the importers of `slots.ts`, lint and typecheck of `@tonightly/api`, and pasted the results in `.handover/plmainfx-fix1.md`: yes.
- Self-check against the brief with known limits: yes.

## What I checked
1. Product fix complete. `agreeSlot` has one caller, `lockLoop` (loop.ts:280). After it, `lockLoop` reads only `tableTime(row)` (`row.aStart` first) for K16 (loop.ts:297) and K13/K22 (loop.ts:304); both now see the slot. `loop.state.row` is the same object, so it is updated too. Callers after `lockLoop` (`lockOnLeader`, `lockOnPlace`, `evaluateLoop`, `repickLoop`) read no time from the loaded loop. A re-pick skips `agreeSlot` and reads `aStart` from the database, which held the slot even before the fix. The worker's timer handlers, re-open, votes and fork all re-read the plan. The only stale field left is `loop.plan.utcOffsetMin` (worked out from the window start); nothing reads it after the lock. The v1 lock path (lock.ts:110) is not used by shapes B or C. No path counts from the window start where plan/12 1.6 says the table time.
2. "Test is wrong" calls. Shape D: plan/12 line 88 says shape D is locked when shared; K13 (line 201) and K22 (line 210) apply from `locked`, so `plan_expire`, `plan_rsvp_by`, `walkin_offer` is right. Check-in: d25dd845 made the same one-line change to three tests in `bookings-self.test.ts`, and `bookings-self-checkin.test.ts` covers the window edges (59 and 61 minutes early, 3h59 and 4h01 late), so moving the booking to `now()` hides nothing.
3. No assertion weakened. The old `it.fails` "the winning slot is never applied" became a plain `it`, because ae68aa8b changed that behaviour; the new assertions are stricter (stored table time equals the stored winning slot exactly, and the walk-time table is the offered 18:15). The driver now moves `plan_slots` with its clock. That cannot make a broken product pass: a lock that kept the window start would give the moved 17:00, not the moved 18:15.
4. The new test "a slot later than the window start" fails without the `slots.ts` change: `walkin_offer` would be slot minus 4 hours and the re-pick close slot minus 3h30.
5. Hour dependence: the scenario day is three days ahead (`tableDay`), the cancel tests' table is tomorrow 16:30 UTC (at least 16.5 hours ahead), and the check-in test sets the slot to the database's `now()`. No hour makes them fail.
6. Unrepaired stored times: finding 1.
7. Same changes elsewhere: `slots.ts`, `shapes-bc.test.ts` and `driver.ts` here are byte-identical to `oracle/plshape`'s own change (78000675); `plans-cancel.test.ts` is byte-identical to `oracle/plcancel`'s (51f6142f). The merge seat should land `oracle/plmainfx` and not also land those two branches' code (they add only their hand-overs beyond it).
8. Rules: no migration, no `.github` change, no personal data (made-up people in tests). Commits are by `jenga-cloud`, with no AI credit line.
