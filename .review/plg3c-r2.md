Round: 2
Findings: 9
Blockers: 1
Majors: 0
1. [blocker] apps/api/src/modules/plans/routes.ts:61 (reached from :99-105 and :121) A Plan for the whole Crew fails once anyone in the Crew joined by link. The fix hand-over's warning is confirmed, by reading the code and by a small probe of the `canInvite` query (see "Tests run"). `createPlan` with `crewId` puts every Crew member into `invitees`, and `insertInvites` runs each one through `canInvite`. After the fix, `canInvite(owner, link joiner)` is false: the only Crew they share is one the joiner entered by link, and the joiner does not follow the owner. The whole call then throws 400 "You can invite only people you know on Tonightly." and no Plan is made. On the round 1 base (4799ef35) the same call worked. One link joiner breaks it for every organiser in that Crew: the owner, a hand-added member (the probe shows `hand -> link` is false too) and the joiner. Only the joiner following the organiser gets round it. The Crew link exists to fill Crews for exactly this ("dinner Friday at 8 with the crew", docs/product/04 line 96). `origin/main` now has a second path with the same break: `createLoopPlan` (origin/main apps/api/src/modules/plans/routes.ts:536-557) also reads the Crew and calls `insertInvites`. Suggested fix, in `apps/api/src/modules/plans/routes.ts`, built on top of main so it covers both `createPlan` and `createLoopPlan`: (a) when `crewId` is given, read `m.user_id, m.joined_via` and keep the Crew's ids apart from `body.memberIds`; (b) pass them to `insertInvites` as a set; for an id in that set do not call `canInvite`, check only that the account is active and not deleted and that `private.is_blocked_between(organiser, member)` is false, and skip that one person if either check fails (do not fail the Plan); ids from `body.memberIds` that are not in the Crew keep the full `canInvite` check; (c) see the next paragraph for which organisers get this. Add tests: "a Plan for the whole Crew includes people who joined by link", "a blocked pair is skipped and the Plan is still made", and one for the rule chosen in (c).
   Does the hand-over's proposed fix reopen major 1? Partly, as it is worded. If the Crew's ids skip `canInvite` for every organiser, a stranger with a forwarded code can join and then call `createPlan` with `crewId`: every member lands in the stranger's Plan as invited, gets a notification, and the Plan's picks follow their private limits (`loadProfiles` reads every approved member, invited ones too). That is the Plan half of major 1 again, through `crewId` instead of `memberIds`. Two ways to settle it. Strict (my suggestion, keeps major 1 fully closed): give the Crew exemption only when the organiser's own row in that Crew has `joined_via is distinct from 'link'` (or `role = 'owner'`, see finding 4); an organiser who joined by link gets a plain refusal with its own words (for example "Ask the Crew's owner to start a Plan for everyone, or pick people yourself."). The owner's and every hand-added member's whole-Crew Plan then works, with link joiners among the invited. Open (the hand-over's wording): every member may start it. This is a product choice for Nilay: may a person who joined by link start a Plan for the whole Crew? The spec treats a joiner as a member whom the owner can remove (04 line 218), which argues for open; round 1's major 1 argues for strict. Whichever is chosen, `createCrew`, `addCrewMember`, `memberIds` and `addPlanMembers` stay closed, because they do not pass a Crew.
