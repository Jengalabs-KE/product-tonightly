# pxleftshare-chk2: second review (money and deletion)

Round: 2
Blockers: 0
Majors: 0
Minors: 4
Tests: fail (2 tests; the same 2 fail on `main` alone, so not from this branch; everything else passes)

Checked: `claude/pxleftshare-fix1-fx4r75` at `4ccc19727`, merged locally (not pushed) with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. No conflict. Main had not moved at the end of the review.
Reviewer: a session that did not write this code. Made-up data only. Nothing was fixed.
"Tried" means a throwaway test on this code, not kept in the repo.

## In short

The major from round 1 is fixed. So are its three minors. The money adds up in every case tried, and nothing else broke. On the normal routes no name of a deleted person is left. Three routes still leave one: a name the organiser typed (finding 1) and two rare ones (finding 2). On `main` the name always stays, so none of them is worse.

**One decision for Nilay (finding 1):** should a name the organiser typed also go when that friend deletes their account? If "no name anywhere" is meant without exception, treat finding 1 as a major and fix it before landing.

## Findings

1. [minor, already on `main`, needs a decision] `apps/api/src/modules/plans/guest-place.ts:65` (`moveGuestPlace`: a name the organiser added never moves). **A friend who joined with a name the organiser typed, then made an account, leaves that name in the bill after deleting the account.**
   - Tried: "Typedname" is in a posted split, that person then joins with an account named "Accname", and the account is deleted. "Accname" is gone everywhere. "Typedname KSh 2,000" stays in the chat, on the bill's part and on the organiser's guest list.
   - Why minor: it follows a written rule. `docs/product/12` says a name the organiser typed stays the organiser's, with its part of the bill, when a guest deletes their data. Nothing stored links it to the account.
   - But the new sentence on the delete page ("without your name") and row 21 of `docs/legal/19-tester-privacy-check.md` ("or had as a guest") are not true for this case. The hand-over does not list it either.
   - Smallest fix: if the rule stays, say it in row 21 and in the known limits. If not, mark the part with `member_id` when that person joins with an account. The deletion then handles the bill and the message; the name on the guest list needs its own step.

2. [minor] `supabase/migrations/20261224020400_pxleftshare_01_parts_stay.sql` (`name_bill_part` and `keep_parts_of_bills`). **Two rare cases leave the name in the bill message.** Both were tried.
   - *The payer's page is older than the rename.* The page loads with "Oldname", the friend becomes "Newname", then the payer shares the split. The message says "Oldname", but the part only knows "Newname". After deletion "Oldname KSh 2,000" stays.
   - *In the bill twice, and somebody else once had one of the names.* The person is there as a member and as guest "Brio". Another member with the same amount was "Brio" when the bill was made and was posted as "Tomas". The member name goes; "Brio" stays. The second look runs only when the first one changed nothing.
   - Smallest fix: for the first, let the API write the names in the bill message, or add the names it was posted with to the parts. For the second, make the second look per part, not per message. Add both to the tests, or to the known limits.

3. [minor] the same migration, line 146 (the second look in `keep_parts_of_bills`). **A person who is still there can lose their name in the message.** Two members have the same name and the same amount. One has paid, so a later post lists only the other. The one who paid deletes their account, and the other one's entry becomes "Someone who left KSh 2,000".
   - Tried. The bill itself is right: names, amounts and states. Only the chat text is wrong, and only when the message was posted after a payment.
   - The hand-over's limit about equal names is a different case (both are in the message).
   - Smallest fix: run the second look only when the number of entries that read the same is higher than the number of other people posted under that name today.

4. [minor, already on `main`] `apps/api/src/modules/plans/guest-place.ts:115` (`moveBillShares`). **An old guest ID stays in the saved split** (`square_ups.draft`) when the person was in the bill twice. The guest's ID is only replaced when the part moves, not when it is marked with `member_id`.
   - Tried. It is a random ID that no other row has, with no name. But the documents say "no name or ID".
   - Smallest fix: replace the guest's ID with the member's in the saved split in both cases. The deletion then clears it.

## Round 1, checked again

