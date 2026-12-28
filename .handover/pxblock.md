# pxblock: block a person, unblock, and the list of people you blocked

Status: finished
Ran as: opus, effort medium. Branch: `claude/pxblock-build-2rumny`, from main at 38d5ae279. High-risk: 2 review rounds. Round 1: no blocker, 3 major, 6 minor, all fixed. Round 2: no blocker or major left, 5 minor: 4 fixed, 1 listed below.

**For the merge session:** the session was given this branch name. It names the vendor, which decision 146 forbids: rename it when merging. Nothing of `oracle/plsblock` was merged; that branch can be closed once this lands.

## What was on main already
The `blocks` table and its own-row reading rule, `private.is_blocked_between`, Takes, profiles, follows and feeds hidden across a block, invitations by name, link and Crew refused, and the phone's Block button calling a route that nobody served.

## What changed
- **Server** (`apps/api/src/modules/blocks/routes.ts`): `GET /me/blocks`, `PUT` and `DELETE /users/:userId/block`, and `GET /users/:userId/block`, which lists the caller's own plans and Crews the person would leave (it says nothing about the other person's).
- **A block:** ends follows both ways; cancels unanswered invitations and requests to join between the two; takes the blocked person out of the blocker's live plans and Crews; deletes party answers between the two; stops messages already waiting to be sent. A background job (`blocks.settle`) looks again after 10 and 120 seconds, for something that crossed the block in the same second. No notice, no chat line, no booking change.
- **Phone:** one block sheet, from a profile and from a Take. It says what happens, that they are not told, and lists your plans and Crews they leave. For a booked plan it asks you to change the number with the venue; if they paid a bill that is still open, it says the bill closes for everyone. Settings, Privacy, Blocked people: list, Unblock, empty state, error state with a retry.
- **Gaps closed:** the table below.

## Database steps (the final number is given at landing)
Written from main's present rules, next free numbers on main:
1. `20261224090200_pxblock_01_comment_blocks.sql`: comments, and answers to a hidden comment.
2. `20261224090300_pxblock_02_plan_words.sql`: plan chat, and the note and name on a place put forward. The note can no longer be read from the `pitches` table directly.
3. `20261224090400_pxblock_03_notices.sql`: which messages are about a person.
Run them before the API is updated: the API calls the functions in 01 and 03.

## One choice, for Nilay
A plan that is already locked or booked: the blocked person is taken out there too, and the booking still counts them. To change it: `TAKE_OUT_OF_DECIDED_PLANS` in `apps/api/src/modules/plans/take-out.ts`, one line. If you change it, change the words in `apps/mobile/src/features/me/BlockSheet.tsx` too.

## Step 2: every place one person can reach another
"Fixed" means the check was missing and is now there.

| Place | Block applied? |
| --- | --- |
| Plan view: card lines, "Most people" line, "I decide" answers, bill lines of people who left, "Confirmed by" on a booking | Yes, fixed (name left out) |
| Plan view: list of who is in it | Name and photo: yes, on main (the app shows "Friend"). That somebody is in, their answer, votes and role stay: known limit |
| The line that says how a plan was decided: plan view, chat, result page | Yes, fixed in pxblock-fix1 ("The organiser" in place of the name, also for lines written before the block) |
| The payer's M-Pesa number on a bill | Yes, fixed in pxblock-fix1 (sent as empty) |
| Plan chat | Yes, fixed (step 02) |
| Places put forward: note and name | Yes, fixed (step 02); the place itself stays |
| "Ask for another place" | Yes, fixed (no name, no notice) |
| Invitations by name, by link, through a Crew; Crew links | Yes, on main. Fixed: the words for a code, and the link's page, no longer give a block away |
| Requests to join | Yes, fixed (cancelled at the block) |
| "Nudge", "Running late", requests and reminders to pay a bill back | Yes, fixed |
| Parties: guests and host | Yes, on main; answers between the two now go with the block |
| Parties: co-host's updates, co-host's guest list, notice of an answer | Yes, fixed |
| Night: who is here, who is home safe, album | Yes, fixed |
| Night: "home safe" and "ask everyone" notices | Yes, on main |
| Takes and reactions | Yes, on main |
| Comments, answers and the comment count | Yes, fixed (step 01 and the queries) |
| "Popular here", ratings, buzz, trends | Not needed: counts only, no person |
| Place photos | Not needed: public, shown without a name |
| Profile, followers, Seen, feeds, "planned with" | Yes, on main |
| Messages: push, WhatsApp, in-app Activity | Yes, fixed (step 03: queued before the block, and already in Activity) |
| Email | Not needed: none is sent about a person |
| New organiser when one leaves or deletes their account | Yes, fixed: somebody with no block among those who stay comes first; else the people they blocked leave |
| A called-off plan brought back | Yes, fixed (blocked people, and invitations nobody answered, are taken out first) |
| New Crew owner | Yes, fixed, the same way |
| Data download | Not needed: your own rows only |
| Reports and the staff queue | Staff see everything, unchanged |
| Web and guest pages, plan preview | Not needed: signed-out people and guests have no block |