2. [minor] apps/api/src/modules/plans/routes.ts:292 The organiser of a Crew Plan cannot add a Crew member who joined by link after the Plan started. `addPlanMembers` runs the id through `canInvite`, so the owner gets 400 "You can invite only people you know on Tonightly." for someone in their own Crew. The person can still join by the Plan's link. Fix: in the part that fixes finding 1, when the Plan has a `crew_id` and the id is a current member of that Crew, use the same active-and-block check instead of `canInvite` (under the same rule for the organiser as in finding 1).
3. [minor] apps/api/src/modules/crews/routes.ts:97-103 An owner cannot undo a removal unless the removed person follows them. "An owner's add by hand clears the removal" runs `canInvite(owner, person)` first. For a person who was in by link that is false without a follow, so the owner gets 400 "You can add only people you know on Tonightly.", the person gets 404 "This link has expired." on the old code and on every new code (a link reset does not clear the record), and nothing tells either of them what to do. The fix's own test adds the follow by hand before the add. Fix: an owner action that only deletes the `crew_removals` record ("let them back in"), so the person can use the link again and stays a link joiner; or let the owner's hand-add pass when a removal record for that person exists in this Crew. Do not clear records on a link reset.
4. [minor] apps/api/src/modules/crews/routes.ts:122-126 Owner hand-over ignores how people joined. When the owner leaves, the oldest member becomes owner, also when that person came in by a forwarded link. They keep `joined_via = 'link'`, so they own a Crew of people they do not "know": they cannot add back anyone they remove, and under the strict rule in finding 1 they could not start the Crew's Plan. A stranger who becomes owner this way can remove every member, and the new removal records keep those members out of the link. The fix hand-over lists the first half as a known limit. Fix: pick the next owner with hand-added members first (`order by (joined_via is not null), joined_at, user_id`), and treat `role = 'owner'` like a hand-added member in the finding 1 rule.
5. [minor] apps/api/src/modules/crews/routes.ts:154-160 `plannedWith` still lists people who share a Crew only by link. Picking one of them for a Crew or a Plan then gets the 400 from `canInvite`. The fix hand-over lists this as a known limit. Fix: add the same two `joined_via is distinct from 'link'` conditions to the `crews` part of the query, or show these people without the "add" action.
6. [minor] supabase/migrations/20261204130000_crewlink_01_invite_link.sql:1 Not in the fix diff, found while checking the brief's migration item: this earlier migration has the same number as `20261204130000_g2_01_group_loop.sql`, which `origin/main` gained on 3 Dec (merge 2589903). The fix's own migration `20261206140000_crewlink_02_join_source.sql` is fine: no clash, and later than main's newest (`20261205130000_plfeeds_event_collections.sql`). `apps/api/scripts/test-db.sh` applies files by name, so it will not notice two files with one number. The Supabase tool keeps one row per number in its migration history, so a reset or a push can fail or skip one of the two. I could not run the Supabase tool here to see which. Fix, at or before the merge with main: rename `crewlink_01` to a free number after main's newest and before `crewlink_02` (for example `20261206130000`). It only adds a table, and main has never had it.
7. [low] supabase/migrations/20261206140000_crewlink_02_join_source.sql:19-21 `crew_removals` follows `crew_invite_links` (row rules on, nothing for `public`, `anon`, `authenticated`), plus `delete` for the API, which the hand-add needs. Like `crew_invite_links`, it does not take `truncate`, `trigger` and `references` away from `service_role`, as `plan_removals` does (20261130110000_b09_01_api.sql:335). Fix: add that `revoke` for both Crew link tables in the next Crew link migration.
8. [low] supabase/tests/001_coverage_test.sql:73-75 A merge note. `origin/main` changed the same lines of test 11 (it added `'plan_night', 'upload_links'` with its own comment), so the merge will conflict here. Fix: keep one list with all four names (`plan_night`, `upload_links`, `crew_invite_links`, `crew_removals`).
9. [low] origin/main apps/api/src/modules/seen/feed.ts:34-37 A note for after the merge, not part of this branch. Main's Seen feed counts anyone who shares a live Crew as "your people" (`circleOf`), also when one of the two joined by link. It shows only what each author's own audience setting allows (Takes are public by default, visits default to mutual follows), so I do not count it as a way round major 1. Fix: decide whether a Crew shared only by link should count there; if not, add the same `joined_via` conditions.
Tests: pass
Verdict: fix needed

`Tests: pass` covers only what could run here: typecheck and lint. The database tests were not run in this session (see "Not run"); for those I rely on the code and on the counts in the fix hand-over.

## For Nilay

One blocker (finding 1): with this fix alone, nobody can start a Plan for a whole Crew once one person joined that Crew by link. The cure is a small change in `apps/api/src/modules/plans/routes.ts`. It needs one decision from you: **may a person who joined by link start a Plan for the whole Crew?** "No" keeps strangers from pulling a Crew into their own Plan (my suggestion). "Yes" is simpler for friends who joined by link, and leaves the owner to remove a stranger afterwards. Do not ship the Crew link before this is fixed.

## Round 1's majors

