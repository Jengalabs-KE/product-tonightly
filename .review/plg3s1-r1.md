Round: 1
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `oracle/plg3s1` at 4536ea19 against main 77790df9 (`git diff 77790df9...4536ea19`). Goal: Plansy G3, time slots answered, the lock picks the slot (shapes B and C).

Earned check (decision 144 (6)): passed. The build brief's "Done when" names a test for each case, and each one is in `apps/api/test/contract/plans-slots.test.ts`. The hand-over pastes the count lines of what the builder could run. It names the database tests as not run, which the brief allows. The self-check is there. I ran the database tests here (below): all pass.

What the change does, checked against the spec (plan/12 1.5, line 179: "Up to 3 from the organiser. Most people in wins; ties go to the earlier slot."):
- Members tap slots through `putAvailability` (`slotIds`). Guests tap through the new `PUT /guest/plans/:linkCode/slots`. Shape A refuses with 409. A decided plan refuses with `plan_closed`. A slot from another plan is 400. Every write holds the plan row lock.
- The lock calls the engine's `decideSlot`. It counts people who are in, members and light guests (the same set as the engine's `voters()`), and a tie goes to the earlier slot. It writes `agreed_window`, and adds the slot line to the chat line, the change line and `plan_results`. A re-pick keeps the agreed time.
- `syncSlots` keeps the row of every slot whose time stays, so its answers stay. I checked the order of the position moves against the unique key `(plan_id, position)`, for up to 3 slots: no clash is possible.
- Privacy: only counts go out. Members read only their own taps (`mySlotIds`). A guest sees counts only after their own tap, matching the option totals.
- Nothing extra: no screens, no schema change, no workflow change.

1. [minor] apps/api/src/modules/plans/routes.ts:394 A member who says Out through `setMyState` keeps their slot taps. `setMyState` stores the same `cant` availability that `putAvailability` stores, but only `putAvailability` clears the taps. So when the member later says In again through `setMyState`, their old taps count in the lock without a new tap. Guests work the other way ("saying in again keeps no old tap"). The same answer gives two different results depending on the route. Fix: call `clearSlotAnswers(tx, row.id, { userId })` in `setMyState` when the state is `out`, as `putAvailability` does for `cant`. Add a test: tap, `setMyState` out, `setMyState` in, and the counts are back to 0. If keeping the taps is meant (like member votes), write that rule in the `PutAvailabilityBody` comment and make `putAvailability` `cant` keep them too.
2. [minor] apps/api/src/modules/plans/slots.ts:126 The lock can pick a slot that has already started. `decideSlot` has no "now". `setSlots` (routes.ts:608) checks only that a slot is in the future, not that it falls inside the proposed window. K1 and K2 run from the proposed window's start (hand-over, Known limits). And a plan where nothing passes stays open until the organiser locks it by hand. Example: proposed window 20:00 to 23:00, slots 18:00, 19:00 and 20:00, nobody taps. The organiser locks at 18:30, and the agreed window starts at 18:00, which has already passed. The reminders and the booking then work from a time that is over. Fix: in `agreeSlot`, decide only among slots that have not started (`start > loop.input.now`). If all have started, keep the proposed window and say so in the line. Also refuse a slot before the proposed window's start in `setSlots`, so the cutoff always falls before the first slot. Add a test for a lock after the first slot.
3. [low] packages/huddle-engine/src/v2/plan.ts:158 (shown by this diff for the first time) With no taps at all, the lock posts "A tie, 0 each. The 18:00 slot won because it is earlier." in the chat and the change log. A tie of nobody reads oddly. Fix: in `agreeSlot`, when every count is 0, use a line such as "Nobody picked a time, so the earliest slot, 18:00, stands." The engine file is outside this part's file list, so make the change in `slots.ts` or in a later engine part.
4. [low] apps/api/test/guests/guest-rules.test.ts:68 The comments and test names at lines 68, 139 and 152 still say "five routes". There are six now, and the new slots route is not in those link-off checks: `plans-slots.test.ts` covers `link_gone` for it, but not the not-group-loop or party-link cases. Fix: say "every guest route" and add `answerGuestSlots` to the helper's list.
5. [low] .handover/plg3s1-build.md:3 The hand-over, and the merge commit 4536ea19, name a `claude/...` branch. Decision 146 and the repo's CLAUDE.md rule 8 forbid that. The orchestrator assigned the name, not the builder. Fix: at the Mac merge, name the branch in neutral words in the hand-over, and assign `oracle/` or `cloud/` names to build sessions.

Not findings, for the record:
- The member plan view shows slot counts before the member taps; the guest card hides them until the guest taps. The guest rule is written down for guests only, so this is not a mismatch.
- A "maybe" member's taps are stored but do not count until they are in. This is consistent with "most people in", and tested.
- The build ran on Sonnet. The repo's CLAUDE.md rule 4 says Opus for feature builds. That was the orchestrator's choice, so it is not scored here.

Tests (own database `tonightly_plg3s1_rev1` on the local stack, built from 48 migrations; every heavy command through the heavy-test gate):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm turbo run build --filter=@tonightly/api^...`: 2 successful, 2 total.
- `apps/api/test/contract/plans-slots.test.ts`: Test Files 1 passed (1); Tests 19 passed (19).
- `packages/contracts/test/guests.test.ts`: Test Files 1 passed (1); Tests 5 passed (5).
- `pnpm --filter @tonightly/contracts typecheck`: clean. `pnpm --filter @tonightly/api typecheck`: clean.
- `pnpm --filter @tonightly/api --filter @tonightly/contracts lint`: clean.
- Extra, the older tests over the changed code (the builder could not run them): `test/guests` (all), `test/contract/plans-lifecycle.test.ts`, `test/contract/plans.test.ts`, `test/privacy/no-leak.test.ts`, `test/coverage.test.ts`, `test/route-table.test.ts`: Test Files 8 passed (8); Tests 64 passed (64).
- Not run: the full API suite and the turbo diff run (the brief says never the full suite). No GitHub Actions.

Tests: pass
Verdict: minors only
