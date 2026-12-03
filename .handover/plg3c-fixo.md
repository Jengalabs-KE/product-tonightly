Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high
What I did: Fixed review 2's blocker. A Plan for a whole Crew now invites everyone in the Crew, link joiners too. A member who is blocked (either way) or whose account is not active is left out, and the Plan is still made.
Strict rule (the brief's default; Nilay did not say otherwise): only an organiser who is in the Crew by hand, or who owns it, may start a whole-Crew Plan. A link joiner who is not the owner gets 403 "Ask the Crew's owner to start a Plan for everyone, or pick people yourself."
Picked people (`memberIds`) who are not in the Crew keep the full `canInvite` check. `createCrew`, `addCrewMember`, `memberIds` alone and `addPlanMembers` are unchanged.

Files changed:
- apps/api/src/modules/crews/routes.ts: new `crewPlanInvitees(tx, crewId, organiser)` next to `canInvite`. It reads `user_id, joined_via, role`, applies the strict rule, and returns the other members plus those that pass the active-and-no-block check.
- apps/api/src/modules/plans/routes.ts: `createPlan` uses it. `insertInvites` takes an optional set of Crew-checked ids that skip `canInvite`. A Crew member who fails the Crew check is left out, also when they are named in `memberIds`.
- apps/api/test/contract/crews-link.test.ts: 4 new tests in "crew link: a Plan for the whole Crew (review 2, finding 1)".
- .handover/plg3c-fixo.md

Wiring files touched: none

Tests run and result (server, own database `tonightly_plg3c_fixo` built with `apps/api/scripts/test-db.sh`, now dropped):
- First, the 4 new tests against the old code (source files put back for one run): all 4 failed, the first two with 400 "You can invite only people you know on Tonightly.", the third with 400 instead of 403, and the fourth with the same 400 at its whole-Crew step.
  ```
  Test Files  1 failed (1)
       Tests  4 failed | 16 skipped (20)
  ```
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no problems).
- `pnpm --filter @tonightly/api exec vitest run test/contract/crews-link.test.ts test/contract/crews.test.ts` (with `TEST_DB_REUSE=1 TEST_DATABASE_URL=.../tonightly_plg3c_fixo`): pass.
  ```
   Test Files  2 passed (2)
        Tests  21 passed (21)
  ```
  All ran through the heavy gate. The fresh worktree needed `pnpm install` and a build of `@tonightly/huddle-engine` and `@tonightly/geo` first. I ran pnpm with `--config.verify-deps-before-run=false` because of the known, harmless `ERR_PNPM_IGNORED_BUILDS` message.

Self-check against the brief:
- A Plan for the whole Crew includes people who joined by link: done. Test "a Plan for the whole Crew includes people who joined by link": the owner's and a hand-added member's Plans invite all 4 people, and the link joiner gets a `plan_invite` notification.
- A blocked pair is skipped and the Plan is still made: done. Test "a blocked pair is skipped and the Plan is still made" covers the owner blocking a joiner and a joiner blocking the owner. Both are left out, also when one is named in `memberIds`, and neither gets a notification.
- An organiser who joined by link and is not the owner gets the plain refusal: done. Test "a link joiner cannot start a whole-Crew Plan": 403 with the message above and no Plan made. Someone outside the Crew still gets 404. A link joiner who became owner after the owner left may start one.
- A stranger id in `memberIds` is still refused: done. Test "memberIds keep the full invite check": 400 with `crewId` plus a stranger, and no Plan made. 400 for a link joiner picked without the Crew. Fine for the same person inside a whole-Crew Plan. `addPlanMembers` still refuses a stranger.
- The hand-over says `Status: finished` and is committed (this session commits only; the orchestrator reads the folder).

Known limits:
- The "groups of more than 12 vote privately" check in `createPlan` counts the Crew after skipped people are taken out, so it counts correctly. The 40-person cap in `insertInvites` also counts only those invited.
- Review 2's finding 2 is not in this part: `addPlanMembers` still runs a Crew member who joined by link through `canInvite`, so the organiser cannot add them to a Crew Plan after it starts. The person can still join by the Plan's link. `crewPlanInvitees` can be reused for it.
- Findings 3 to 9 of review 2 are untouched (out of scope). Finding 4 matters for the strict rule: a link joiner who becomes owner by hand-over may start a whole-Crew Plan (role = 'owner'), as the reviewer suggested.

What is left or risky:
- **Merge with main:** `createLoopPlan` (origin/main apps/api/src/modules/plans/routes.ts, about 536-557) also reads the Crew and calls `insertInvites`. At the merge, give it the same rule: call `crewPlanInvitees`, refuse "link_joiner" with the same 403, and pass the Crew-checked set to `insertInvites`. Otherwise a Loop Plan for a Crew with a link joiner still fails with 400.
- Product choice for Nilay: the strict rule is in (a link joiner cannot start a Plan for the whole Crew). If he chooses the open rule instead, drop the `link_joiner` line in `crewPlanInvitees`. That reopens the Plan half of round 1's major 1 (see review 2, finding 1).
- On my first (old-code) test run, vitest's global setup also rebuilt the default `tonightly_api_test` database, because I had not yet set `TEST_DB_REUSE=1`. If another session was using that database at 23:55 UTC, its run may have failed then. The later run used only my own database.

## Founder said
nothing
