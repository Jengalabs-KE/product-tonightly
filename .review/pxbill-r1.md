Round: 1
Findings: 4
Blockers: 0
Majors: 0
Minors: 4
Tests: pass
1. [minor] apps/web/app/(guest)/_components/guest/SquareUp.tsx:73, apps/web/app/(consumer)/night/_night/SquareUpView.tsx:423, apps/mobile/src/features/night/screens/SquareUp.tsx:581 When the organiser paid the bill and then deletes their account, the plan has no organiser any more: nobody takes the role over (tried on the database; when they only leave, someone does). The new words then send guests and members to an organiser who does not exist, and no screen lets anyone put the guests in a new bill. If a member starts a new one, a guest who still owes sees nothing. The missing organiser and the limit are on main too; the new words are what makes it a dead end. Smallest fix: when a closed bill is replaced, offer the guests who are on it. Their ids are already in the answer, and the API already lets any member include them. Then both new lines can go.
2. [minor] apps/api/src/modules/squareup/routes.ts:195 The new lock order holds for one leave or one deletion. The nightly run deletes every due account in one transaction and keeps its locks to the end. If two people from the same split are due on the same night and someone starts that bill at that moment, the two still block each other. Tried with the real nightly function: all accounts were deleted, and the person starting the bill read "Busy. Try again." The database could also pick the deletion, which is then logged and done the next night. Nothing is half done or lost, and main can fail the same way. Smallest fix: try the start once more when the database reports this, or correct the comment, which says it cannot happen.
3. [minor] apps/api/src/modules/squareup/routes.ts:283 Older than this work, same on main: sending a reminder locks the bill first and the account after; a deletion does the opposite. A reminder to someone whose account is being deleted at that moment gets "Busy. Try again." The deletion went through. Smallest fix: lock that person's account row, `for key share`, before the bill.
4. [minor, settle before landing] supabase/migrations/20261223130000_pxbill_01_old_square_ups.sql Two other pushed branches now use the number `20261223130000`: `20261223130000_optout_p1_01_link_rule.sql` and `20261223130000_pxrep_01_reports.sql`. Main has none of the three yet, so the first to land is fine and the next one stops the database update, because each number can be used once. Smallest fix: give each its own number at landing. For this one, change the file name and the path in `apps/api/test/integration/pxbill-square-up.test.ts:83`.
Verdict: ready to land once the migration number is settled. All six findings are closed with a test. No amount owed and no pay-to number was lost or shown to the wrong person.

## What was reviewed

The pxbill build branch at `ba6dd5b57`, on a local merge with `origin/main` at `bb73ac4fc` (not pushed). The merge had no conflict.

## Findings 1 to 6 of `.review/pf37a-c1.md`

"Failed on main's code" means the test was run here with main's version of the file and failed.

| Finding | Closed | Test |
| --- | --- | --- |
| 1. Payer's ID on a closed bill | Yes. The payer's line has an all-zero ID, also for a payer who comes back. The saved split of old rows is blanked. | `wiring2`, `pxbill-square-up`. `wiring2` failed on main's code. |
| 2. Lock order | Yes, for one leave or one deletion. See findings 2 and 3 above for what is left. | `pxbill-square-up`, three cases. All three failed on main's code. |
| 3. Words for a payer who comes back | Yes, on web, phone and the guest page. The old words are gone from every screen. | Web, guest and phone tests. |
| 4. Guests by link | Yes, as asked. See finding 1 above for the case with no organiser. | Web, guest and phone tests, for the organiser and for another member. |
| 5. Old bills nobody owes on | Yes: settled, and the number is cleared. | `pxbill-square-up` runs the migration file. |
| 6. "Photo 2 waited too long" | Yes. No number in the words; the right photo is marked and left out of the next post. | API, web and phone. On the phone the whole form is tested, with a failed photo before the cleared one. |

## Lock orders

- The other side first (their lock is held, then the bill is started): the build's own three cases pass.
- The bill first (its locks are held, then the real leave route or the real deletion runs): both waited, then went through.
- All at once: 72 made-up runs of starting, leaving and deleting, two or three together, with different gaps. No "Busy" answer. No open bill without its payer, and no number on a closed or settled one. The start won in 38 runs.
- The order suggested in the earlier review (plan first, accounts after) was tried in place of the build's: one of the three cases fails. The build was right to put the accounts first.

## Amounts owed and pay-to numbers

- Migration on ten made-up kinds of bill, before and after. No amount and no paid state changed on any of them.
  - Still owed or waiting, by a member or by a guest: open, number kept.
  - Nobody owes, only the payer in it, or no parts at all: settled, number cleared.
  - Payer gone: still closed, only the ID blanked.
  - Dropped by hand, or settled: unchanged.
  - Running the file twice changes nothing more.
- Closed bill: total, parts and who has paid are still there for members and for guests with a part. No number and no payer ID in either answer. A guest with no part sees nothing.
- A payer who comes back gets no control over the closed bill and does not see their old number.
- Known limit, agreed: a settled bill whose payer later leaves, but keeps their account, still carries their ID. It has no number.

## Landing

- Database and API can go out in either order. The migration changes rows only, no table or function.
- First screen: the plan page is at 300.0 KB, right on the limit. It is the same on main, so not from this work, but the next addition to that page will fail the check.

## Tests

- Database, all files: `Files=66, Tests=5432` `Result: PASS`
- API (`wiring2`, `pxbill-square-up`, `ps34-bill-split`): `Test Files  3 passed (3)` `Tests  39 passed (39)`
- API takes (`photos`, `takes`, `photo-consent`): `Test Files  3 passed (3)` `Tests  46 passed (46)`
- API (`plans-fork`, `plans-handover`, `plans-guests`, `member-gone-pitches`, `privacy`, `route-table`): `Test Files  6 passed (6)` `Tests  101 passed (101)`
- API (`plans-i-decide`, `ps34-group-flow`, `worker`): `Test Files  4 passed (4)` `Tests  56 passed (56)`
- Contracts, all: `Test Files  25 passed (25)` `Tests  346 passed (346)`
- Web (`night`, `takes`, `(guest)`, `consumer/plan`): `Test Files  53 passed (53)` `Tests  1003 passed (1003)`
- Phone (`features/night`, `features/takes`, `features/me`): `Test Files  18 passed (18)` `Tests  381 passed (381)`
- Same API tests with main's code put back: `Tests  4 failed | 26 passed (30)`, as they should
- Typecheck: contracts, api, web and mobile exit 0
- Lint: clean on the changed files
- First screen: `61 measured, 0 over 300.0 KB`

Not run: the rest of the API, web and phone suites, a real browser or phone, and real file storage. The web, phone and takes tests were not run against main's code. The clash in finding 4 was read from the branches, not run. On web, the marking of a cleared photo is tested without the click through the form.