- Major 1 (a link joiner became "someone you know"): **fixed in `canInvite`, but the fix causes finding 1.** Evidence: `crew_members.joined_via` is set to `'link'` only by `joinCrewByLink` (link.ts:105) and nothing clears it; `canInvite` (crews/routes.ts:42-45) counts a shared Crew only when both rows have `joined_via is distinct from 'link'`; every caller (`createCrew` :65, `addCrewMember` :97, `insertInvites` plans/routes.ts:61, used by `createPlan` and `addPlanMembers`) goes through it, in both directions. Ways round that I checked and found closed: a hand-add of someone already in by link changes nothing (`on conflict do nothing`, and it needs `canInvite` first); leaving and joining again by link stays `'link'`; a new owner by hand-over keeps `'link'`; following a member yourself does not count (only the invitee's follow counts, and the diff's test shows it still does); a shared Plan does not count. A removed link joiner whom the owner adds back by hand becomes a hand-added member, which is the owner's say and what round 1 asked for. `plannedWith` lists but cannot add (finding 5). Tests in the diff cover a new Crew, a Crew add, a Plan invite and the reverse direction. The probe shows the same answers.
- Major 2 (a removed person walked back in): **fixed.** Evidence: `removeCrewMember` writes `crew_removals` in the same transaction as the delete, only when the caller is the owner and the target is someone else (crews/routes.ts:113-121); the link join refuses with the same 404 when a record exists (link.ts:96-100); `addCrewMember` deletes the record (:103). Ways round that I checked and found closed: the record is per Crew and person, so a reset link and a new code are refused too; it survives an owner change; a non-owner cannot remove anyone (403 before the delete); leaving writes no record; a removed person is not a member, so "leave then rejoin" does not apply to them. Race: the join locks the Crew row and the removal does not, but the delete and the record commit together, and the join reads membership first and the record after it, so a join either sees the person still in (and adds nothing) or sees the record. The removal's insert takes a key-share lock on the Crew row through the foreign key, so it waits for a join in flight; I found no deadlock order. Finding 3 is the open edge.
- Minor 3 (block check against every member): fixed (link.ts:97-98, both directions through `private.is_blocked_between`). A block made after joining is not covered; finding 1's "skip a blocked pair" handles that for Plans.
- Minor 4 (coverage list): fixed by reading (`001_coverage_test.sql:74-75` lists all four tables). Not run here.
- Minor 5 (preview route): not done, as the fix brief said. Still open for the screen part.

## Migration

- Add-only: yes. One nullable column with a check, one new table. Nothing earlier changes. Old rows read as hand-added (null).
- Row rules and grants: as for `crew_invite_links`, plus `delete` (finding 7 is the one difference from `plan_removals`).
- Account deletion: `user_id` cascades and `removed_by` is set to null, so `private.delete_account` leaves no row that points at the person, and the "no leftovers" check in `006` has nothing to find. `private.user_columns()` picks both columns up by itself, so a person's data export includes their own removal records, as it does for `plan_removals`.
- Crew deletion: `crew_id` cascades. A Crew that is only marked deleted keeps its records, which is harmless: the join already refuses a deleted Crew.
- Other tests the new column or table could touch: I read the warehouse test (`b32`) and the column checks in `002`, `014` and `b30`; none lists `crew_members` columns or needs the new table.
- Number: no clash and in order for the new file. Finding 6 is about the earlier file.

## Rules

Made-up people only in the tests (alice, bob, carol, generated sign-ins). No secrets. No change to `main`, no workflow files. The diff stays inside the fix part's file list. Nothing in the diff names the AI assistant.

## Tests run

Cloud session, no Docker. `pnpm install --frozen-lockfile` put every package in place and then stopped on `ERR_PNPM_IGNORED_BUILDS` (post-install scripts of esbuild and sharp, which the two checks below do not use). I built `@tonightly/huddle-engine` and `@tonightly/geo` (`tsc -p tsconfig.build.json`, both `Done`), which the API imports from `dist`.

- `timeout 900 pnpm --filter @tonightly/api typecheck`: pass. Output: `$ tsc --noEmit`, no errors.
- `timeout 900 pnpm --filter @tonightly/api lint`: pass. Output: `$ eslint .`, no problems.
- Probe for finding 1 (a throwaway SQL file outside the repo, on the session's own plain Postgres 16, in a scratch database that is now dropped): the smallest tables `canInvite` reads, the query text copied from crews/routes.ts:38-45, and three made-up people in one Crew (owner; "hand", added by hand; "link", joined by link). Result:
  ```
  organiser | member | can_invite
  hand      | link   | f
  hand      | owner  | t
  link      | hand   | f
  link      | owner  | f
  owner     | hand   | t
  owner     | link   | f

  createPlan with crewId: does every other member pass? (false = the call throws 400)
  hand  | f
  link  | f
  owner | f

  the same after the link joiner follows the owner
  hand  | f
  link  | f
  owner | t
  ```
  This is a probe of the query, not a run of the API.

## Not run

No Docker service runs in this cloud session (`docker ps`: cannot connect), so `apps/api/scripts/test-db.sh` cannot build the test database. The session's own Postgres has no PostGIS, pgvector, pgTAP or Supabase schemas, and the brief says not to stand one in. Not run:

- `pnpm --filter @tonightly/api exec vitest run test/contract/crews-link.test.ts test/contract/crews.test.ts` (needs the database). The fix hand-over reports `Test Files 2 passed (2)`, `Tests 17 passed (17)`.
- pgTAP `crewlink_01_test.sql`, `crewlink_02_test.sql`, `001_coverage_test.sql`, `006_data_rights_retention_test.sql`. The fix hand-over reports `All tests successful. Files=4, Tests=1519 ... Result: PASS`, and `crewlink_02` alone `Tests=16`.

From reading the tests and the code, I expect those counts to hold. None of these tests covers a Plan for a whole Crew with a link joiner in it, which is why they pass while finding 1 stands. The server should run both sets once after the next fix.
