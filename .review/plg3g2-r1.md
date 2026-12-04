# Review: plg3g2 (organiser guest tools, name chips, late "I'm in"), round 1

Target: `origin/oracle/plg3g2` at `4bf4ec11` (build `59a7b13e` copied in, then fix1), against `origin/main` at `5f50a40d`
(merge base `ad6fffae`). Reviewer: a fresh session (part rev2), opus, effort high. Report only; nothing fixed.
This replaces the earlier round-1 report of part rev1, which the kit did not count.

Round: 1
Findings: 13
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/plans/guests-admin.ts:127-132 A link reset on a decided plan (locked, booking, booked, and so every RSVP plan, which is locked from the moment it is shared) sets every light guest who said "I'm in" to `invited`. The head count drops at once and with no tap: the guest card's `inCount` (guests/routes.ts:134-136), the engine's `headCount` (huddle-engine v2/plan.ts:274) and, after the merge, main's "Booked for N" line (main `plans/card.ts`). A booked table for 8 with 5 light guests reads "Booked for 3" until each friend finds the new link and taps in again. plan/12 1.4: after a table is asked for, a change of 2 or more goes to the venue only after one tap from the organiser. The reset gets round that rule in normal use (a link leaked to the wrong chat). Fix: get Nilay's ruling; then either keep earlier light guests counted on a decided plan (the vote is closed, so their picks no longer matter) and only refuse their old tokens, or make the reset on a decided plan show "N guests will need to rejoin; the head count goes to X" and need the organiser's tap. Add a DB test: reset a locked plan with light guests in; the head count is what the ruling says.
2. [major] apps/api/src/modules/plans/guests-admin.ts:127-132 (with guests/routes.ts:235-242 and main `plans/card.ts`) Fix 4 keeps the earlier light guests as rows in state `invited`, but their tokens are refused, so they can never answer. After the merge, main's card counts every `invited` guest as a pending reply: "Waiting for 5 more replies, then you lock the plan" stays on the card for good, and the organiser waits for replies that cannot come. The dead rows also still fill the plan size (`count(*) from plan_guests`, max 40) and the hourly link-join limit (20 per plan, `joined_via = 'link'` in the last hour), so after a reset of a busy plan the same friends rejoining can be refused with 429. Fix: delete the earlier light guests on reset (the foreign keys then remove their votes, Can'ts, slot answers and re-pick asks, which also closes finding 4 for resets); or, if the rows must stay, leave them out of the card's pending count, the plan size and the join limit. Add a DB test: reset, the card's waiting line has no pending replies from old guests, and 20 friends can rejoin.
3. [minor] main `apps/api/src/modules/plans/card.ts` (merge) Main's new head-count line counts a claimed name as a named guest "added by Wanjiru", while this branch's `loadLoop` (plans/loop.ts:69-70) now treats a claimed name as a light guest who joined from the link. The total is the same; the line says the wrong "who". Fix at the merge: count `kind = 'named' and token_hash is not null` under "joined here" (or write down that a claimed name stays "added by"), with a test.
4. [minor] apps/api/src/modules/plans/guests-admin.ts:47-53 and 127-130 `unclaim` and the reset delete votes, Can'ts and slot answers but not `plan_repick_asks` rows (guest foreign key, g2_01 line 306; `loop.ts:328` already reads and closes them). Once guest re-pick asks are built (plg3s2), a stranger's ask stays on a freed name, and an old light guest's ask stays live after a reset. Fix: delete `plan_repick_asks` for the guest in `unclaim` and in the reset (or delete the old rows, finding 2).
5. [minor] apps/api/src/modules/guests/routes.ts:313-319 A claimant can rename the organiser's named guest (`renameGuest` runs for any token); `unclaim` and the reset do not restore the typed name, so after an undo the chip ("Are you ...?") and the organiser's list show the claimant's text. (Old finding 5, still holds.) Fix: refuse rename for `kind = 'named'`, or keep the organiser's name and restore it on undo; add a test.
6. [minor] apps/api/src/modules/guests/routes.ts:175-180 Chips show the first names of "they know" named guests to anyone with the link before they join. plan/12 1.10 says "Before 'I'm in': ... No friends' names"; 1.4 needs "Are you Brian?". The code follows 1.4; the spec contradicts itself. (Old finding 6, still holds; plan/12 unchanged.) Fix: write the exception into plan/12 1.10 and the WG3 legal list, or get Nilay's ruling.
7. [minor] apps/api/test/contract/plans-guests.test.ts, apps/api/test/guests/guest-rules.test.ts Tests still missing for cases the change adds: unticking "they know" undoes a claim and kills the token; a claim on a locked plan (late claim); a guest id from another plan gives 404 on each organiser route; an undo removes the claimant's votes (only covered through the reset); a reset on a locked plan (finding 1); the card after a reset (finding 2). (Old finding 8, partly closed by fix1's four new tests.) Fix: add these.
8. [minor] .handover/plg3g2-build.md:2, .handover/plg3g2-fix1.md:2 The build ran as Sonnet, effort low, and the fix as Sonnet, medium. CLAUDE.md rule 4 asks for Opus for feature builds. (Old finding 9, still holds.) Fix: none in code; launch any further fix round of this part on Opus.
9. [minor] apps/api/src/modules/plans/guests-admin.ts:97-104 `approveGuest` cannot be reached in real use: joins and claims on approval-needed plans are refused, and named guests are added approved, so no route makes a held row; the test forces one with admin SQL. (Old finding 10, still holds; the builder said so.) Fix: say so in the part's status and track the end-to-end approval as follow-up.
10. [low] apps/api/src/modules/plans/guests-admin.ts:120 `link_reset_at = now()` is the reset transaction's start, taken before it waits for the plan lock. A join whose transaction starts after that moment but takes the lock first keeps a working token, yet the reset then sets that same guest `invited` and deletes their pick, so they see themselves as not in. (Old finding 11, still holds, now with this new effect.) Fix: set `link_reset_at = clock_timestamp()` after the plan row is locked, and limit the `invited` update to `created_at < link_reset_at`.
11. [low] apps/api/src/modules/plans/guests-admin.ts:120 The reset changes `link_code` but not `plans.keycode`, so a member can still join with the old keycode. (Old finding 12, still holds.) Fix: reset the keycode too, or say in plan/12 1.10 that the reset covers the link only.
12. [low] packages/contracts/src/guests.ts:100 `PlanGuest.guestId` is `z.string()`; every other id in the file is a UUID. (Old finding 13, still holds.) Fix: use `Uuid`.
13. [low] apps/api/src/modules/plans/routes.ts:96 (merge) The trial merge with main conflicts here only: main adds `...tillyPickHandlers(createLoopPlan)` and its import on the same lines as this branch's `...guestAdminHandlers`. Fix at the merge: keep both spreads and both imports; then run route-table and coverage tests, which on main list the two Tilly routes.
Tests: pending
Verdict: fix needed