| Finding | Now |
| --- | --- |
| Major: guest name stays after making an account | Fixed. Tried through the real API: guest to new account, guest to a member already in the bill, renames after posting, and "Start over" with two messages. All names go. |
| Minor: payer told to ask for money already sent | Fixed on web and phone, for one part, several parts, and both kinds together (read, and its tests pass). |
| Minor: delete page does not say the part stays | Fixed on web, phone (both pages) and in both documents. See finding 1 for the exception. |
| Minor: a reminder at the same moment stops the deletion | Fixed. 70 rounds with a reminder, a payment and a rename at about the same moment: 70 deletions done, none refused. |

## Checked, no finding

- **Adding up.** 40 random bills with members and guests, then claims, payments and deletions in random order, the payer too. After each deletion the parts summed to the bill, and every part kept its amount and state.
- **Names, everywhere.** After two deletions, every text, ID and JSON column of every schema was searched for six names and four IDs. No name was left. IDs left: the deletion request, the audit line, the file queue and the deletion list from pt3a, all there on purpose, and finding 4.
- **Left the plan first, deleted later.** The part stays and the name goes.
- **Who can read the kept names.** Only the server. The apps are refused the column, and the API does not send it. The person's own data download shows them, which is right.
- **With today's `main`.** pt3a's deletion list and pu2's steps do not touch the same functions. The deletion is still noted in the list.
- **Order of the database steps.** `20261224020400` is older than two steps already on `main`. Applied late, on a database that had both, it ran without an error. The result has the same structure as a fresh build, and old parts got today's name. The landing session still needs the out-of-order option or a new number.
- **Older phone apps** get no new required field.

## Tests

On the merged result, on local databases built from all 146 migrations.

| What | Result |
| --- | --- |
| Database (pgTAP), all | `Files=72, Tests=5718` `Result: PASS` |
| Contracts, all | `Test Files  26 passed (26)` `Tests  357 passed (357)` |
| API, all, part 1 of 3 | `Test Files  50 passed (50)` `Tests  616 passed \| 1 expected fail (617)` |
| API, all, part 2 of 3 | `Test Files  1 failed \| 48 passed (49)` `Tests  1 failed \| 625 passed \| 9 expected fail (635)` |
| API, all, part 3 of 3 | `Test Files  49 passed (49)` `Tests  666 passed (666)` |
| API module: whatsapp | `Test Files  10 passed (10)` `Tests  82 passed (82)` |
| API module: whatsapp, offline | `Test Files  3 passed \| 1 skipped (4)` `Tests  20 passed \| 9 skipped (29)` |
| API module: takes | `Test Files  11 passed (11)` `Tests  143 passed (143)` |
| API module: ask | `Test Files  16 passed (16)` `Tests  124 passed (124)` |
| API module: seen | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| API module: consents | `Test Files  1 passed (1)` `Tests  31 passed (31)` |
| API module: advisory | `Test Files  3 passed (3)` `Tests  39 passed (39)` |
| API module: editorial | `Test Files  1 passed (1)` `Tests  6 passed (6)` |
| API module: freshness | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| Web, all, part 1 of 2 | `Test Files  80 passed (80)` `Tests  1256 passed (1256)` |
| Web, all, part 2 of 2 | `Test Files  79 passed (79)` `Tests  1242 passed (1242)` |
| Web first-screen check | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.` |
| Phone, all, part 1 of 3 | `Test Files  45 passed (45)` `Tests  576 passed (576)` |
| Phone, all, part 2 of 3 | `Test Files  1 failed \| 44 passed (45)` `Tests  1 failed \| 736 passed (737)` |
| Phone, all, part 3 of 3 | `Test Files  45 passed (45)` `Tests  801 passed \| 2 skipped (803)` |
| Phone against the real API | `Test Files  2 passed (2)` `Tests  5 passed (5)` |
| Type checks: contracts, api, web, mobile | exit 0 |
| Lint: contracts in full; the changed files of api, web and mobile | exit 0 |

**The two that fail, both also on `main` alone at `f58ce8595`:**
- API: `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".
- Phone: `src/ui/__tests__/screens.test.tsx`, "Ask (answer): a snapshot in each theme, and the two differ".

Round 1 found the same two. They need their own fix. This review ran at about 22:00 in Nairobi.

**How it was run:** the API, web and phone suites in parts, each API part on its own new database, with the packages' own settings.

**Not done:** the screens were not looked at in a browser or on a phone. Lint was not run on unchanged files. `services/payments` is not changed, and its own tests were not run.