## Step 3: the review's findings
- 5 party updates: fixed, tested both ways.
- 6 names in plans run by others: hidden on main in the list of who is in; in the decision line and on a bill since pxblock-fix1. What stays is below.
- 7 report after blocking: fixed for a comment, a Take and a person. Someone who was blocked gets the same "not found" as for a comment that is gone.
- 8 and 9 refused place reports: settled on main (they have their own route and show the server's words).
- 10 weak tests: the phone tests now check the words shown.
- 11 answer under a hidden comment: fixed in the database and in the count.
- 12 reports from the web: settled on main (`PlaceActions.tsx` sends them).
- 13 your own ID in capitals: fixed.
- 14 "opens soon" words: gone, with a test.

## Known limits
- In a plan or Crew somebody else runs, both stay. Neither sees the other's name or photo there (the app shows "Friend"). Each can still see that somebody is in, their answer, their votes and their role. (Corrected in pxblock-fix1: this file first said that the name still shows.)
- An Activity line already sent keeps the name of somebody who ran the plan then and no longer does. Fixing it needs the organiser's ID stored with each message.
- Something done in the same second as the block (a new plan with an invitation, a follow) can show for about 10 seconds, until the job above takes it away.
- A signed-out person can open a live plan link and join as a guest under any name. We cannot link that guest to a blocked account.
- An unblock brings nothing back: follow or invite again.
- The web app has no block screen. One is needed before the web app opens to the public as a place where people post; not for the phone stores.

## Tests (only the changed files and those beside them; not the full suite)
On a throw-away database with all 169 steps applied in order. Each line is a separate run; some files are in more than one.

```
API, blocking (plsblock, pxblock-places)                 Test Files 2 passed (2)    Tests 63 passed (63)
API, plans: fork, handover, restore, cancel, bills...    Test Files 11 passed (11)  Tests 148 passed (148)
API, Crews, night, album, parties, seats, guests...      Test Files 29 passed (29)  Tests 491 passed (491)
API, Takes                                               Test Files 11 passed (11)  Tests 155 passed (155)
API, worker, link pages, routes                          Test Files 9 passed (9)    Tests 128 passed (128)
API, privacy, timers, pitches, lists, guests             Test Files 24 passed (24)  Tests 378 passed (378)
API, card, coming, people, plans                         Test Files 11 passed (11)  Tests 210 passed (210)
Messages, database tests                                 Test Files 10 passed (10)  Tests 132 passed (132)
Messages, unit tests                                     Test Files 18 passed (18)  Tests 292 passed (292)
Phone: me, takes, place, settings                        Test Files 25 passed (25)  Tests 357 passed (357)
Store listing and age rating                             Test Files 2 passed (2)    Tests 82 passed (82)
pgTAP plsblock_01: 25 ok, 0 not ok; plsblock_02: 15 ok, 0 not ok; 001_coverage: 1937 ok, 0 not ok
pgTAP ps11_guest_pitches: 28 ok; 009_plan_privacy: 15 ok; b30_takes: 52 ok
```
The 378 and 210 runs were before the review fixes. Type checks and lint are clean in `apps/api`, `apps/mobile` and `services/notify`.

**Failing first:** the same tests against main's old code: API 24 failed of 50, messages 6 failed of 6, pgTAP 3 and 4 not ok. The tests added after review round 1 were not run against the old code; the reviewer reproduced most of those faults by hand.

## Done when
- Blocking, unblocking and the list work from the phone's calls to the database: yes, by tests on each side (the phone tests use a stand-in server). Not tried on a real phone.
- Step 2 table with no open "no": yes; what stays visible is under known limits.
- Each finding of step 3 fixed or listed: yes.
- Tests ran, count lines pasted: yes.
- Row 2 of `docs/store/STORE-READINESS.md`: updated. `docs/store/listing.md` F19 and F21 too.

## What is left
- Nilay's choice above.
- A new phone build: older builds say "opens soon".

## Line for STATUS.md
pxblock: block, unblock and the list of blocked people are built (server, phone, messages), three database steps, reviewed; to land before any store release.

## Founder said
Nothing.
