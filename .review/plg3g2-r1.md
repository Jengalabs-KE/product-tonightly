# Review: plg3g2 (organiser guest tools, name chips, late "I'm in"), round 1

Target: `origin/oracle/plg3g2-build-mac` at `59a7b13e` (commits `056906e9`, `59a7b13e`; merge base `ad6fffae`).
Reviewer: a fresh session, Opus 5.5, effort high. Report only; nothing fixed.

Round: 1
Findings: 13
Blockers: 0
Majors: 4
1. [major] apps/api/src/modules/plans/loop.ts:69 (with apps/api/src/modules/guests/routes.ts:251-276) A claimed name can vote and pick on the guest page, and `buildCard` counts those votes in every total, but `loadLoop` maps every `kind = 'named'` row to `named_guest`, which the engine's `voters()` (huddle-engine v2/decide.ts:37) leaves out of the winner and of the total. So the card can show option A ahead because of Brian's In while the lock picks B: a wrong result in normal use. The builder named this risk but left it. Fix: in `loadLoop` select `token_hash is not null as claimed` and use `light_guest` when the name is claimed (loop.ts is outside the file list, so the orchestrator must allow it), or refuse votes from named guests in `voteGuestPlan` and leave them out of the card totals. Add a DB test: a claimed name's pick decides a Simple-mode plan.
2. [major] apps/api/src/modules/guests/routes.ts:278-286 plan/12 1.4: a claim "can never mark Brian out". After a claim the visitor holds a normal guest token and can call `answerGuestPlan` with `out` on any open plan, so the organiser's named guest drops out of the head count at once. The rule is got round in one tap. Fix: refuse `out` (409) for a `kind = 'named'` guest, so only the organiser removes a name; or get Nilay's ruling that the real Brian may say out and write it into the spec. Add a test for the refusal.
3. [major] apps/api/src/modules/plans/guests-admin.ts:120-123 `resetPlanLink` frees a claimed name by setting only `token_hash = null`. Unlike `unclaim`, it keeps the claimant's votes, Can'ts, slot answers and state (which may be `out`). The chip shows again, and the next visitor who claims the name inherits all of it: the card shows the old picks as "mine" and they still count. A reset is the organiser's normal answer to a wrong claim, so this is a real case. Fix: run `unclaim` for every claimed named guest in `resetPlanLink`. Extend the reset test so the first claimant votes, then check the second claimant has no votes and the name is `in`.
4. [major] apps/api/src/modules/plans/guests-admin.ts:116-125 (with guests/routes.ts:98, 134-136) After a reset, light guests from before it keep `state = 'in'`, keep their votes and still count in `inCount` and in the decision, but their tokens are refused. When the organiser posts the new link, those same friends open it, get 401, join again and are counted twice (head count and votes). The builder lists this as a known limit, but it gives a wrong head count in the normal reset-and-reshare flow. Fix: on reset, set light guests created before it to `invited` and delete their picks and votes (or remove them), so a rejoin replaces them; or get a ruling and show the organiser the stale rows. Add a test: reset, rejoin, and the in-count is unchanged.
5. [minor] apps/api/src/modules/guests/routes.ts:310-316 A claimant can rename the organiser's named guest through `renameGuest`; `unclaim` and the reset do not restore the typed name, so after an undo the chip ("Are you ...?") and the organiser's list show the claimant's text. Fix: refuse rename for `kind = 'named'` guests (the organiser typed the name), or keep the organiser's name in its own column and restore it on undo. Add a test.
6. [minor] apps/api/src/modules/guests/routes.ts:175-180 The chips show the first names of "they know" named guests to anyone holding the link before they join. plan/12 1.10 says "Before 'I'm in': ... No friends' names"; 1.4 needs "Are you Brian?" to show. The code follows 1.4; the spec contradicts itself. Fix: write the exception into plan/12 1.10 (and the legal list handed to WG3), or get Nilay's ruling.
7. [minor] apps/api/src/modules/plans/guests-admin.ts:45-54 `unclaim` deletes votes, Can'ts and slot answers but not the claimant's `plan_repick_asks` row (it has a `guest_id` foreign key, g2_01 line 306). Once guest re-pick asks are built (plg3s2), a stranger's ask stays on the name after an undo. Fix: delete `plan_repick_asks` for that guest in `unclaim` too.
8. [minor] apps/api/test/contract/plans-guests.test.ts and apps/api/test/guests/guest-rules.test.ts Tests miss cases the change adds: unticking "they know" undoes a claim and kills the token; a claim on a locked plan (late claim) works; a guest id from another plan gives 404 on each organiser route; undo removes the claimant's votes; a claimed name's vote and the decision agree (finding 1); a claimed name cannot answer out (finding 2). Fix: add these.
9. [minor] .handover/plg3g2-build.md:2 The build ran as Sonnet, effort low. The repo's CLAUDE.md rule 4 asks for Opus for feature builds. Fix: none in code; the orchestrator should launch fix rounds of this part on Opus.
10. [minor] apps/api/src/modules/plans/guests-admin.ts:96-104 `approveGuest` cannot be reached in real use: joins on approval-needed plans are still refused, and named guests are added approved, so no route makes a held row. The "approved guest then counts" test passes only because it forces `join_approved = false` with admin SQL. The builder said so, as the brief asked, so this is not a bug; it is a gap against the Done-when line. Fix: say in the part's status that approval is tested only on a forced row, and track the end-to-end approval (organiser told a guest is waiting) as follow-up work.
11. [low] apps/api/src/modules/plans/guests-admin.ts:121 `link_reset_at = now()` is the reset transaction's start time, taken before it waits for the plan lock. A guest whose join commits between that start and the lock keeps a working token although they joined through the old link. Harmless in practice. Fix: set `link_reset_at = clock_timestamp()` after the plan row is locked.
12. [low] apps/api/src/modules/plans/guests-admin.ts:116-125 The reset changes `link_code` but not `plans.keycode`, so a member can still join with the old keycode (the builder named this). Fix: reset the keycode too, or say in the spec that 1.10's reset covers the link only.
13. [low] packages/contracts/src/guests.ts:100 `PlanGuest.guestId` is `z.string()`; every other id in the file is a UUID. Fix: use `Uuid`.
Tests: pass
DB tests: pending
Verdict: fix needed

