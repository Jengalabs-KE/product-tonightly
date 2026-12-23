# pxleftshare: a deleted account leaves its part in the bill

Status: finished
Model and effort: opus, medium
Branch: `claude/pxleftshare-bill-split-6nl8bs`, from `origin/main` at `40d5c1d1a`.
Note for the merge: the branch name breaks decision 146. This session was assigned it and may push nowhere else; rename it on landing.

## What changed for people

- Someone who owes part of a bill deletes their account and the nightly job runs. Their part now stays: "Someone who left", with the amount and whether it was paid. A KSh 9,000 bill by five still reads "split evenly by 5".
- The person who paid sees a note above the list, on web and phone: "Someone in this split deleted their account. Their KSh 1,800 is still in the bill. Ask them for it yourself, or let them off." They can confirm the part, take it as cash or let it off. There is no reminder button for it, and the API refuses one.
- Guests on the plan link see the same line.
- The bill no longer settles by itself when the last person who owes deletes their account. It stays open until the payer closes that part.
- If the person who paid deletes their account, their own line stays too ("A former member", "Paid the bill"), so the parts still add up.

## What is kept, and what is not

The kept row has the amount, the state, how it was paid, the number of reminders and the dates. It has no name and no ID; the database refuses a name on it. The ID also leaves the saved split. The first name leaves the bill message in the plan chat ("Brian KSh 1,800" becomes "Someone who left KSh 1,800").

## Where

- `supabase/migrations/20261224020400_pxleftshare_01_parts_stay.sql`: two columns on `square_up_guest_shares`, `private.keep_parts_of_bills`, a trigger on `users` for accounts removed any other way, and `private.delete_account` replaced (as in pf37a, one step added, two taken out).
- `apps/api/src/modules/squareup/routes.ts`, `packages/contracts/src/night.ts`: a new optional `left` on each line. Older phone apps ignore it and show "Friend" with the amount.
- Web `night/_night/`, web `(guest)`, phone `features/night`: the line and the note.
- `docs/legal/19-tester-privacy-check.md` row 21 and the privacy module's README.

## Tests run

Only the changed files' tests, those beside them, and the checks the brief names. The brief's task line asks for all tests of each changed package; its test rule says not to run full suites even then, so the api, web, mobile and database suites were not run in full.

- Database, 7 files (pxleftshare, pf37a, pfgdel, 001, 003, 006, 012): `Files=7, Tests=2199` `Result: PASS`
- API, new test through the real nightly job, with pxbill, ps34-bill-split, wiring2: `Test Files  4 passed (4)` `Tests  43 passed (43)`
- API privacy, worker, guests (my-data, guest-place), route-table: `Test Files  5 passed (5)` `Tests  112 passed (112)`
- API WhatsApp: `Test Files  10 passed (10)` `Tests  82 passed (82)`
- API WhatsApp, offline: `Test Files  3 passed | 1 skipped (4)` `Tests  20 passed | 9 skipped (29)`
- Contracts, all: `Test Files  26 passed (26)` `Tests  357 passed (357)`
- Web (`night`, `(guest)`, `consumer/plan`): `Test Files  61 passed (61)` `Tests  1105 passed (1105)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  218 passed (218)`
- Type checks: contracts, api, web, mobile exit 0. Lint on the changed areas: exit 0.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.`

Three older checks were changed because they expected the old behaviour: two in `wiring2.test.ts` (the payer's line vanished) and one in `pf37a_account_deletion_test.sql` (the bill settled when the last person who owed went).

## Done when

- Keep the part, shown as someone who left with the amount, on web and phone: done.
- None of the deleted person's personal data kept: done for the bill, its parts, the saved split and the bill message, except the two chat cases under known limits.
- Tested through the real nightly deletion job: done. `apps/api/test/integration/pxleftshare.test.ts` asks for deletion in the API, moves the date, and lets the worker run `system.retention_sweep` from its schedule.
- Database step numbered 20261224020400: done.
- All tests of each changed package: not done in full, see above. For the merge session.
- API WhatsApp tests, type checks, first-screen check: done, all pass.

## Known limits

- The payer is told on the Square up screen, not by a notification.
- The bill message is matched on the person's first name today. If they changed it after the message was posted, the old name stays there. So does a name in words other people typed themselves.
- Parts that vanished before this lands are not brought back: whether those people had paid is not known any more.
- A guest without an account who deletes their data (pfgdel) still takes their part out of the bill. It is the same harm, but that was decided and tested on its own and the brief is about accounts, so it is unchanged.
- `/me` has 0.2 KB left under the first-screen limit. This work does not touch that page. The next change to it may go over.
- The screens were checked by tests, not by eye in a browser or on a phone.

## What is left

- Merge session: full suites on the merged result.
- For Nilay: should a guest's part stay in the bill too when they delete their data?
- `STATUS.md` is not touched, to avoid a clash; the landing session adds the line.
