Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium

What I did: fixed `agreeSlot` so the lock sets K13, K22 and the re-pick close from the agreed slot, not the window start.
Made the walk's clock move time slots too, turned the two "winning slot is never applied" `it.fails` into plain tests,
and added a test for the three times on a late slot (shapes B and C).

Breaking landing: `ae68aa8b` "Plans: time slots on plans and guest pages (plg3s1)".
- Evidence (shapes-bc run, not just read): at its parent `bd00e21c`, `12 passed | 4 expected fail (16)`; at `ae68aa8b`,
  `11 failed | 1 passed | 2 expected fail | 2 skipped (16)`, the same 11 as on `395822fd`. So plg3l, g2keys and
  plg3s2b are not the cause.
- All 11 had one message, "K13 is 2 hours before the table". All 11 are CODE: `agreeSlot` wrote `agreed_window` to the
  database but left the loaded row stale, so `lockLoop` timed everything from the proposed window start.
  - 3 walks with no clock move (shape C row 1; row 6 "Just pick" on B and C): off by slot minus window start
    (30 or 75 minutes).
  - 8 walks that move the clock (rows 5 and 6 at K2 on B and C; row 4 on B and C): off by about 67 hours. That large
    number also includes a TEST gap (the driver did not move `plan_slots`), but the code fix alone makes them pass
    (checked: driver line removed, `16 passed | 2 expected fail (18)`). The driver line stays, so a walk's table time
    is the slot that was offered; the slot-tie test now asserts that.
- The 2 "finding" blocks (shown as skipped, their set-up failed): TEST. plg3s1 closed that gap, so `it.fails` was out
  of date.

Files changed: `apps/api/src/modules/plans/slots.ts`, `apps/api/test/scenarios/driver.ts`,
`apps/api/test/scenarios/shapes-bc.test.ts`, `.handover/plshape-fix1.md`
Wiring files touched: none

Tests run and result (each with `TEST_DB_NAME=tonightly_plshape_fix1`, through the heavy gate):
- `vitest run test/scenarios/shapes-bc.test.ts`: pass. `Test Files 1 passed (1)`, `Tests 16 passed | 2 expected fail (18)`
- `vitest run test/scenarios`: pass. `Test Files 7 passed (7)`, `Tests 31 passed | 13 expected fail (44)`
- Same, before the code fix (new tests and driver only): `15 failed | 1 passed | 2 expected fail (18)`
- `vitest run test/plans-repeat-time.test.ts test/plans-repick-pure.test.ts test/integration/plan-flow.test.ts
  test/worker/worker.test.ts test/contract/plans test/contract/votes-keys.test.ts test/contract/wiring2.test.ts
  test/guests`: **2 failed**, both red on the base too. `Test Files 1 failed | 19 passed (20)`,
  `Tests 2 failed | 299 passed (301)`
- `vitest run test/contract/plans-cancel.test.ts` on base `395822fd`: the same 2 fail with the same messages,
  `Tests 2 failed | 18 passed (20)`
- `pnpm turbo run lint typecheck --filter=@tonightly/api...`: pass. `Tasks: 10 successful, 10 total`
- Full suite and GitHub Actions: not run.

Red on the base, not fixed (`apps/api/test/contract/plans-cancel.test.ts`):
- "a checked-in plan and the end states refuse; only the organiser can cancel or re-open": check-in gets 409
  "Check-in opens an hour before the table time."
- "refuses on shape D, which has one place and no vote": expects only `plan_rsvp_by`, also finds `plan_expire` and
  `walkin_offer`.

Self-check against the brief:
- All of shapes-bc passes, including the 11: yes, run above. The 2 expected fails are the known gaps (shape B row 1,
  shape B row 19), left as they were.
- Other scenario files pass: yes, 7 of 7 files.
- K13, K22 and re-pick close count from the agreed slot on B and C: new test "a slot later than the window start", on a
  slot 2 hours after the window opens, exact times. It failed before the fix (on the timers, its first of the two checks).
- Slot-tie tests are plain passing `it`: yes, on B and C.
- Shape A locks unchanged: `agreeSlot` returns before the new lines on shape A; sc-01, 04, 05, 06, 19 pass.
- Breaking commit named with evidence, code or test per group: above.
- Hand-over finished and committed: this file.
No test was skipped, made `it.fails` or given a looser tolerance.

Known limits:
- The walk does not move the slot times copied into `plan_results` counts (noted in the driver's header).
- `crew().works()` still writes the answer row directly, not through the availability route.
- `pnpm install` ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not run). Packages installed and
  the checks ran; I did not approve any builds.

What is left or risky:
- The 2 `plans-cancel` failures above need an owner (I did not look for their cause).
- Plans on shape B or C locked before this fix keep wrong stored times (from reading the code, not tested): the
  re-pick close stays at the earlier of old and new; K13 is missing if the window start had passed at the lock. No data
  repair was written. Worth a look only if such plans exist anywhere that matters.

Blocked on (only if blocked): not blocked

## Founder said
nothing
