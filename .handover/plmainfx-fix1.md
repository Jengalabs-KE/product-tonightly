Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium

What I did: made both files green on `main` at cee1baed: one product bug (night times on shapes B and C), two stale cancel tests.
Both fixes already existed, finished and unmerged, on `oracle/plshape` and `oracle/plcancel`. I brought their code and test
changes here rather than write rival ones. **The merge seat needs these changes only once.**

Files changed: apps/api/src/modules/plans/slots.ts, apps/api/test/contract/plans-cancel.test.ts,
apps/api/test/scenarios/driver.ts, apps/api/test/scenarios/shapes-bc.test.ts, STATUS.md, .handover/plmainfx-fix1.md
Wiring files touched: apps/api/src/modules/plans/slots.ts, STATUS.md

## Before any change (commit cee1baed plus the "started" hand-over)
`Test Files 2 failed (2)`, `Tests 13 failed | 19 passed | 2 expected fail | 2 skipped (36)`

shapes-bc, 11 failed, one error: `K13 is 2 hours before the table: expected <n> to be less than 1000`
(n = 30 or 75 minutes with no clock move, about 62 hours with one). The two "winning slot is never applied" set-ups
failed the same way (the 2 skipped).
- shape C row 1
- shapes B and C: row 5 nobody answers; row 5 slot answer only; row 6 organiser only; row 6 Just pick
- shape C row 4 (tie on place and slot); shape B row 4 (tie on slot)

plans-cancel, 2 failed:
- "a checked-in plan and the end states refuse; only the organiser can cancel or re-open":
  `409 conflict "Check-in opens an hour before the table time."`
- "refuses on shape D, which has one place and no vote": expected `['plan_rsvp_by']`, got also `plan_expire`,
  `walkin_offer`.

## Root causes
1. shapes-bc: **product wrong.** Caused by ae68aa8b (plg3s1, time slots). `agreeSlot` wrote the agreed window to the
   database but left the loaded row stale, so `lockLoop` set K13, K22 and the re-pick close from the window start.
   plan/12 1.6 counts them from the table time. Fix: `agreeSlot` updates the loaded row too.
   (`oracle/plshape`'s hand-over reports a run at ae68aa8b and its parent that confirms the commit; I did not repeat it.)
   Test side: the driver now moves time slots with its clock, and the two stale `it.fails` are plain tests.
2. plans-cancel, shape D: **test wrong.** 2e20227f (plg3t) added K13 and K22. Shape D is locked when shared
   (plan/12 line 88), so it has them.
3. plans-cancel, check-in: **test wrong.** d25dd845 (plself2) added the check-in time rule. The test now moves the
   booking to now before checking in.
   Both 2 and 3 were already on `main` before the test file landed in 801de84d (checked with `git merge-base`).

Time of day: none of the three causes depends on it. Test tables are 1 or 3 days ahead, and the check-in test sets the
slot to `now()`. This is from reading the code; the runs were all near 23:00 Nairobi.

## Tests run and result
All through the heavy gate, on my own database `tonightly_plmainfx` (dropped afterwards).
- `vitest run test/contract/plans-cancel.test.ts test/scenarios/shapes-bc.test.ts` (final code): pass.
  `Test Files 2 passed (2)`, `Tests 36 passed | 2 expected fail (38)`
- `vitest run test/scenarios test/contract/plans test/guests test/integration/plan-flow.test.ts
  test/plans-repeat-time.test.ts test/plans-repick-pure.test.ts test/worker/worker.test.ts
  test/contract/votes-keys.test.ts test/contract/wiring2.test.ts`: pass. `Test Files 28 passed (28)`,
  `Tests 355 passed | 11 expected fail (366)`. Run before the last 2-line assertion in shapes-bc.
- `turbo run lint typecheck --filter=@tonightly/api` (final code): pass. `Tasks: 4 successful, 4 total`
- Full suite and GitHub Actions: not run.

## Self-check against the brief
- plans-cancel all pass: yes, first command above.
- shapes-bc all pass: yes. **Two `it.fails` remain in the file's source, not three** (shape B row 1, shape B row 19).
  The third (near line 189, run once per shape) recorded "the winning slot is never applied". ae68aa8b applies it, so
  that behaviour has changed and it is now a plain `it`.
- No test skipped, removed or weakened: read `git diff cee1baed -- apps/api/test`. One assertion changed its
  reference: the slot-tie test compares the table time with the winning slot's stored (clock-moved) time, then also
  checks it equals the offered 18:15 on the walk's clock. A new test checks K13, K22 and the re-pick close exactly.
- Root cause and commit per group: under "Root causes".
- Importers of the changed source pass: slots.ts is used by plans/loop.ts, plans routes and guests routes; their tests
  are in the 28-file run.
- Hand-over finished and committed: this file.

Known limits: `crew().works()` still writes the slot answer row directly. The driver does not move the slot times
copied into `plan_results`.

What is left or risky:
- Duplicate work: `oracle/plshape` and `oracle/plcancel` hold the same changes. A trial merge (`git merge-tree`) of
  each into this branch had no conflict. Landing those two instead of this branch should also work, but they start
  from older commits and I ran no tests on that combination.
- Shape B or C plans locked before this fix keep wrong stored times (from reading the code, not tested). No data repair
  was written. Staging may hold such plans; I did not look.

## Founder said
nothing
