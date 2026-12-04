# Review: plg3g2 (organiser guest tools, name chips, late "I'm in", link reset), round 1

Target: `origin/oracle/plg3g2` at `6df44063` (build, fix1, fix1b `501f0c1d`), against `origin/main` at `78d1ac25`
(merge base `ad6fffae`). Reviewer: a fresh session (part rev3), opus, effort high. Report only; nothing fixed.
This replaces the earlier round-1 reports (parts rev1 and rev2), which the kit did not count; they stay in git history.

Round: 1
Findings: 18
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/guests-admin.ts:116-144 with packages/contracts/src/guests.ts:156-157 and packages/contracts/src/routes.ts:294 The organiser cannot get past the new 409 through the typed client. The route has no `body` in the contract, so `RequestOf<"resetPlanLink">` has `body?: never` and `createClient` can only send no body; `confirm: true` reaches the API only by a raw POST with a cast. On a locked, booking or booked plan with one light guest in, every app reset is refused. On main every RSVP plan is locked from the moment it is made (main `guest-routes.test.ts` "an RSVP plan is locked from the start"), so on an RSVP plan with a single friend in, an organiser whose link leaked to the wrong chat cannot stop it: plan/12 1.10 ("the organiser can reset a plan link; the old one stops working") fails in normal use, and the leaked link stays live (unsafe). Fix: carry the confirm in the contract. Simplest, with no change to `lib/http.ts`: a `query` schema on the route (`z.strictObject({ confirm: z.enum(["true"]).optional() })`), so the typed client sends `?confirm=true` and an empty call keeps working; or let `http.ts` take an optional body schema. Then a DB test that confirms through `org.client.call("resetPlanLink", ...)`, not `raw`.
2. [minor] apps/api/test/contract/plans-guests.test.ts:171-174 The test "reset of a decided plan needs a confirm" reads `err.code` and `err.message` from the top of the JSON, but every error body is `{ error: { code, message } }` (`apps/api/src/lib/http.ts:165-173`). `err.code` is `undefined`, so the test fails on its first assertion at the first DB run. It is the only test of the 409 path that fixes earlier major 1, so that fix is unproven. Fix: read `.error.code` and `.error.message` (as `linkouts.test.ts:119` does) or use the `expectRaw` helper of `guest-rules.test.ts`.
3. [minor] apps/api/src/modules/plans/guests-admin.ts:136-142 The 409 says "The head count goes to X" from a live count, but when the organiser has set the head count by hand (`plans.head_count`; the engine's `headCountOverride`, loop.ts:144; main's card `total = plan.headCount ?? ...`), the head count does not move at all. The message is then wrong, and a confirm is asked for a change that does not happen. Fix: when `row.headCount` is set, say the head count stays at that number (and either skip the confirm or keep it for the "N guests will need to rejoin" part only); add a test.
4. [minor] apps/api/src/modules/plans/guests-admin.ts:131-156 The confirm is not tied to the numbers the organiser saw. Guests who join between the 409 and the confirmed call (late "I'm in" is open on a decided plan) are dropped too, so the head count can fall by more than the message said. Fix: let the confirm carry the light count shown (for example `confirm=3`) and answer a fresh 409 when the count has changed.
5. [minor] apps/api/src/modules/plans/guests-admin.ts:145-157 A confirmed reset on a decided plan changes the head count but writes no `plan_changes` row. Main's card ("What changed", `plans/card.ts`) and, once built, the plan/12 1.4 venue step ("a change of 2 or more goes to the venue after one tap") never learn of the drop; on a booked plan the venue is not told. Fix: when light guests who were in are deleted on a decided plan, insert a `plan_changes` row (`what = 'head_count'`, by the organiser, with the new number), and leave a TODO for the booking-side message to the venue.
6. [minor] apps/api/src/modules/plans/guests-admin.ts:148-156 On a plan that is over (`happened`), the reset keeps the light guests "as the record of who came" but still runs `unclaim` on claimed names: their votes, Can'ts and slot answers are deleted and the row is rewritten as the organiser's. The record of the night is then half kept. Fix: on `over`, only clear `token_hash` for claimed names (the token is refused either way), or skip the reset of a plan that is over; add a test.
7. [minor] apps/api/src/modules/plans/guests-admin.ts:133-144 (and `.handover/plg3g2-fix1b.md`, "Ruling taken") The behaviour chosen for earlier major 1 (a decided plan needs the organiser's tap, and the reset deletes light guests) has no founder ruling on record. plan/12 1.10 says only "the old one stops working", and 1.4 speaks of a tap before a change goes to the venue, not before a reset. The fixer took the option the brief offered and wrote "Nilay can overrule". Fix: ask Nilay, then write the rule into plan/12 1.10 (and `docs/product/04-group-decision.md`), so the API and the spec say the same.
8. [low] apps/api/src/modules/plans/guests-admin.ts:118-132 The body is read and checked before the organiser check: a co-organiser, member or outsider with a bad body gets 400, not 403 or 404 (no leak: the 400 does not depend on the plan). The body is also read while the database transaction is open, and a body of `null` or `[]` gets "Only \"confirm\" is allowed", which is not what is wrong. Fix: goes away with finding 1 (the shared parser checks the query or body before the handler); otherwise check the organiser first and word the message "Send { \"confirm\": true } or no body."
9. [minor] main `apps/api/src/modules/plans/card.ts` (merge) Main's head-count line counts a claimed name as a named guest "added by Wanjiru", while this branch's `loadLoop` (plans/loop.ts:63-70) treats a claimed name as a light guest who joined from the link. The total is right; the "who" is not. (Earlier finding 3, still holds.) Fix at the merge: count `kind = 'named' and token_hash is not null` under "joined here", or write down that a claimed name stays "added by"; add a test.
10. [minor] apps/api/src/modules/plans/guests-admin.ts:47-54 `unclaim` still does not delete `plan_repick_asks` for the guest (FK g2_01 line 306). The reset no longer leaves light guests' asks behind (the rows are deleted and the asks cascade), but an undo, an untick of "they know" and a reset of a claimed name still leave a stranger's re-pick ask on a freed name once guest asks are built (plg3s2). (Earlier finding 4, narrowed, still holds.) Fix: delete `plan_repick_asks` for the guest in `unclaim`.
11. [minor] apps/api/src/modules/guests/routes.ts:313-319 A claimant can rename the organiser's named guest; `unclaim` and the reset do not restore the name, so after an undo the chip and the organiser's list show the claimant's text. (Earlier finding 5, still holds.) Fix: refuse rename for `kind = 'named'`, or restore the organiser's name on undo; add a test.
12. [minor] apps/api/src/modules/guests/routes.ts:175-180 Chips show the first names of "they know" named guests to anyone with the link before they join; plan/12 1.10 says "before 'I'm in': no friends' names", 1.4 needs "Are you Brian?". The spec contradicts itself. (Earlier finding 6, still holds; plan/12 unchanged.) Fix: Nilay's ruling, then write the exception into plan/12 1.10 and the WG3 legal list.
13. [minor] apps/api/test/contract/plans-guests.test.ts, apps/api/test/guests/guest-rules.test.ts Still no tests for: unticking "they know" undoes a claim and kills the token; a name chip claim on a locked plan (late claim); a guest id from another plan gives 404 on each organiser route. The reset on a locked plan and the rejoin after a reset are now covered (fix1b). (Earlier finding 7, partly closed.) Fix: add these three.
14. [minor] .handover/plg3g2-build.md, .handover/plg3g2-fix1.md, .handover/plg3g2-fix1b.md The build ran as Sonnet low, fix1 and fix1b as Sonnet medium; CLAUDE.md rule 4 asks for Opus for feature builds. (Earlier finding 8, still holds, now for fix1b too.) Fix: launch the next fix round of this part on Opus.
15. [minor] apps/api/src/modules/plans/guests-admin.ts:97-105 `approveGuest` cannot be reached in real use: joins and claims on approval-needed plans are refused and named guests are added approved; the test makes a held row by admin SQL. (Earlier finding 9, still holds; the builder said so.) Fix: say so in the part's status and track end-to-end approval as follow-up.
16. [low] apps/api/src/modules/plans/guests-admin.ts:146 The reset changes `link_code` but not `plans.keycode`, so a member can still join with the old keycode. (Earlier finding 11, still holds.) Fix: reset the keycode too, or say in plan/12 1.10 that the reset covers the link only.
17. [low] packages/contracts/src/guests.ts:105 `PlanGuest.guestId` is `z.string()`; every other id in the file is a UUID. (Earlier finding 12, still holds.) Fix: use `Uuid`.
18. [low] apps/api/src/modules/plans/routes.ts:96 (merge) A trial merge with main at `78d1ac25` (`git merge-tree`) conflicts in this file only: main adds `...tillyPickHandlers(createLoopPlan)` and its import beside this branch's `...guestAdminHandlers`. (Earlier finding 13, still holds.) Fix at the merge: keep both spreads and both imports; then run the route-table and coverage tests.
Tests: pass
DB tests: pending
Verdict: fix needed

Closed since the earlier report: old finding 10 (`link_reset_at = now()` timing). The reset now deletes light guests by kind, not by date, on any plan not over, and a plan that is over takes no joins, so a join that slips in beside a reset is deleted with the rest and its token stops.

## Tests

Run on this branch at `6df44063` (the tip of `oracle/plg3g2`; my two commits add only the report and hand-over), all passing:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/geo build`, `pnpm --filter @tonightly/huddle-engine build`: built.
- `packages/contracts`: `timeout 900 pnpm exec vitest run`: Test Files 2 passed (2), Tests 14 passed (14).
- `apps/api`: `TEST_DB_REUSE=1 timeout 900 pnpm exec vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`:
  Test Files 3 passed (3), Tests 12 passed (12).
- `pnpm --filter @tonightly/api typecheck`, `pnpm --filter @tonightly/contracts typecheck`: clean (no errors).

NOT RUN:
- DB tests `test/contract/plans-guests.test.ts`, `test/contract/plans-lifecycle.test.ts`, `test/guests/guest-routes.test.ts`,
  `test/guests/guest-rules.test.ts`. Why: they need the local Supabase stack (the migrations use the realtime
  service's `realtime.send`); this cloud box has `docker` and `psql` but no Supabase CLI and no running stack, and
  bringing the stack up does not fit the 15-minute test cap. So `DB tests: pending`, none counted as passed. By
  reading, one of them fails as written (finding 2).
- Lint: not asked for by the brief; not run.
- No test was run against main or a merge result.

## The two earlier majors (report at 4bf4ec11, fixed by fix1b, commit 501f0c1d)

1. A reset on a decided plan dropped the head count with no tap. **Fixed in the API, still open for the app.**
   - `guests-admin.ts:133-144`: on `locked`, `booking`, `booked`, with a light guest `in` and approved, a reset without
     `confirm: true` throws 409 `conflict` before any write (the counts are read after `asOrganiser` has locked the
     plan row at line 132, so the same plan row lock as joins). The message gives both numbers: "N guests will need
     to rejoin. The head count goes to X."
   - The counts match the guest card's `inCount` (`guests/routes.ts:136-138`: members approved and `in` plus guests
     approved and `in`) and the engine's head count when none is set by hand. They do not match when the head count is
     set by hand (finding 3).
   - Empty body, `{}`, `{ confirm: false }`: 409 (DB test, lines 162-191). Bad JSON: 400. Unknown key: 400 (strict
     schema; DB test line 223). Body checked before the organiser check (finding 8).
   - But the typed client cannot send `confirm` (finding 1), and the test of the 409 path reads the error body at the
     wrong level and fails as written (finding 2).
   - No founder ruling for the tap (finding 7).
2. Old light guests stayed as `invited` rows that could never answer. **Fixed.**
   - `guests-admin.ts:156`: on a plan not over, `delete from plan_guests where plan_id = ... and kind = 'light'`. No
     `invited` light rows are left, so main's card has no pending replies from them, and the plan size
     (`count(*) from plan_guests`) and hourly link-join limit (`joined_via = 'link'` rows of the last hour) are freed.
   - Cascades: `votes` (g2_01 160-161), `plan_cants` (216), `plan_slot_answers` (284), `plan_repick_asks` (306) are all
     `on delete cascade` on `(plan_id, guest_id)`. No delete trigger on `plan_guests`; `votes_broadcast` fires per
     deleted vote (after delete, realtime only); `plan_cants_2_guard` is insert/update only. Main's `g2_04` adds no
     trigger on these tables.
   - Locked plans: `decided_pitch_id` and `plan_results` are not touched, so the settled result stays as it was. A
     later quick re-pick ranks without the deleted guests, which matches them no longer being on the plan.
   - Claimed names are still freed by `unclaim` (lines 148-150) before the delete; named rows are not deleted.
   - `happened`, `cancelled`, `expired`: rows kept as they are (line 133, 156); DB test line 214. On those, claimed
     names are still unclaimed (finding 6).

## The four majors fixed by fix1: none has come back

1. A claimed name counts in the lock: `plans/loop.ts:63-70` still maps `kind = 'light' or claimed` to `light_guest`.
2. A named guest cannot answer `out`: `guests/routes.ts:281-283` still refuses it with 409.
3. A reset runs `unclaim` for claimed names: `guests-admin.ts:148-150`.
4. No double count on rejoin: the old light rows are now deleted (line 156), so a rejoin is a new row with no old
   picks; DB tests "a reset deletes earlier light guests" and "20 friends rejoin after a reset".

## Reading the never-run DB tests against the migrations

- `lockIt` (plans-guests.test.ts:130) sets `status` and `decided_pitch_id` by admin SQL. `plans` has no status
  transition trigger or check tying `lock_reason` or `decided_pitch_id` to the status (only the
  `plans_decided_pitch_fk` foreign key, schema_v0 line 161, which a real pitch of the plan satisfies);
  `plans_broadcast` (b09_01 line 306) fires on the status change and only sends a realtime message. So the
  `locked` and `happened` setups are valid. The same pattern is already used in `guest-rules.test.ts:412`.
- "reset of a decided plan needs a confirm": fails as written (finding 2). The rest of it reads right: organiser in
  plus three light guests gives `before = 4` and "head count goes to 1"; the tokens still read the card before the
  confirm; after it the old tokens get 401 (rows gone) and `inCount` is 1.
- "20 friends rejoin": 20 link joins, reset deletes them, 20 rejoin; at the 20th rejoin the hour count is 19, under
  the limit of 20; `max_members` is raised to 40 first, so the plan size holds.
- "a reset needs no confirm ...": an `out` light guest is not counted, so no 409; the open plan's reset deletes its row.
- "a reset of a happened plan ...": row and vote kept, `invited` 0.
- The `guest-rules.test.ts` reset test (line 220) sets `link_reset_at` by SQL and still holds: light rows older than it
  are refused by date (`guests/routes.ts:97-98`).

## Round 1 was earned (decision 144 (6))

- A definition of done with a test per edge case: yes (build brief; fix1b's self-check maps each line to a test).
- The builder's tests and lint output in the hand-over: yes, as count lines, in all three hand-overs.
- The builder's self-check with known limits: yes; fix1b names the missing body schema and the body-before-organiser
  order itself.
- FULL tests: the hand-overs show targeted runs only. I judge that right under CLAUDE.md rule 11 (test lean; a full run
  only when Nilay asks). The gap that matters is not the full suite but the four DB files of this change, which no
  session has ever run; finding 2 shows the cost. A clean verdict on this part needs those four files run on the
  server with Docker.

## What the merge with main must take care of

- `apps/api/src/modules/plans/routes.ts`: the only text conflict (finding 18).
- `plans/loop.ts`: main changed `lockLoop` (plan_changes `created_at`) and `loopView` (card); this branch changed
  `loadLoop`. Applies cleanly; the claimed-name rule in `loadLoop` must survive.
- `packages/contracts/src/routes.ts`: merges cleanly.
- Main's card (`plans/card.ts`): a claimed name shows as "added by" (finding 9); with the light rows now deleted, its
  pending count no longer waits for dead rows. A confirmed reset logs no change for it (finding 5).
- Main's RSVP plans are locked from creation, so every RSVP reset with a guest in needs the confirm: finding 1 bites
  there first.
- Main's `guest-routes.test.ts` new RSVP test (join and answer out while locked) still passes on this branch's rules
  (`takesAnswers` keeps RSVP decided plans; a light guest may answer out).
- Main's new migrations (`g2_04`, `pex_02`, `lo_01`, `g3_01`): none touches `plan_guests`, `votes`, `plan_cants`,
  `plan_slot_answers` or their cascades.
- After the merge: route-table and coverage tests, then the four DB files.
