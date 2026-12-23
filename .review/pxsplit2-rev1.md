# pxsplit2: first check

Round: 1
Findings: 5
Blockers: 0
Majors: 2
Minors: 2
Low: 1
Tests: 1 fails on the merge with main, the rest pass

1. [major] apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:307. A guest is told the plan has no organiser when it has one. On an "I decide" plan the organiser can keep their name off the link. The guest page then gets no name, and this line reads "no name" as "no organiser".
   - Run on the database: an "I decide" plan with the name kept off, one member, one guest. The member paid and shared a split with the guest in it, then deleted their account. The organiser is still on the plan.
   - The guest reads: "This plan has no organiser any more, so we can't name who to settle with. Agree it with your group."
   - Main says the right thing: "ask the organiser to start a new one". So this change turns true advice about money into false advice. The hand-over lists only the case of an organiser with no first name, which has the same cause.
   - Smallest fix: the guest's Square up answer says whether the plan has an organiser (`organiser_id is not null`: yes or no, never a name), and both guest pages use that in place of the name. It closes the "no first name" case too. Add a test with the name kept off.
2. [major] apps/api/test/integration/pxbill-square-up.test.ts:127. This test fails once main is merged in: `Tests  1 failed | 7 passed (8)`. It expects the deleted person's line to be gone from the bill. Main (pxleftshare) now keeps that part, without a name. The code is right and the test is out of date. The test is new in this branch, so plain main does not have it.
   - Smallest fix: merge main and expect a third line, `[expect.any(String), 1000, 0]`. Tried: `Tests  8 passed (8)`.
3. [minor] supabase/migrations/20261224020700_pxsplit2_01_deletion_lock_order.sql:15. All due accounts are now locked in one step, outside the part that catches errors. If that step meets another writer that holds two of the same accounts in the other order, nobody is deleted that night. Before, one account failed and the rest went.
   - Run with four due accounts and such a writer. This branch: 0 deleted, `users.deleted: failed: deadlock detected`, 4 still due. The old function: 3 deleted, 1 still due. The next run deleted the rest in both cases.
   - The app has writers like this. `services/notify/src/producers.ts` queues plan reminders for many people in one go, in no fixed order and without skipping accounts due for deletion. The clash itself was made with plain locks, not with that job.
   - The sweep reports it and the next night repairs it. A deletion is due 7 days after the request and the limit is 14, so one lost night breaks no promise.
   - Smallest fix: catch the deadlock around that one step, try up to three times, then go on without the early locks as before. Tried: 4 of 4 deleted in the same clash, and the branch's own lock tests still pass.
4. [minor] packages/contracts/src/split-words.ts:32. With a head count set by hand, the notice does not follow who is picked for the split. Head count 3, two people in and one maybe. The member adds the maybe person, so all three are in the split. The page still says "1 more person isn't in this split. The head count was set to 3 by hand. Take their part off the bill first". Whoever does that collects too little. Web was run; the phone uses the same function.
   - Smallest fix: give the function the people picked for the split, and count those when the head count was set by hand. `handCountLeftOut` in the calculator (apps/web/src/consumer/plan/SquareUp.tsx:58) has the same gap: it counts who starts in the split, not who is in it now (read, not run).
5. [low] apps/api/src/modules/squareup/routes.ts:245. The merge with main has one conflict. Both sides added the same reminder lock, with a different comment. Keep main's two lines.

Verdict: fix needed (findings 1 and 2). Findings 3 and 4 are small and can go in the same fix; they need no new round of their own.

## What was checked

`origin/oracle/pxsplit2` at `acee9e1e7`, on a local merge with `origin/main` at `dfcf13d55` (not pushed).

## "Done when", checked against the code

| Item | Result |
| --- | --- |
| Guests this member cannot see are counted, not named | Yes. On the database, with a plus-one whose name is hidden and a guest whose name is a phone number: "Guest Visible and 2 more people aren't in this split." A member who said maybe: "3 more people". |
| Head count set by hand: the calculator says who is left out | Yes, as the page opens. See finding 4 for what happens after a tap. |
| The organiser paid: the amount may be too high | Yes, web and phone. |
| The organiser who paid deleted the account: says nobody can be named | Yes for members, and for guests when it is true. Finding 1 is the case where it is not. |
| One lock order, neither fails, proved with both at once | Yes for a reminder and a new bill. Finding 3 is a new weak spot in the same step. |
| Web and phone say the same words | Yes: one shared file. |
| Whole cents | Yes. No sum was changed. |
| Each item has a test that failed first | Yes. On main's code the new tests give API 4, web 9 and phone 6 failures, the same as the hand-over says. One of the API four, the reminder, now fails there only because of finding 2: main already has that lock. |
| No existing test weakened | Yes. The changed ones were read one by one. |

## Attacks

- Names: no hidden name and no phone number in the member's plan answer or in the notice, in four plan states.
- Rounding: 30,000 made-up even bills, up to 15 people, all four tips. Every split added up to its total. Taking the missing people's part off first gave each person the right share within 1 shilling.
- Head count changed by hand to 9 and to 2. A count that is too low hides people, as the hand-over says.
- Two bills started at once: one saved, the other refused. Three reminders at once: two sent, one refused.
- The nightly run with a reminder, a confirm, an "I've paid", a post, a new bill and a leave, 14 rounds, 84 calls. This branch: 0 "Busy". The old function: 4 "Busy". All 56 due accounts went in both, and every bill still added up with the deleted people's parts in it.

## With pxleftshare on main

- The two fit together. A deleted member's kept part is not taken for a guest's, so the new line about guests does not show for it.
- The migration uses `private.delete_account` by name, so it runs main's newest version of it. No later file on main replaces `private.delete_due_accounts`. It only has to come after `b08_19`. All 147 migrations ran in order on an empty database.
- The number `20261224020700` is free on main and on every pushed branch today.

## Public repository

No key, real person, real number or test site address in the change. The numbers and names in the tests are made up.

## Tests, on the merge

- API: `pxbill-square-up` `Tests  1 failed | 7 passed (8)` (finding 2)
- API (`ps34-bill-split`, `pxleftshare`, `wiring2`): `Test Files  3 passed (3)` `Tests  44 passed (44)`
- API (`consent-save-race`, `guest-place`, `my-data`, `listings`): `Test Files  4 passed (4)` `Tests  117 passed (117)`
- Web (`night`, `(guest)`, `consumer/plan`): `Test Files  65 passed (65)` `Tests  1194 passed (1194)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  224 passed (224)`
- Contracts, all: `Test Files  26 passed (26)` `Tests  359 passed (359)`
- Database (001, 006, 012, pf37a, pt3a, pxleftshare): `Files=6, Tests=2111` `Result: PASS`
- Type check of contracts, api, web and mobile: exit 0. Lint of the changed folders: exit 0.

Not run: the full suites, the web build and its first-screen size check, a real browser, a real phone.