## Tests run (detached worktree of `59a7b13e`, no database)

- `pnpm install --frozen-lockfile`, then built `@tonightly/geo` and `@tonightly/huddle-engine` (the API imports them).
- `packages/contracts`: `npx vitest run test/guests.test.ts`: 1 file passed, 4 tests passed.
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`:
  3 files passed, 12 tests passed. (`TEST_DB_REUSE=1` skips the global setup that starts a database, as the builder did.)
- DB tests pending, not run and not claimed: `test/contract/plans-guests.test.ts`, `test/contract/plans-lifecycle.test.ts`,
  `test/guests/guest-routes.test.ts`, `test/guests/guest-rules.test.ts`.

`Tests: pass` covers only the targeted no-DB set. A clean review still needs the DB tests to run on the server.

## Round 1 was earned (decision 144 (6))

- The build brief has a "Done when" with a test per edge case (context pack): yes.
- The builder ran typecheck, lint, the contracts tests and the no-DB API tests and gave the count lines in its hand-over: yes (count lines, not the raw output).
- The builder's self-check against the brief, with known limits and risks: yes.
- DB tests pending (by the Mac's load rules). The new SQL has never run.

## Done when, line by line

| Done when | Code | Test | Judgement |
| --- | --- | --- | --- |
| A named guest counts for the head count, "+1 guest" until "they know", then by first name | `addNamedGuest` inserts `in`; card queries unchanged | plans-guests.test.ts "named guests" | Meets the line in code. DB tests pending. |
| Only the organiser adds, ticks, removes, approves or resets; member, co-organiser and outsider refused | `asOrganiser` → `requireOrganiser` (member 403 via `forbidden`, outsider 404 via `requireMember`) | plans-guests.test.ts "only the organiser" (all 7 routes) | Meets. DB tests pending. |
| Removing a guest removes their votes; counts drop | `removeGuest` delete; foreign keys cascade (g2_01 lines 160, 216, 284, 306) | plans-guests.test.ts "removing a guest" | Meets. DB tests pending. A removed light guest can rejoin by link (builder's known limit; plan/12 calls that limit weak). |
| A reset link refuses old tokens | new `link_code` and `link_reset_at`; light tokens refused by date, named tokens nulled | plans-guests.test.ts "a reset link" | Meets for tokens. Fails on what is left behind: findings 3 and 4. DB tests pending. |
| An approved guest then counts | `approveGuest`; DB trigger checks the actor | plans-guests.test.ts "an approved guest" (forced row) | Meets on a forced row only: finding 10. DB tests pending. |
| Chip only for named + "they know"; claim puts in, never out; second claim refused; undo, old token fails | `buildCard` chips, `claimGuestName`, `undoGuestClaim` | guest-rules.test.ts "chips show only ..." | Partly fails: "never out" can be got round (finding 2); the claimed name's votes disagree with the decision (finding 1). DB tests pending. |
| Light guest says "I'm in" on a locked plan; vote stays closed; join limit, plan size, approval, link-off still apply | `takesIn`, `asGuest("in")` | guest-rules.test.ts "a light guest says I'm in ..." | Meets. Answer "out" and name stay closed on a decided plan (existing test kept). DB tests pending. |
| Existing guest tests still pass; any change named with its rule | one expectation removed in guest-rules.test.ts (a late join is no longer refused), named with plan/12 1.4 | apps/api/test/guests | The change is right per plan/12 1.4 and D5 (a confirm). DB tests pending. |
| Hand-over says finished and is pushed | `.handover/plg3g2-build.md` | n/a | Meets. |

"We're here" is plg3i's (G3 review M3); its absence is not a finding.

## Other checks

- SQL against the migrations (g2_01): every column, table and check named by the new queries exists (`kind`, `token_hash`, `they_know`, `state`, `joined_via` values `added_by_organiser` and `name_chip`, `reachable`, `join_approved`, `added_by`, `answered_at`, `link_code`, `link_reset_at`, `plan_cants`, `plan_slot_answers`). The "token only when they know" check holds: unticking runs `unclaim` (token null) before `they_know = false`. The approval trigger reads `tonightly.actor`, which `service(user.userId)` sets. Returned fields are snake_case aliased to the camelCase the contracts expect.
- Cross-plan ids: every organiser query and the claim filter on `plan_id` before they update by id, under the plan row lock.
- Late "I'm in": vote stays OPEN-only; answer "out" and rename use `takesAnswers`, so they stay closed on a decided non-RSVP plan. The head-count rule after a table is asked for belongs to plg3x1.
- Rules: no secrets, no real names (test names are made up), no `main` changes, no workflow changes. Files: all inside the build's list. `main` has moved 5 commits since the base; none touch these files and a trial merge is clean.