(Draft: tests not yet run. Updated below as they run.)

## The four old majors (fix1)

1. A claimed name's votes counted on the card but not in the lock. **Fixed.** `apps/api/src/modules/plans/loop.ts:63-70`
   selects `token_hash is not null as claimed` and maps `kind = 'light' or claimed` to `light_guest`; an unclaimed name
   stays `named_guest` (head count only). The engine's `voters()` (huddle-engine v2/decide.ts:37) now counts the
   claimant. DB test `plans-guests.test.ts` "a claimed name's pick counts in the decision" (two claimed picks on B beat
   the organiser's A at the lock) would have failed before the fix. NOT RUN (database).
2. A claim could mark the named person out. **Fixed.** `apps/api/src/modules/guests/routes.ts:281-283` refuses
   `out` with 409 `conflict` for `kind = 'named'` (the row comes from `loadGuest`, which now selects `kind`, line 94).
   No other guest route sets `out` (`voteGuestPlan` only sets `in`). DB test in `guest-rules.test.ts` "a claimed name
   can never answer out". NOT RUN.
3. A reset freed a claimed name by nulling the token only. **Fixed.** `guests-admin.ts:122-124` runs `unclaim` for every
   claimed name: votes, Can'ts and slot answers deleted, state `in`, token null. DB test "a reset leaves the next
   claimant of a name nothing from the first one". NOT RUN. (`plan_repick_asks` still stays: finding 4.)
4. Earlier light guests stayed `in` with votes, so a rejoin counted them twice. **Fixed for the double count**:
   `guests-admin.ts:127-132` deletes their votes, Can'ts and slot answers and sets them `invited`; DB test "a reset sets
   earlier light guests to invited ... rejoining does not count twice". NOT RUN. The way it was fixed opens findings 1
   and 2. The extra checks the brief asked for:
   - head counts: an open plan drops the old guests until they rejoin (expected); a decided plan drops them with no tap
     (finding 1).
   - plan size and join limit: the dead rows still fill both (finding 2).
   - locked or decided plans: the decided place does not change (`decided_pitch_id` is kept; no re-decide runs), but
     the head count does (finding 1). Deleting old guests' votes after the lock also changes what a later quick
     re-pick would rank, which is consistent with those guests no longer being on the plan.
   - late joiners: a light guest who joined late is a light guest like any other and is reset the same way.
   - `plan_repick_asks` and other guest rows: votes, `plan_cants`, `plan_slot_answers` handled; `plan_repick_asks`
     not (finding 4). No other table has a guest foreign key (g2_01 lines 160, 216, 284, 306).
   - timing against a join in flight: both take the plan row lock, so they run one after the other. A join waiting
     behind the reset re-reads the plan with the old code and gets 404. A join that took the lock first is reset with
     the others; one edge left (finding 10).
   - the `guest_id in (${old})` fragment: valid for postgres.js 3.4.7 (the version in `apps/api/package.json`). A
     `tx` query that is never awaited is never run (`Query.handle` runs only from `then`, `catch`, `finally`,
     `execute`), and a `Query` passed as a value is inlined as a fragment with its parameter renumbered
     (`src/types.js` `stringifyValue` and `fragment`). The same fragment is reused three times, which is fine: each use
     stringifies it again. The SQL sent is `guest_id in (select id from public.plan_guests where plan_id = $2 and kind = 'light')`.
