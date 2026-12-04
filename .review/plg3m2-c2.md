# plg3m2 targeted check 2 (part chkm): the fixm conflict resolution

Check: 2
Fixed: 2
Still open: 0
Tests: pending

Reviewer: a fresh session (opus, effort high) that did not write this code.
Scope: `git diff 2a5b8fb6 oracle/plg3m2` (resolution commit cebd4efe), tree at b8c890c.

## What fixm fixed (2)

1. `apps/api/src/modules/plans/routes.ts`: `planHandlers` now spreads both `...forkHandlers` and
   `...tillyPickHandlers(createLoopPlan)`. Markers gone.
2. `packages/contracts/src/plans.ts`: `PlanLoop` keeps both `thenNote` and `card`. Markers gone.

## Findings by check

1. **No markers.** `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)"` prints nothing on the tree.
   Note: the markers did not start in 2a5b8fb6. They came from 802a5bfa, an earlier "merge main into
   plg3m2" that left them on purpose; 2a5b8fb6 carried them forward. The true plg3m2 tip is da05a53
   (after fix1), so that is the side compared below, not 802a5bfa.
2. **Main survives in full.** `git diff dc508680 b8c890c -- apps packages` touches only the six files
   plg3m2 changed. Its added and removed lines are, line for line, the same as plg3m2's own patch
   (`git diff ad6fffae da05a53 -- apps packages`, where ad6fffae is plg3m2's base on main); a `diff`
   of the two lists is empty. So nothing of main is lost, and nothing extra was joined in.
   plg3m3's `repeatDraft` handler, `applyRepeat`/`applyPreset`, `repeat_of_plan_id` in
   `createLoopPlan`, the `repeatDraft` route, and the plg3d Tilly pick handlers are all present.
3. **The fork-leave change survives.** fork.ts, plans-fork.test.ts are byte-identical to da05a53.
   routes.ts keeps the `fork` import, `...forkHandlers`, `setThenNote` before `requireOpen` in
   `updatePlan`, `leaveFirstGate` after every join refusal in `joinPlan`, and `afterMemberLeaves` in
   `removeMember`.
   **The gap fixm named:** main did not change `removeMember` between plg3m2's base and dc508680
   (`git diff 7cc048bb dc508680 -- apps/api/src/modules/plans/routes.ts` has no hunk there). The block
   plg3m2 moved out of `removeMember` and `afterMemberLeaves` in fork.ts match line for line; the only
   difference is that fork.ts calls `enqueue(tx, "plan.check_lock", …)` inline with the same dedupe
   key and priority as `queueLockCheck`, which routes.ts still exports and uses elsewhere. Nothing
   was joined without a marker in that area.
   `forkPlan` writes its own insert and does not call `createLoopPlan`, so main's change to that
   function (repeat and preset fill) does not touch it.
4. **No duplicate handler keys.** `forkHandlers` holds only `forkPlan`; `tillyPickHandlers` holds
   `tillyPick` and `confirmTillyPick`. None of these is defined again in `planHandlers` or in any
   other module spread into `allHandlers` (app.ts) or into `HANDLERS` in whatsapp/call.ts. The ask
   module's `tillyPicks` is a different key in a separate route table.

## Open items

None so far. Test results follow below.

## Tests

Pending.
