# pxblock: blocking a person, round 1

Reviewed commit: 9fced21b5 (`claude/pxblock-build-2rumny`), against its start 38d5ae279, and joined with today's main 0aa3865ff in a private copy.

Blockers: 0

Majors: 3

Minors: 5

"Tried" means a throw-away test with two or three made-up people showed it, on a real database with all 169 steps run in order. None of that is committed. This report is public, so triggers are given in general words. Line numbers are those of the reviewed commit.

The core is sound. Blocking, unblocking and the list work. The blocked person gets the same answers as anybody else. An unblock takes away only your own block. No message of any kind crossed a block with a name or an ID in it. What holds the landing is two places in a plan **somebody else runs**, and what the hand-over says about them.

## Majors

1. **[major] A first name still crosses a block in the line that says how a plan was decided.** `apps/api/src/modules/plans/loop.ts:421` (plan view) and `:533` (chat line), `apps/api/src/modules/votes/routes.ts:318, 319, 331` (result page). The words come from `packages/huddle-engine/src/v2/plan.ts:372-377, 405`.
   - Trigger: an organiser or co-organiser who picks or confirms the place is in the same plan as a person they share a block with. The line starts with their first name.
   - What happens: the other person reads the name and the act, also when the act comes **after** the block. Tried both ways. In the chat, the line has no author, so the new chat rule lets it through.
   - The hand-over lists only lines written **before** the block as a limit. The phone gives no warning.
   - Smallest fix: when the reader shares a block with the person who picked, put "The organiser" in place of the name in all three places. Or write the line without a name for everybody. Add a test both ways for each of the three.
2. **[major] A bill shows the payer's M-Pesa number to a person across a block.** `apps/api/src/modules/squareup/routes.ts:165` (`payTo`).
   - Trigger: a bill is started after the block, in a plan somebody else runs, and both people share it.
   - What happens: the number is shown, though the same number in the plan chat is now held back. Tried both ways. It is not in the hand-over's table or its limits, and nobody is told.
   - Not called a blocker, because the number is given so that this same group can pay it, and that person owes a share. It is still a phone number reaching a person across a block. If Nilay sees it as a blocker, the verdict is the same.
   - Smallest fix: send `payTo` as empty to a reader who shares a block with the payer. The phone already has words for a bill with no number. If it must stay, list it as a limit and say so on the payer's bill sheet before they share the number.
3. **[major, words only] The hand-over and the store checklist say something that is not so.** `.handover/pxblock.md:70` and its step 2 table, `docs/store/STORE-READINESS.md:14`.
   - Both say each person still sees the other's first name in the list of who is in the plan. Main already hides it: the name and photo come back empty and the phone shows "Friend". Tried both ways, in a plan and in a Crew.
   - What does stay visible there is that somebody is in, their answer, their votes and their role.
   - Smallest fix: correct the three sentences, and name what findings 1 and 2 leave, if anything.

## Minors

