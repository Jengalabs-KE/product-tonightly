# Review plg3l, round 2

Model and effort: sonnet, medium. Read-only review of `git diff ddc1c9154..2915b6f9b` and the loop.ts merge.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/notify/src/policy.ts:206 A person who has push or notifications switched off gets `type_off` for the in-app type `plan_limit_check`. Activity (`services/notify/src/api.ts:136`) shows only suppressed rows with channel `in_app`, so that person never sees the private budget ask. Same cause for every in-app type, so it was not made worse here. Suggested fix: decide in a later part whether an in-app type should ignore the push switch.
2. [minor] apps/api/src/modules/plans/routes.ts:471-483 `putNeeds` checks the Plan is open in one transaction and takes the row lock in a second one, so a Plan that closed in between still gets the cap written. `askLimitChecks` returns 0 for a closed Plan, so no wrong ask goes out. The cap write on a closed Plan is old behaviour. Suggested fix: re-check `requireOpen` after the lock.
3. [minor] apps/web and apps/mobile (not in this diff; named in fix1c's hand-over) The screens word a swapped place as "your oldest pitch" even when a concierge pick was swapped out, because they do not use the new `replacedPitchId`. Suggested fix: a later part for the screens.

Round 1 majors:
- M1 fixed. `openPlan` in plans-list.test.ts calls `seedPlaces(env, 12)` with no fixed price. Prices now rise by 10,000 each, so the limit tests can tell places apart.
- M2 fixed. `PlanLoop.limitHiding` (nullable, optional) is added. `loopView` sets it only when `callerId === loop.row.organiserId`. The co-organiser, friends and the capped person get null. The value holds `places`, `of` and `line`: no id, no amount. The new getPlan test checks this, and the contract test checks the parse. Neither was run here.
- M3 fixed by reading the code. `plan_limit_check` is `inApp: true` in the catalogue (catalogue.ts:127). In that state the row is `suppressed` with channel `in_app` and reason `no_channel`. Activity lists exactly those rows (api.ts:136, 161). So the person can see the ask in the app, unless they have notifications off (minor 1). The new delivery test expects that state. Not run.
- M4 fixed. `putNeeds` now takes `lockPlanRow(..., true)` first, writes the cap, then calls `askLimitChecks` in the same transaction. The lock order matches `addLoopPitch` (Plan row first). The check-then-insert for "once per person per Plan" is now serial, so two calls cannot write two asks. A closed or non-open-vote Plan returns 0. The ask goes only to the person whose own cap hides more than half. The three new tests cover one ask, a repeat, and a cap that hides half or less. Not run.
- M5 fixed. `makeRoom` sets `replaced`, `addLoopPitch` returns `replacedPitchId`, `createPitch` passes it on. No code in the repo filters on `withdrawn` for plan totals, limits or votes (grep of apps/api/src and supabase: only fork.ts and the user's own withdraw set it). `ask/suggest.ts` and the old pitch route already use `replaced` for swaps, so this now agrees with them.

Merge check (`loop.ts`): no conflict markers left anywhere. Compared with main's side at the merge (3d47bb61^2): `planCard`, `LOOP_TIMER_KINDS`, `scheduleNightTimers`, the claimed-guest rule and the `clock_timestamp()` change are all kept. The HEAD side's `organiserLimitLine` and the `limitHiding` field are kept and now wired. `agreeSlot`/`worksBySlot` appear only in later commits on main, not at the merge, so nothing was lost. The only signature change is `loopView(tx, planId, callerId)` with a required caller; its one caller (`read.ts:115`) passes the user id.

Rules: no secrets, no real people's data, no hard-coded paths, no `main` change, no AI name in the diff.

Tests run: none. This session has no `node_modules` and no database (`pg_isready`: no response), and I did not install. Not run: contracts test, plans-list.test.ts (pure and API cases), delivery.test.ts, typecheck, lint. The fix1c hand-over reports contracts (10 passed), plans-list "pure" (10 passed), typecheck and lint as passing, and the database tests as unrun. I am not repeating those claims as mine. fix1c's four database cases (getPlan limitHiding, putNeeds ask, replaced swap, delivery) have not been run by anyone.

Tests: fail
Verdict: minors only
Note: `Tests: fail` means not run here, not a failing test. By the rule, the round cannot end review until someone runs the targeted tests (with the database) and they pass.
