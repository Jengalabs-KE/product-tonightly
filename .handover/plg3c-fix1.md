Status: finished
Model and effort I ran as: fable (Fable 5.2), medium. Attempt a2, carrying on from a1's commit b5bce117 (a1 ran as sonnet, medium).

READ THIS FIRST (for the review and the orchestrator): the fix as the brief words it breaks one main path that worked on the base. An owner can no longer start a Plan for their whole Crew once anyone in it joined by link. See "What is left or risky", item 1. The cure is a small change in `apps/api/src/modules/plans/routes.ts`, which this part may not touch.

What I did:
- Checked a1's commit line by line against the brief and the review; the rules were all built and correct. I kept it.
- Added pgTAP checks that account deletion and Crew deletion work with removal records, and tidied two comments.
- Ran every named check on my own database, and ran the new API tests against the old code to prove they fail without the fix.

Fix table:
- 1 (major) | `crew_members.joined_via` ('link' on a link join, else null). `canInvite` counts a shared Crew only when neither person joined that Crew by link. A follow still counts. | "a stranger who joined by link cannot add a member to a new Crew" (covers a new Crew, a Crew add, a Plan invite, and the member pulling the stranger), "a follow still counts for someone who joined by link"
- 2 (major) | New API-only table `crew_removals`. The owner removing another person writes a record; leaving writes none. The link join gives the same 404 "This link has expired." to a person with a record. `addCrewMember` deletes the record. | "a removed person cannot rejoin with the same code", "leaving is not a removal", "an owner's add by hand clears the removal"; pgTAP `crewlink_02_test.sql`
- 3 (minor) | The link join refuses (same 404) when the joiner and any current member have a block between them, either way round. | "a person blocked by a non-owner member cannot join by link"
- 4 (minor) | `001_coverage_test.sql` test 11 now lists `plan_night`, `upload_links`, `crew_invite_links`, `crew_removals`. | `001_coverage_test.sql` passes
- 5 (minor) | Not done, as the brief says. See "What is left or risky", item 2. | none

Files changed:
- apps/api/src/modules/crews/link.ts
- apps/api/src/modules/crews/routes.ts
- apps/api/test/contract/crews-link.test.ts
- supabase/migrations/20261206140000_crewlink_02_join_source.sql (new)
- supabase/tests/001_coverage_test.sql
- supabase/tests/crewlink_02_test.sql (new)
- .handover/plg3c-fix1.md (new)

Wiring files touched: supabase/migrations/20261206140000_crewlink_02_join_source.sql (new; adds `crew_members.joined_via` and the table `crew_removals`, nothing else).

Tests run and result (server jenga-cloud, own database `tonightly_plg3cfix1a2` built by `apps/api/scripts/test-db.sh`, dropped afterwards; heavy commands through the gate):
- pgTAP on a clean copy, before any API test used it (`supabase test db` with the four files): pass.
  `crewlink_01_test.sql .. ok`, `crewlink_02_test.sql .. ok`, `001_coverage_test.sql .. ok`, `006_data_rights_retention_test.sql .. ok`
  `All tests successful. Files=4, Tests=1519 ... Result: PASS`
  `crewlink_02_test.sql` alone: `Files=1, Tests=16 ... Result: PASS`
- `pnpm --filter @tonightly/api exec vitest run test/contract/crews-link.test.ts test/contract/crews.test.ts`: pass.
  `Test Files  2 passed (2)` / `Tests  17 passed (17)` (the base had 11; 6 are new)