4. **[minor] `apps/api/src/modules/crews/link.ts:107-114`. A member's own Crew link answers as if it had expired.** Trigger: a member of a Crew somebody else owns, who shares a block with another member, opens that Crew's link. Without a block it opens the Crew. Tried both ways. It names no block, but it could make somebody wonder. Older than this branch. Smallest fix: look for "already a member" before the block check, as the plan link now does.
5. **[minor] `apps/api/src/modules/plans/flow.ts:85` and `apps/api/src/modules/plans/night.ts:277`. Two messages about one person's act still go to an organiser or co-organiser across a block.** One says an option was turned down, the other that somebody can't make it. Neither has a name. The "running late" message of the same kind is now held back. Smallest fix: the same check, or a line in the hand-over that nameless ones are meant to pass.
6. **[minor] `apps/api/src/modules/plans/loop.ts:709`. The answer to "Ask for another place" is held back across a block when the place is kept, but not when it is changed.** No name in it. Smallest fix: treat both the same way.
7. **[minor] Two fixed places have no test.** `apps/api/src/modules/plans/fork.ts:154` (the organiser's name when you are asked to leave a first plan) and `apps/api/src/modules/plans/repick.ts:303` (the "kept" answer). With both checks taken out, all 63 blocking tests still pass. The brief asks for a test both ways for each place fixed. Smallest fix: add the two.
8. **[minor, not from this branch] `apps/web/src/consumer/session/terms.ts:10`. The test that looks for the old app name is red on main.** `tests/unit/visible-name.test.ts` finds a storage key nobody reads; the key moved to a new file and the list of allowed ones did not follow. Smallest fix: add the file to that list.

## The brief's step 2, tried both ways

| Place | What was seen |
| --- | --- |
| Plan view, who is in it, places put forward, votes, chat | No name, photo or words. The decision line does: finding 1 |
| Bill | Lines and requests are right. The number is not: finding 2 |
| Invitations by name, link, Crew | Refused or left out, in the same words as an ordinary refusal. A plan for a whole Crew leaves the person out and asks the rest |
| Night, album, "who is here" | Nothing crosses |
| Parties, updates, co-host | Nothing crosses (contract tests, and the code read) |
| Takes, comments, answers, profile, followers, Seen, feeds | Nothing crosses |
| New organiser, plan brought back | As the hand-over says (contract tests) |
| Data download | Holds your own blocks only (code read) |
| Web and guest pages | A signed-out person and a guest have no block, so nothing to check (code read) |

- **Can the blocked person tell?** 14 calls were compared with the same call where no block stands: each answer was the same. The one odd case is finding 4.
- **Unblock.** Both block, one unblocks: the other's block stays and the profile stays hidden. After both unblock, it opens.
- **Two things in the same second.** An add and a block at the same time, 6 runs: nobody was left in the blocker's plan or Crew, and no invitation was waiting.
- **Messages.** All 54 kinds, both ways, waiting before the block and sent after it, and already sent and read later: no name and no ID crossed.

## The database steps

- All three run in order after main's last one (20261224090100). They are written from main's present rules, and no part of main's rules is lost.
- The numbers 20261224090200, 090300 and 090400 are **free** on main and on every open branch. Look again on the day of landing.
- **Who else on main read the column the last word step takes away** (`pitches.note`, taken away in the second step, 090300): nobody directly. The only reader is `apps/api/src/modules/pitches/routes.ts:89`, through the view `plan_pitches`, which still gives it. The two writers there (`:246`, `:307`) and the seed script do not use the right that goes. Neither the phone nor the web reads the table. The third step (090400) takes no column away.
- Run them before the API is updated, as the hand-over says. The API that is live now keeps working with them.

## Joined with today's main

- **No file conflicts.**
- One file was changed on both sides: `apps/api/src/modules/plans/routes.ts`. Main changed how somebody is let in; the branch changed the plan preview and the words of a refused join. They do not touch each other.
- Main's 45 plan screen files and the branch's phone files (me, settings, takes) do not overlap. Main's new Members screen handles a person who was taken out by a block: it says they weren't let in.
- Nothing was found that clashes without git showing it.

## Done when, line by line

| Line | Holds? |
| --- | --- |
| Block, unblock and the list work from the phone's calls to the database | Yes, by tests on each side. No real phone |
| Step 2 table with no open "no" | No: findings 1 and 2 are missing from it, and one row is wrong (finding 3) |
| Each finding of step 3 fixed or listed | Yes. Finding 6 of that list is described wrongly (finding 3) |
| Tests ran, count lines pasted | Yes. Run again here on the join, with the counts below |
| Row 2 of the store checklist says what is true | Not fully: finding 3 |

**No earlier test was weakened or taken out.** Two lines changed in existing test files: one new function on the allowed list of `001_coverage_test.sql`, and one more export in `b17Fake.ts`. The rest is added.

## Tests: pass

All on the join with main 0aa3865ff.

```
Database rules (pgTAP), all 78 files     5944 ok, 0 not ok
API contract tests, all 91 files, part 1 Test Files 31 passed (31)  Tests 407 passed (407)
API contract tests, part 2               Test Files 30 passed (30)  Tests 427 passed (427)
API contract tests, part 3               Test Files 30 passed (30)  Tests 445 passed (445)
API, parties, guests, worker, privacy    Test Files 23 passed (23)  Tests 396 passed (396)
API, scenarios, weekly, sign-in          Test Files 37 passed (37)  Tests 538 passed | 9 expected fail (547)
API, Takes                               Test Files 11 passed (11)  Tests 155 passed (155)
API, Seen                                Test Files 2 passed (2)    Tests 20 passed (20)
API, own tests                           Test Files 26 passed (26)  Tests 333 passed (333)
Messages, unit                           Test Files 18 passed (18)  Tests 292 passed (292)
Messages, database                       Test Files 10 passed (10)  Tests 132 passed (132)
Cost map (services/agents)               Test Files 2 passed (2)    Tests 61 passed (61)
Phone app, all 183 files, part 1         Test Files 61 passed (61)  Tests 853 passed (853)
Phone app, part 2                        Test Files 3 failed | 58 passed (61)  Tests 3 failed | 945 passed (948)
Phone app, part 2, the 3 files alone     Test Files 3 passed (3)    Tests 60 passed (60), three times
Phone app, part 3                        Test Files 61 passed (61)  Tests 1016 passed | 2 skipped (1018)
Store listing, age rating, old name      Test Files 1 failed | 2 passed (3)  Tests 1 failed | 86 passed (87)
```

- **The 3 red phone tests** (`homesafe-errors`, `premiumFeel`, `pf27fix`) wait on the clock. They were red once, while the machine had about four times the work it can do at a time. The branch touches none of the three files.
- **The red name test** is main's own: finding 8. The branch changed neither file.
- Type checks and lint are clean in `apps/api`, `apps/mobile` and `services/notify`.

## Not checked

- A real phone, and the web screens in a browser.
- Real push and WhatsApp: stand-ins were used. The WhatsApp plan flow builds a line with the organiser's first name and no block check (`apps/api/src/modules/whatsapp/adapters.ts:128`). It was read, not run. Look at it before that flow is switched on.
- The hand-over's "failing first" counts against main's old code.
- The hand-over's own count lines on its commit alone. The tests were run on the join instead.
- A full CI run.

## Verdict: may it land: no

Majors 1 and 2 need a fix, or Nilay's word that they may stay as listed limits. Major 3 is words only. The next round needs to look only at the lines changed for these, and at the join with main on that day.

At landing: rename the branch (decision 146), look at the three step numbers again, and take the pxblock row out of `docs/OPEN-ITEMS.md` (line 74).

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
|---|---|---|---|
| pxblock round 1, #4 | `.review/pxblock-r1.md`; `apps/api/src/modules/crews/link.ts:107-114` | A member who shares a block with another member is told their own Crew's link has expired. Look for "already a member" before the block check. | minor |
| pxblock round 1, #5 | `.review/pxblock-r1.md`; `apps/api/src/modules/plans/flow.ts:85`, `apps/api/src/modules/plans/night.ts:277` | Two messages without a name (an option turned down, somebody can't make it) still go to an organiser across a block. Hold them back, or write down that they may pass. | minor |
| pxblock round 1, #6 | `.review/pxblock-r1.md`; `apps/api/src/modules/plans/loop.ts:709` | The answer to "Ask for another place" is held back across a block when the place is kept, but not when it is changed. Treat both the same way. | minor |
| pxblock round 1, #7 | `.review/pxblock-r1.md`; `apps/api/src/modules/plans/fork.ts:154`, `apps/api/src/modules/plans/repick.ts:303` | Two block checks have no test: all blocking tests stay green without them. Add one test both ways for each. | minor |
| pxblock round 1, #8 | `.review/pxblock-r1.md`; `apps/web/src/consumer/session/terms.ts:10`, `tests/unit/visible-name.test.ts` | The old-name test is red on main: a storage key moved to a new file that is not on the allowed list. Add it. Not from pxblock. | minor |
