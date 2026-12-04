Round: 1
Findings: 15
Blockers: 1
Majors: 1

Reviewed: `git diff origin/main...origin/oracle/plsblock` (main 78d1ac25, branch tip 126db3e2), with the hand-overs `.handover/plsblock-build.md`, `.handover/plsblock-fix1.md` and `.handover/plsblock-rev1.md`.
Goal: report and block work end to end. The block routes the app calls exist and are honoured, and every Report button can send.
Draft: written before the test runs. The test section and verdict are updated below as the runs finish.

1. [blocker] supabase/migrations/20261205150000_plsblock_02_plan_messages.sql:1 After a merge with main, two migrations have the same version, `20261205150000` (main's `20261205150000_g2_04_review_fixes.sql` and this one). The Supabase tool keys its migration log on the version (`schema_migrations.version text primary key`, plain insert). So `pnpm db:reset`, `supabase start` (the copy the API tests use in CI) and `supabase db push` to staging and production stop at the second file with a duplicate-key error. No text conflict shows it: `git merge-tree` merges cleanly. `apps/api/scripts/test-db.sh` does not use the log, so the API tests would not catch it. Also, both plsblock migrations are older than main's latest (`20261206121200`), so a database that already has main's migrations needs `db push --include-all`. Fix: rename both plsblock migrations to new versions after main's latest (for example `20261206130000_plsblock_01_comment_blocks.sql` and `20261206130100_plsblock_02_plan_messages.sql`). The two files do not touch the same objects as main's, so the order does not change the result.
2. [major] .handover/plsblock-fix1.md:22 Old major 1 is still open: the round is not earned (decision 144 (6)). fix1 did not run `apps/api/test/contract/plsblock.test.ts` (20 tests) or the pgTAP files (`plsblock_01`, `plsblock_02`), and the migrations were never applied. These are the only proof of the four server-side "Done when" items. See "Tests" for what this review could run.
3. [minor] supabase/tests/plsblock_02_plan_messages_test.sql:12 The test does not allow for the message the shared fixture already writes (`_fixtures.psql:93`: one message from bob in plan P). So 3 of its 10 checks are wrong as written: dave sees 5 messages before the block, not 4 (line 12); bob sees 2 of his own, not 1 (line 23); alice sees 5, not 4 (line 29). The policy may be right while the test fails. It shows the file never ran. Fix: count only the rows this test inserts (for example `where body like 'Test message from %' or kind = 'locked'`), or expect 5, 2 and 5.
4. [minor] apps/api/src/modules/blocks/routes.ts:61 On block, the blocked person is taken off the blocker's plans also when the plan is locked, booking or booked. The booking's head count is not changed, so the venue still expects them. They lose the plan view, the booking details and the chat with no word, on a night they may already have arranged. Fix, once Nilay chooses (see "Choice for Nilay"): either remove only from open plans (draft, gathering, voting) and hide chat in the rest, or keep removal and update the head count.
5. [minor] apps/api/src/modules/parties/routes.ts:363 Party updates are read as the service, so the new plan chat policy does not apply. A guest who blocked a co-host (or was blocked by one) still reads that co-host's updates and is still notified of them (`postPartyMessage`, line 381: `partyAudience` has no block check). Only the main host is checked (`blockedWithHost`). Fix: add `and (author_id is null or not private.is_blocked_between(author_id, ${user.userId}::uuid))` to the read, and leave blocked guests out of the co-host's notification.
6. [minor] apps/api/src/modules/blocks/routes.ts:17 In a plan or Crew somebody else runs, a blocked pair stay members and still see each other's name, answer, votes and pitches in the plan view and the Crew member list; only chat lines are hidden. If the blocked person organises a plan the blocker is in, the blocker stays in it. The app copy now says only "you can't add each other to plans", which is true. A known limit; record it for Nilay with the choice below.
7. [minor] apps/api/src/modules/blocks/routes.ts:41 (old 3, still open) The self-block check compares strings. `z.uuid()` accepts upper-case hex, so `PUT /users/<own id in capitals>/block` passes the check, trips the `blocks` check constraint and answers 500, not 400. Fix: compare `params.userId.toLowerCase()`.
8. [minor] apps/api/src/modules/takes/moderation.ts:165 (old 4, still open) After A blocks B, A can no longer report B's comment: the comment lookup reads as A, the new policy hides B's comment, and the report gets 404. Blocking first and reporting second is common. Fix: look the comment up as the service, keeping only the "can see the Take" rule.
9. [minor] apps/mobile/src/features/place/sheets.tsx:186 (old 5, still open) The place and event Report sheet turns every 400 into "We couldn't send this yet ... try again in a little while". The route is served now, so a 400 is a real refusal. Fix: show "not yet" only for a missing route; show the server's words for a 400.
10. [minor] apps/mobile/src/features/explore/__tests__/hubFake.ts:165 (old 6, still open) No app test shows a place or event report being sent: the fake still answers 400 for them. Fix: let the fake accept place and event, and test that the sheet sends the right body and shows "Thanks".
11. [minor] apps/mobile/src/features/me/__tests__/screens.test.tsx:396 (old 7, still open) "A block the server refuses shows the server's words" and "a report that fails shows an error" check only that some words are absent, not that an error shows. Fix: assert the `messageFor` words.
12. [minor] apps/api/src/modules/takes/social.ts:113 (old 8, still open) The Take author's reply under a hidden comment still shows, without its parent; reaction and comment counts still include the blocked person's. Fix: hide a reply whose parent is hidden from the viewer; counts may stay.
13. [minor] apps/web/src/consumer/components/PlaceActions.tsx:159 The web place page's "Report a problem" still says "Reports from the web open soon" and sends nothing, though `POST /reports` now takes places and events for a signed-in person. The goal says no Report button says reports open soon. The store apps are not affected. Fix: send the report from the web sheet for a signed-in person (sign-in prompt otherwise), in a follow-up part.
14. [low] apps/mobile/src/features/settings/Privacy.tsx:276 (old 9, still open) "Unblocking opens soon." fallback, `apps/mobile/src/features/explore/README.md:36` (says place reports open soon) and `STATUS.md` not updated.
15. [low] .handover/plsblock-build.md:93 (old 10) Process slip reported by the builder (one shell edit of `takes/contract.ts`). The result is fine. Nothing to do.

## Old majors

| Old | Now | Evidence |
|---|---|---|
| 1. Round not earned: API database tests and pgTAP never run, migration never applied | still open | fix1 hand-over lines 18 to 20 and 34: not run ("Data limit exceeded" on the image pull). This review's own run: see "Tests". |
| 2. A block did not reach plans and Crews the pair already share | fixed in code (tests not run by the builder) | `blocks/routes.ts:57-80` deletes the blocked person's `plan_members` row in every plan the blocker organises (`kind = 'plan'`, any answer, not over) and their `crew_members` row in Crews the blocker owns. Migration plsblock_02 hides plan chat across a block in both directions; the reader's own lines and system and Tilly lines stay; third members see everything. The one member chat read path (`chat/routes.ts:20`, `asUser`) is under the policy; a removed person gets 404 from `listMessages` and `postMessage`. No notification, notice or chat line is written. Left over: party updates (finding 5), booked plans (finding 4), names in shared plans (finding 6). |

Checked across the block for the old major 2:
- Both directions: plan chat is hidden both ways. Removal is one-way by design: the blocker's own plans and Crews only.
- Plan states: plans that are over (happened, cancelled, expired) keep their rows; open plans get the pitch withdrawal and lock check that `removeMember` does. No `plan_removals` row, so the person can rejoin after an unblock; until then joining by link or code is refused by the existing organiser block check (`plans/routes.ts:303`).
- After the merge, main's new `plan_members_co_organiser_left` trigger (g2_04) also clears `plans.co_organiser_id` when the removed person was the co-organiser. On this branch alone it would stay set.
- What the blocked person can notice: the plan or Crew leaves their list, and follows end. In a shared plan, the blocker's chat lines vanish while the blocker stays in the member list.

## Choice for Nilay (repeated from fix1)

A blocked person now loses every Plan the blocker organises (unless it is over) and every Crew the blocker owns. They are not told, but they can notice the Plan or Crew is gone. The other way is to keep them in and only hide chat messages, which leaves a harasser in the plan. In Plans and Crews somebody else runs, both stay and each stops seeing the other's chat lines. Unblock puts nobody back. Parties are not touched (a blocked guest is refused by the party routes). Open question from finding 4: should a locked, booking or booked plan keep the member until it is over?

## Tests

(Being run; updated below.)

Tests: fail
Verdict: fix needed
