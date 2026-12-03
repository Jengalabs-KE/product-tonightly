Round: 2
Findings: 3
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/routes.ts:103-115 (and origin/main apps/api/src/modules/plans/routes.ts:536-557) The fix closes round 2's blocker for `createPlan` only. `createLoopPlan` on `origin/main` still reads the whole Crew and passes every member to `insertInvites` with no Crew-checked set. Once this branch is merged, a Loop Plan for a Crew with any link joiner in it fails with 400 "You can invite only people you know on Tonightly.", the same break as before. A dry merge (`git merge-tree --write-tree origin/main HEAD`) shows the only conflict in this file is the `import` line: `createLoopPlan` merges with no conflict, so nothing forces the person merging to fix it. The fix hand-over names this as a merge step, but round 2 asked for the fix to be built on main so both paths were covered. Suggested fix, in the merge with main (or a part built on main): in `createLoopPlan`, replace the Crew read with `crewPlanInvitees(tx, body.crewId, userId)`, throw `notFound` on null and the same 403 on "link_joiner", drop Crew members who failed the check from `memberIds`, and pass the Crew-checked set as the fifth argument of `insertInvites`. Add one test: a Loop Plan for a Crew with a link joiner in it is made and invites the joiner.
2. [minor] apps/api/src/modules/crews/routes.ts:65 and :150-153 The strict rule (a link joiner may not start a Plan for the whole Crew) can be got round through the owner hand-over. `crewPlanInvitees` lets any `role = 'owner'` through, and when the owner leaves, `removeCrewMember` makes the member with the earliest `joined_at` the owner, also when they joined by link. A common case: the owner makes a Crew alone, shares the link, then adds two friends by hand. If the owner leaves, the first link joiner becomes owner and may pull everyone, the hand-added friends too, into their own Plans. The fix's test "a link joiner cannot start a whole-Crew Plan" accepts this on purpose, and round 2 asked for the `role = 'owner'` exemption only together with its finding 4 (hand-added members first in the hand-over). That half is not done. Suggested fix: pick the next owner with `order by (joined_via is not null), joined_at, user_id`, so a link joiner becomes owner only when no hand-added member is left.
3. [minor] apps/api/src/modules/crews/routes.ts:7-25 The Crew screen cannot tell a link joiner that "Plan with the whole Crew" is not open to them. `getCrew` returns `myRole` but not how the caller joined, so the app has to show the action to everyone, and a link joiner who taps it gets the 403 "Ask the Crew's owner to start a Plan for everyone, or pick people yourself." The message is clear, so this is a screen-part note. Suggested fix: add `canPlanForAll` (or `myJoinedVia`) to the `getCrew` answer and its contract, and hide or explain the action.
Tests: pass
Verdict: fix needed

`Tests: pass` covers only what could run here: typecheck and lint of `@tonightly/api`, which include the test file. The contract test needs a database and was not run (see "Not run").

## For Nilay

Round 2's blocker is fixed for a normal Plan: the owner, or anyone the owner added by hand, can again start a Plan for the whole Crew, and people who joined by link are invited. One thing is left before the Crew link ships (finding 1): main has a second way to start a Crew Plan (the Loop Plan), and merging this branch will break it in the same way unless the same change is made there at the merge. The merge will not flag it.

## Round 2's blocker