- The same link test file with the base's `link.ts` and `routes.ts` put back for one run (then restored): `Tests  4 failed | 12 passed (16)`. The four that fail are the new ones for findings 1, 2 (two tests) and 3. "a follow still counts" and "leaving is not a removal" pass on both, as they should: they guard what must not change.
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/contracts typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/contracts test`: pass. `Test Files  1 passed (1)` / `Tests  8 passed (8)`
- Route-table and coverage contract tests: not run. No route or contract changed (`packages/contracts` is untouched).

Self-check against the brief:
- A person who joined by link cannot pull a member into a new Crew, a Crew add or a Plan invite on that Crew alone: true. The test "a stranger who joined by link cannot add a member to a new Crew" calls `createCrew`, `addCrewMember` and `createPlan` with `memberIds`, and each gets 400. It failed on the old code.
- A follow, or an owner's hand-add, still lets people invite each other: true. "a follow still counts for someone who joined by link" passes, and `crews.test.ts` (hand-adds) is unchanged and passes.
- A person the owner removed gets the same 404 on the same live code, and leaving is not a removal: true. Both named tests pass; the first failed on the old code. A second person can still join with the same code.
- The owner adding the person back by hand clears the record, and the person can then be a member: true. "an owner's add by hand clears the removal" checks the member count, that the record is gone, and that the link works for them again after they leave.
- A person blocked by any current member, either way round, cannot join by link: true. The named test blocks in both directions against a non-owner member; both joins get 404.
- `001_coverage_test.sql` test 11 passes with both new API-only tables listed, and account deletion still works: true. The file passes; `006` passes; `crewlink_02` runs `private.delete_account` on a person with removal records.
- No file outside the list changed: true. `git diff --stat oracle/plg3c`:
  ```
   .handover/plg3c-fix1.md                            |   1 +
   apps/api/src/modules/crews/link.ts                 |  16 ++--
   apps/api/src/modules/crews/routes.ts               |  16 +++-
   apps/api/test/contract/crews-link.test.ts          | 104 +++++++++++++++++++++
   .../20261206140000_crewlink_02_join_source.sql     |  21 +++++
   supabase/tests/001_coverage_test.sql               |   4 +-
   supabase/tests/crewlink_02_test.sql                |  39 ++++++++
   7 files changed, 189 insertions(+), 12 deletions(-)
  ```
  (the hand-over's own line count grows with this commit)
- The hand-over says `Status: finished` and is committed: this commit.

Known limits:
- An owner's hand-add of a person who is already in the Crew by link changes nothing: they stay `joined_via = 'link'`. To make them a hand-added member the owner removes them and adds them again.
- If the owner leaves and the oldest member joined by link, that person becomes owner and still counts as a link joiner for `canInvite`.
- `plannedWith` ("people you planned with") still lists people who share a Crew by link. Picking one then gets the 400 from `canInvite`. The brief did not ask for a change there.
- Everyone who joined before this migration has `joined_via` null, so they count as hand-added. The Crew link is not live yet, so no real person is affected.
- My first test run did not set the database name, so the test set-up rebuilt the shared default `tonightly_api_test` once. Nothing ran against it. Every run after that used my own database.

What is left or risky:
1. Blocker-level, caused by rule 1 of the brief, not fixable inside this part's files. `createPlan` with `crewId` (apps/api/src/modules/plans/routes.ts:99-105, then `insertInvites` at line 61) runs every Crew member through `canInvite`. With the new rule a link joiner fails that check, so the whole call gets 400 "You can invite only people you know on Tonightly." I confirmed it with a throwaway test (owner makes a link, one person joins, owner calls `createPlan` with `crewId`: 400; on the base it worked). A link joiner who starts the Crew Plan fails the same way. Only a follow from the joiner to the organiser gets round it. The exact change, in `apps/api/src/modules/plans/routes.ts`, a file not in this part's list: in `createPlan`, keep the ids that came from `crewId` apart from `body.memberIds`; pass them to `insertInvites` with a flag (or a second call) that skips `canInvite` for them and checks only that the person is active and that `private.is_blocked_between(organiser, member)` is false, skipping a blocked pair instead of failing the Plan. Being in the Crew is the person's say for that Crew's Plans. Add the test "a Plan for the whole Crew includes people who joined by link". Until then, do not ship the Crew link with this fix alone.
2. Review minor 5: no "before you join" preview route. The app can show "Join Otieno's crew" only by joining at once. It needs a signed-in route in `packages/contracts/src/routes.ts` and `link.ts` that turns a code into the owner's first name and the Crew name, with the same 404 for a dead code, a blocked pair or a removed person. For the screen part.

## Founder said
- 3 Dec 2026, 17:08 EAT: "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."

What I changed because of it: the brief says "commit, never push". His words win, so I pushed this attempt's own branch, `oracle/plg3c-fix1-a2`, to `origin` (a plain push, no force, no other branch). Nothing else changed: the brief's work was already finished and committed (ead8db99) when he wrote, so there was nothing left to carry on with. The open item is still item 1 under "What is left or risky".
