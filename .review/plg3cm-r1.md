Round: 1
Findings: 7
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/plans/repeat.ts:156-161 (reached from apps/api/src/modules/plans/routes.ts:536 and :562-565) "Same as last time" never works for a person who joined the Crew by link. `keptCrew` keeps the old Plan's Crew for anyone who is in it, by any route. `applyRepeat` then puts that `crewId` into the body whenever the caller left it out (repeat.ts:235). `crewId` is optional and not nullable in the contract (packages/contracts/src/plans.ts, `CreatePlanBody`), so the caller cannot send "no Crew". `createLoopPlan` then calls `crewPlanInvitees`, which answers "link_joiner", and the person gets 403 "Ask the Crew's owner to start a Plan for everyone, or pick people yourself." Picking people does not help either: with a Crew kept, the draft carries no `memberIds`, and a body with `memberIds` still has the Crew filled in. The repeat draft screen (`GET /plans/:planId/repeat`) also shows the Crew to them. Real case: the owner's Friday Crew Plan invites a link joiner; next week that person taps "Same as last time" and is refused every time. This is new with this part: before it, nobody in a Crew was a link joiner. Suggested fix: in `keptCrew`, keep the Crew only when the caller may start a Plan for the whole Crew (`joined_via is distinct from 'link' or role = 'owner'`, the same rule as `crewPlanInvitees`). Otherwise return null, so the draft falls back to the old Plan's people, each through `canInvite`. Add a test to `crews-link.test.ts`: a link joiner repeats a Crew Plan and gets a Plan without the Crew.
2. [major] apps/api/src/modules/crews/routes.ts:157-160 with :67 The D1 default ("a person who joined by link cannot start a Plan for the whole Crew") can be got round in normal use. When the owner leaves, the member with the earliest `joined_at` becomes owner, also when that person joined by link. `crewPlanInvitees` lets any `role = 'owner'` through, so the new owner can then pull every hand-added member into their own Plans. They can also remove those members, and the removal records keep them out of the link. Common case: an owner makes a Crew alone, shares the link, adds two friends by hand a day later, then leaves. The first link joiner now owns the Crew and its friends. The check round on plg3c rated this minor (`.review/plg3c-c1.md` finding 2). I rate it major because this part's goal and this brief state the rule as "never, by any path", and an owner leaving is ordinary. The test "when the owner leaves, the next owner controls the link" (crews-link.test.ts:158) accepts it on purpose. Suggested fix: pick the next owner with `order by (joined_via is not null), joined_at, user_id`, so a link joiner becomes owner only when no hand-added member is left. Add a test: owner leaves, the hand-added member becomes owner even though a link joiner joined first.
3. [minor] apps/api/src/modules/crews/routes.ts:134-137 The owner cannot make a link joiner a full member. `addCrewMember` on someone already in the Crew by link runs `insert ... on conflict do nothing`, so `joined_via` stays `'link'`. The call still answers 200 with the Crew, so the owner sees no error, and the person still cannot start a Crew Plan. Before that, `canInvite` refuses anyone who shares the Crew only by link and does not follow the owner. So under D1 the only way to vouch for a friend who came by the link is to remove them and add them back by hand, which needs a follow first. Suggested fix: when the owner adds someone who is already in by link, set `joined_via = null` (`on conflict (crew_id, user_id) do update set joined_via = null`), and let that pass `canInvite` when the person is already a member of this Crew. Or make it a separate owner action ("Make full member"). Either way, add a test.
4. [minor] .handover/plg3cm-build.md:64-67 "What is left or risky" names only the two minors from `.review/plg3c-c1.md`. Round 2 on plg3c (`.review/plg3c-r2.md`) still has open findings that this port carries onto main unchanged and does not name: 2 (`addPlanMembers` refuses a link joiner of the Plan's own Crew), 3 (an owner cannot undo a removal without a follow), 5 (`plannedWith` lists people shared only by link, crews/routes.ts:188-193), 7 (the two Crew link tables keep `truncate`, `trigger`, `references` for `service_role`) and 9 (the Seen feed counts a Crew shared only by link, apps/api/src/modules/seen/feed.ts:33-37). Once this merges and the plg3c branch is retired, these are easy to lose. Suggested fix: list them in the hand-over, or in `STATUS.md` at the merge, as follow-ups for the Crew link page part (plg3j) or a small Crew link fix part.
5. [minor] apps/api/test/contract/crews-link.test.ts (whole file) No behaviour of the merged code has been run yet. The builder and this review both lacked Docker, so the contract test and the three pgTAP files are type-checked only. The proof for every "Done when" line on the D1 rule rests on code reading. The builder also did not name main's existing tests that call the functions this part changed. `crews.test.ts` uses `removeCrewMember`/`addCrewMember`/`canInvite`. `plans-repeat.test.ts` goes through `createLoopPlan` with a `crewId`. Both can break without a type error. Suggested fix: before the merge to `main`, on the server, run `bash apps/api/scripts/test-db.sh`, then `crews-link.test.ts`, `crews.test.ts`, `plans-repeat.test.ts` and `plans-lifecycle.test.ts`, plus `supabase/tests/001_coverage_test.sql`, `crewlink_01_test.sql` and `crewlink_02_test.sql`, and paste the count lines.
6. [low] apps/api/src/modules/crews/link.ts:24-27 and :57-61 `getCrewLink` is a read, but it takes `for update` on the Crew row through `lockCrewAsOwner`. Each time the owner opens the link screen, it waits behind joins and other owner actions. Harmless at Crew sizes. Suggested fix: a lock-free owner check for the GET.
7. [low] .handover/plg3cm-build.md:5 and merge commit 18383b0 The build ran on Sonnet. `CLAUDE.md` rule 4 asks for Opus on feature builds, and this part is a port with a security rule in it. The builder recorded its model honestly, so this is a launch note for the orchestrator, not a code fault. The assigned branch name in that line and in the merge commit message names the AI vendor (rule 8, decision 146). That comes from the harness, not the builder, and the rule already says such branches are renamed at merge.
Tests: pass
Verdict: fix needed

`Tests: pass` covers only what could run here: install, typecheck and lint of the two changed packages, and the migration stamp check on a dry merge with today's `main`. Every database test is named below as not run, and none is counted as passed.

## What I reviewed

- Branch `origin/oracle/plg3cm` at `18383b0bcb31da13d2ff8a487818b7919f9db92e`, forked from `main` at `801de84d`. `origin/main` is now `db796e5` (10 commits on).
- `git diff origin/main...origin/oracle/plg3cm`: the 11 listed files and `.handover/plg3cm-build.md`. Nothing else changed. No workflow file, no `main` change.
- Port fidelity against `origin/oracle/plg3c` (`b7f709cd`): `link.ts`, `crewlink_01_test.sql` and `crewlink_02_test.sql` are byte-identical. Both migrations are byte-identical apart from their new file names. `packages/contracts/src/crews.ts` differs from plg3c only by main's `usualDay` work, which is kept. `crews-link.test.ts` gains only the three group-loop tests.
- Dry merge with today's `main` (`git merge-tree --write-tree --name-only origin/main origin/oracle/plg3cm`): clean, no conflicts (tree `476fe13a`).

## The crew link, attacked

- **Signed-out visitor:** every new route is `access: "member"`. Both tables have row security on, no policy, and all rights revoked from `public`, `anon` and `authenticated`. The pgTAP files check this, but they were not run.
- **Another signed-in user:** a non-owner gets 404 or 403 on get, make, turn off and remake (`lockCrewAsOwner`). A join needs a live code for a live Crew. The join locks the Crew row, then reads the code again, so a turn-off that is already waiting wins. Block either way with any member, or a removal record, gives the same 404 "This link has expired." The cap of 40 is counted under the Crew lock, and `addCrewMember` takes the same lock (`ownerOf ... for update of c`), so the two cannot both slip past it. Each user may try 30 joins an hour, on top of the route's write limit.
- **Reset and expiry:** remake turns the old code off and makes a new one. The trigger stops a code, its Crew or a turned-off state from ever changing, and the unique index allows one live link per Crew. A code is never reused. The spec (docs/product/04-group-decision.md:216-218) asks for one stable link that the owner can reset, and no time-based expiry, which matches.
- **Whole-Crew Plan by a link joiner:** refused on `createPlan` (plans/routes.ts:129-136) and on `createLoopPlan` (plans/routes.ts:562-569) with the same 403. People outside the Crew still get 404. `fork.ts` keeps `crew_id` but invites nobody. `addPlanMembers` and `memberIds` keep the full `canInvite` check, and `canInvite` no longer counts a Crew shared by link. Open ways round it: the owner hand-over (finding 2). The repeat path is a dead end, not a way round (finding 1).
- **Migrations:** `20261207150000` and `20261207150100` sort after main's newest (`20261207130000_pbp32_trending_feed_tracking.sql`, even with the 10 new commits). No stamp is shared.
- **D2:** G2's `crews.link_code` and `crews.link_reset_at` (20261204130000_g2_01_group_loop.sql:57-60) are read by nothing in `apps/api/src`. The hand-over names dropping them as a follow-up. Agreed.

## The build's "Done when", one by one

- Group-loop Plan for a whole Crew with a link joiner is made: **met in code, not proven.** Test `a group-loop Plan for the whole Crew includes people who joined by link` (crews-link.test.ts:357) exists and type-checks. It was not run (no database). `preset: "simple"` is a valid preset (`PlanPreset`, contracts/src/plans.ts:62), and main's `plans-repeat.test.ts` uses the same body, so the builder's known limit does not apply.
- `001_coverage_test.sql` keeps all four table names: **met.** `plan_night`, `upload_links`, `crew_invite_links`, `crew_removals` (and main's `linkout_daily`, `linkout_seen`) are all in the list. Not run.
- A link joiner cannot start a group-loop or plain Plan for the whole Crew, and a full member can: **met on both paths as written. Tests are written for both paths, but not run.** It can be got round through the owner hand-over (finding 2).
- Migrations sort after main and share no stamp: **met.** Checked on the dry-merge tree with today's `main`. The command and its output are below.
- pgTAP files pass, or are named not run: **met.** Named "not run, needs the database" in the build hand-over and here.
- Hand-over names D1 and D2, `Status: finished`, pushed: **met** (`.handover/plg3cm-build.md:3` and :21-22, on `origin/oracle/plg3cm`).

The round was earned: the build brief's "Done when" has a test per edge case. The builder ran typecheck and lint and reported them clean. It named every database test as not run, and it wrote the self-check and known limits.

## Rules

- No personal data: the tests use generated sign-ins, and the pgTAP files use made-up fixture people and fixed made-up ids.
- No secrets, no hard-coded paths, no workflow changes, no `main` changes.
- The code, comments and commit messages of the change name no AI tool. The one exception is the harness-assigned branch name (finding 7).

## Tests run

Cloud session, no Docker (`docker ps`: cannot connect to `/var/run/docker.sock`), and no pgTAP extension. The run used a separate worktree of `origin/oracle/plg3cm`.

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: `Done in 7.9s` (esbuild and sharp build scripts not approved, as expected).
- Built `@tonightly/huddle-engine` and `@tonightly/geo` (`tsc -p tsconfig.build.json`): no errors.
- `timeout 900 pnpm --filter @tonightly/contracts typecheck`: `$ tsc --noEmit`, no errors (pass).
- `timeout 900 pnpm --filter @tonightly/api typecheck`: `$ tsc --noEmit`, no errors (pass). The API `tsconfig` includes `test`, so `crews-link.test.ts` type-checks.
- `timeout 900 pnpm --filter @tonightly/api --filter @tonightly/contracts lint`: `$ eslint .` twice, no problems (pass).
- Stamp check on the dry merge with `origin/main` (`git ls-tree --name-only 476fe13a supabase/migrations/ | sed 's#.*/##' | cut -c1-14 | sort | uniq -d`): printed nothing.

## Not run (not counted as passed)

- `apps/api/test/contract/crews-link.test.ts`: needs the test database that `apps/api/scripts/test-db.sh` builds inside the `supabase_db_tonightly` container. No Docker here.
- `supabase/tests/001_coverage_test.sql`, `supabase/tests/crewlink_01_test.sql`, `supabase/tests/crewlink_02_test.sql`: need the Supabase database and pgTAP. No Docker here.

## For Nilay

The crew link merges cleanly on today's `main`, and its migrations sort last. A person who joins by link cannot start a Plan for the whole Crew from the plan screen. Two things to fix before it ships:

1. A person who joined by link can never use "Same as last time" on a Crew Plan. They always get "Ask the Crew's owner…", with no way round it.
2. If the owner leaves, the first person who joined by link can become owner, and can then plan for, or remove, the friends the owner added by hand.

Each needs only a small change. Nothing has run against a database yet, so the server should run the tests listed in finding 5 before the merge.