1. [blocker] A Plan for the whole Crew fails once anyone in the Crew joined by link: **fixed for `createPlan`; still open for `createLoopPlan` after the merge with main (finding 1).**
   Evidence for `createPlan`:
   - `createPlan` (plans/routes.ts:103-115) now calls `crewPlanInvitees` (crews/routes.ts:58-74). Crew members who are active, not deleted and not blocked either way (`private.is_blocked_between`, both directions) go into `crewChecked`, and `insertInvites` (:60-73) skips `canInvite` only for ids in that set. Members who fail are left out, and the Plan is still made.
   - Strict rule, as round 2 suggested: an organiser whose own row has `joined_via = 'link'` and `role <> 'owner'` gets 403 with its own words; someone not in the Crew still gets 404. A link joiner cannot get a hand-added accomplice in, because `addCrewMember` is owner-only (`ownerOf`, crews/routes.ts:123).
   - Picked ids that are not in the Crew keep the full `canInvite` check. A picked Crew member who fails the Crew check is dropped, not invited, so naming a blocked member by hand does not get them in. `addPlanMembers`, `createCrew` and `addCrewMember` are unchanged and still use `canInvite`.
   - Nothing is weaker than before for hand-added pairs: for two hand-added members `canInvite` is true exactly when both are active and not blocked, the same as the Crew check.
   - The "more than 12 vote privately" check counts the list after the drop, and the size cap in `insertInvites` counts only those invited.
   - A skipped member cannot see the Plan another way: `plans_member_read` (20261130100400_b08_05_crews_plans.sql:286) reads by Plan membership only, not by `crew_id`.
   - The four new tests match what round 2 asked for: Crew Plan with link joiners (owner and hand-added organiser, with the invite notification), blocked pair skipped both ways (also when named by hand, and with no notification), link-joiner organiser refused (and an inherited owner allowed), and `memberIds` keeping the full check. They are real tests of the change; the fix hand-over reports all four failing on the old code.
   Evidence for `createLoopPlan`: see finding 1.

## Round 2's minors and lows (not in this fix's scope)

Not judged again in depth. From the diff: finding 2 (`addPlanMembers` cannot add a link joiner to a Crew Plan), 3 (owner cannot undo a removal), 5 (`plannedWith`), 6 (migration number clash with main), 7 (`revoke` on the two Crew link tables), 8 (coverage-list conflict, confirmed by the dry merge) and 9 (Seen feed note) are untouched and still open. Finding 4 is half done: the `role = 'owner'` exemption is in, the hand-over order is not (finding 2 above).

## Breaks nothing?

- The diff changes only `crewPlanInvitees` (new), `insertInvites` (one optional argument, default an empty set, so other callers behave as before) and the Crew branch of `createPlan`.
- The dry merge with `origin/main` conflicts in `plans/routes.ts` (the `import` lines only) and `supabase/tests/001_coverage_test.sql` (round 2's finding 8). `insertInvites`' new argument is optional, so `createLoopPlan` and main's `addPlanMembers` still compile after the merge, which is why finding 1 stays silent.

## Rules

Made-up people only in the tests (generated sign-ins). No secrets, no personal data, no hard-coded paths. No workflow files touched. The code, comments and commit messages in the diff name no AI tool. Commits are by `jenga-cloud`.

## Tests run

Cloud session, no Docker. `pnpm install --frozen-lockfile --config.strict-dep-builds=false` finished (exit 0). Built `@tonightly/huddle-engine` and `@tonightly/geo` (`tsc -p tsconfig.build.json`, no errors), which the API imports from `dist`.

- `timeout 900 pnpm --filter @tonightly/api typecheck`: pass. Output: `$ tsc --noEmit`, no errors. The API `tsconfig.json` includes `test`, so `crews-link.test.ts` type-checks too.
- `timeout 900 pnpm --filter @tonightly/api lint`: pass. Output: `$ eslint .`, no problems.
- `git merge-tree --write-tree --name-only origin/main HEAD`: two conflicting files, `apps/api/src/modules/plans/routes.ts` (imports only) and `supabase/tests/001_coverage_test.sql`.

## Not run

- `apps/api/test/contract/crews-link.test.ts`: not run. It needs the test database that `apps/api/scripts/test-db.sh` builds inside the local Supabase container, and this session has no Docker (`docker ps`: cannot connect to the Docker socket). Not counted as passed. The fix hand-over reports, on the server: `Test Files 2 passed (2)`, `Tests 21 passed (21)` for `crews-link.test.ts` and `crews.test.ts`, and the four new tests failing on the old code. The server should run it again after the merge, with a Loop Plan test added for finding 1.
