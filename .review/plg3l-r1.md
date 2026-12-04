Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/plans/read.ts:115 (with apps/api/src/modules/plans/loop.ts:424 and apps/api/src/modules/plans/routes.ts:461) Half the goal is built but not reachable.
   - The organiser's "One limit is hiding N places" is computed in `loopView`, but `readPlanView` calls `loopView(tx, planId)` with no viewer, so `limitHiding` is always null. `PlanLoop` in packages/contracts names no such field, so the API would drop it anyway.
   - `putNeeds` does not call `askLimitChecks`, so a cap set after the list is built asks nobody until the next place is added.
   - Today no organiser sees the count. The private ask fires only on an add.
   - The part's file list left out those three files, and the builder names all of it under "What is left" (items 1-3). It is graded minor because the part could not touch them.
   - Suggested fix: a follow-up row (or the merge) adds `limitHiding` (nullable) to `PlanLoop`, passes the viewer from `readPlanView`, and calls `askLimitChecks` after the `putNeeds` write. It needs a test through `getPlan` that only the organiser gets the line.
2. [minor] apps/api/src/modules/pitches/routes.ts:133 and :156 A swap is silent.
   - `makeRoom` withdraws a place, but the response is only `{ id, allowance }`, so the app cannot say which place went.
   - On the "own oldest" path that is the organiser's (or co-organiser's) own first place, whatever its In votes. It can be the group's front-runner, and its votes stop counting, in one tap with no confirmation and no message.
   - The group notice is plg3n2's. Telling the person who tapped is this part's.
   - Suggested fix: return `replaced: { pitchId, how }` from `addLoopPitch`, so the app can show "X made room for your place" (or ask before an own place with Ins goes). Add a test that the own-oldest swap names the withdrawn pitch.
3. [minor] apps/api/src/modules/plans/list.ts:169-171 "Asked once" counts any `plan_limit_check` row for the person and Plan, whatever its state.
   - The notify catalogue on main gives this type `staleAfterMin: 12 * 60` and suppresses it when the type is off. A row that was suppressed, failed or went stale before the person saw it still blocks every later ask on that Plan.
   - Together with "once per Plan" (a cap loosened and later re-tightened is never asked again, a known limit), the private ask can be lost for good.
   - Suggested fix: count only rows that were delivered or are still queued (`state in ('queued','sending','sent','delivered','opened')`, or suppressed with `channel = 'in_app'`), with a test that a stale or failed ask is asked again on the next add.
4. [low] apps/api/test/contract/plans-list.test.ts:189-190 The "with no concierge pick free" test assumes `active(plan.id)[0]` is the organiser's oldest place. It is, because `active` orders by `created_at, id` and the organiser's three places are made at create. But the swap is never checked against a concierge pick created in the same instant. Suggested fix: assert the withdrawn pitch's `pitched_by` is the organiser, not only its position.
Tests: pass
Verdict: minors only

Reviewed: oracle/plg3l at 37842f05 (`git diff 77790df9...37842f05`: list.ts new, addLoopPitch, loopView, plans-list.test.ts new, one assertion in plans-lifecycle.test.ts). Judged against plan/G3-PARTS.md section 16 (plg3l) on oracle/g3split and .handover/plg3l-build.md.

## Round 1 earned (decision 144 (6))
Yes, with the database gap named.
- The part's "Done when" maps to tests: swap order 3 ways, a cap hiding 4 of 6 counted with no name, an allergy never questioned. Each has a pure test and an API test.
- The hand-over pastes lint, typecheck, the pure tests (`Tests 10 passed | 9 skipped (19)`) and route-table/coverage (`11 passed`), and has a self-check line by line and its known limits.
- The 9 API tests and the changed lifecycle assertion were written but not run (no database in the build container). The builder says so plainly; they are pending (server DB) below.

## What held
- Order of checks: member one-place limit, then duplicate, then the full-list swap, so a duplicate or a second suggestion never withdraws anything. The withdraw and the insert are one transaction on a row locked `for update`, so an error after the swap rolls the swap back, and two adds at once cannot both swap.
- The swap rule matches plan/12 1.5 as G3-PARTS words it:
  - a concierge pick (`by_tilly` or no suggester) with no In or Love goes first, lowest fit first, newer first on a tie;
  - else the suggester's own oldest place;
  - else nothing is withdrawn and a non-host is told to ask the organiser.
  Fit comes from the same `scoreAll` call the vote uses (loop.ts:82). Only the open vote at its 6-place limit swaps; Simple mode and the one-place shapes keep their limit. `used` is capped at the limit.
- Privacy holds:
  - `budgetHiding` checks each person as if they had only their cap (diets, allergies, faith, not-tonight emptied), so no other need adds to the count or can be questioned.
  - The ask's payload is the person's own `{ planId, hidden, of }`.
  - The organiser line is a count and a sentence, no id or amount.
  - main's template for `plan_limit_check` says nothing about whose limit it is (services/notify/src/templates.ts:176-178).
- `plan_limit_check` is in main's notify catalogue (plg3n1, services/notify/src/catalogue.ts:127), so the inserted row is delivered in-app once the branch is merged. No type was invented. The organiser's "a place is waiting" notice is left as a TODO naming plg3n2.
- No secret, personal data or hard-coded path. No GitHub Actions. Nothing outside the part's files except the one lifecycle assertion, which the brief allows.

## Notes, not counted
- Merging into main: `git merge-tree origin/main origin/oracle/plg3l` gives a content conflict in apps/api/src/modules/plans/loop.ts. Main's `loopView` was changed since 77790df9 by plg3v2/plg3t/plg3d. routes.ts and the lifecycle test merge on their own. The merge seat must keep both sides of `loopView`.
- `addLoopPitch` on main now also carries plg3t's K3 rule; the auto-merge puts it beside the swap, and the merge seat should run plans-list and plans-lifecycle after the merge.
- The one-place-hiding line has no minimum list size: one place ruled out of one is "more than half". The builder names this; the once-per-person rule keeps it quiet.

## Tests
- Not run on this Mac seat (load about 40; the Plansy rule here is no local database). The builder's runs stand:
  - `vitest run test/contract/plans-list.test.ts -t "pure"`: `Tests 10 passed | 9 skipped (19)`.
  - `test/route-table.test.ts test/coverage.test.ts`: `Tests 11 passed (11)`.
  - `pnpm --filter @tonightly/api typecheck` and `lint`: clean.
- Pending (server DB), read closely instead:
  - the 9 tests in `plans-list.test.ts` "through the API";
  - the changed "the open vote: up to 6 places" case in `plans-lifecycle.test.ts`.
  Read for set-up faults: each builds its own Plan; the concierge picks are inserted the way the concierge adds them; the In votes go through `castVote`; the cap through `putNeeds`; the allergy through consent then `putMySensitive`. The figures follow from `seedPlaces`'s price steps as the comments say. No assertion is vacuous: counts are exact, and the "nothing removed" case compares the whole active list.
