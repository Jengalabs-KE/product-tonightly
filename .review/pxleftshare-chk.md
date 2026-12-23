# pxleftshare-chk: first review (money and deletion)

Round: 1
Blockers: 0
Majors: 1
Minors: 3
Tests: fail (2 tests; the same 2 fail on `main` alone, so not from this branch; everything else passes)

Checked: `claude/pxleftshare-bill-split-6nl8bs` at `59b846efb`, merged locally (not pushed) with `origin/main` at `1a34c5bd438a3c882160a0659b633ad677c3f336`. No conflict.
Main moved during the review, from `40d5c1d1a` (where the branch started). Only web files, notes and `STATUS.md` changed, so the web tests and all type checks were run again on the new merge. The database, API, contracts and phone files are the same in both merges; their results are from the first one.
Reviewer: a session that did not write this code. Made-up data only. Nothing was fixed.
"Tried" means a throwaway test on this code, not kept in the repo.

## In short

The money part is right. The part stays with its amount and its state, the parts add up to the bill in every case tried, and the bill no longer settles by itself. No name and no ID is left in the bill, its parts or the saved split. One gap is left in the plan chat: a name can stay there in a case the hand-over does not list (finding 1). It is not worse than `main`, where the name always stays.

## Findings

1. [major] `supabase/migrations/20261224020400_pxleftshare_01_parts_stay.sql:44` (the name is read from `users.first_name`), with `apps/api/src/modules/plans/guest-place.ts:113` (`moveBillShares`). **A friend who joined by the link, then made an account, leaves their name in the bill message after deleting it.** The step looks for the account's first name of today. The message has the name they typed as a guest. When the two differ, nothing is replaced, and the first name and amount stay in the chat until the plan is deleted.
   - Tried on the real API: a guest "Bri" is in a posted split, joins with an account named "Brenda" and says the guest place is theirs, then the account is deleted. The bill shows "Someone who left". The chat still says "Bri KSh 2,000".
   - Why major: the brief asks for none of their personal data, and this is the normal way from guest to member, not a rename. The hand-over and row 21 of `docs/legal/19-tester-privacy-check.md` name only the rename case. That case was tried too and does leave the old name ("Sal", later "Sally").
   - `main` has the same leftover, so landing this makes nothing worse.
   - Smallest fix: when the guest's part moves to the account, change the name in the bill message to the account's first name, with `private.square_up_text`, which already takes a new name. For renames too: keep the name used in the split on the member's part, as guests' parts already do, and match on that. Add both cases to `apps/api/test/integration/pxleftshare.test.ts`, and correct row 21.

2. [minor] `apps/web/app/(consumer)/night/_night/split.ts:186` and `apps/mobile/src/features/night/logic/split.ts:211` (`leftNote`). **The payer is told to ask for money the person said they had sent.** The note counts a part marked as paid the same as one still owed. With one part of KSh 1,800 marked paid it reads "Ask them for it yourself, or let them off", while the line below says they paid and waits for the payer to confirm.
   - Smallest fix: for a part marked paid, say "They said they paid KSh 1,800. Check if it arrived, then confirm it or let them off." Test one part of each kind, and both together.

3. [minor] `apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx:17` and `apps/mobile/src/features/settings/Data.tsx:131` and `:149`. **The delete page does not say that the part of a bill stays.** It lists what goes and then says "We keep only what the law needs". From this change on, an amount stays too, and in a small plan friends can work out whose it was. The privacy notice (`docs/legal/01-privacy-notice.md`, section 8) and `docs/product/12-privacy-safety-compliance.md` do not say it either.
   - Smallest fix: one sentence on both pages: "Your part of a shared bill stays for the others, without your name." Add it to `delete-scope.test.tsx` and to the two documents. The notice is a draft for the advocate.

4. [minor, already on `main`] `supabase/migrations/20261224020400_pxleftshare_01_parts_stay.sql:37` with `apps/api/src/modules/squareup/routes.ts:290` (`squareUpShare`, a reminder). **A reminder sent at the same moment as the deletion can stop that night's deletion.** The deletion holds the account and waits for the bill; the reminder holds the bill and waits for the account. The database ends one of them.
   - Tried with 24 pairs at the same moment: the deletion was refused twice on this branch and twice on `main`. The bill was whole each time. The nightly job logs the failure and tries again the next night, still inside the 14 days.
   - Smallest fix: in `squareUpShare`, lock the account of the person being reminded before the bill, the order `createSquareUp` already uses.

## Checked, no finding

- **Adding up.** Even splits with members and a guest; one, two and all people gone; the payer gone; the payer out of the plan first and deleted later. The sum of the parts was the bill each time.
- **State kept.** Owed, said paid (M-Pesa or cash), confirmed. A payment confirmed at the same moment as the deletion is either kept or refused with a message, never lost.
- **Who can act.** Only the payer can confirm a kept part, take it as cash or let it off. A reminder is refused. The kept line of the payer cannot be changed.
- **What is stored.** After three deletions, every text, ID and JSON column in the public and private schemas was searched for the three IDs. Left: the audit line of the deletion and the queue that removes the person's files. Both were there before. The database refuses a name or guest ID on a kept part.
- **Accounts removed any other way** keep their parts too, through the trigger on `users`.
- **`private.delete_account`** was compared line by line with the version in pf37a: one step added, two taken out, nothing else. No later step on `main` changes it. The two steps waiting on other branches that were read (`20261224020300`, `20261224020600`) do not replace it either.
- **Rights.** The two new functions cannot be run by the apps or by the API's service role.
- **After the plan is deleted** the amounts stay for the 24 months of the bill, with no names.
- **Older phone apps** get no new required field. They show "Friend" with the amount.

## Tests

On the merged result, on a local database built from all 144 migrations.

| What | Result |
| --- | --- |
| Database (pgTAP), all | `Files=71, Tests=5680` `Result: PASS` |
| Contracts, all | `Test Files  26 passed (26)` `Tests  357 passed (357)` |
| API, all, part 1 of 3 | `Test Files  49 passed (49)` `Tests  614 passed \| 1 expected fail (615)` |
| API, all, part 2 of 3 | `Test Files  1 failed \| 48 passed (49)` `Tests  1 failed \| 623 passed \| 9 expected fail (633)` |
| API, all, part 3 of 3 | `Test Files  48 passed (48)` `Tests  652 passed (652)` |
| API module: takes | `Test Files  11 passed (11)` `Tests  143 passed (143)` |
| API module: ask | `Test Files  15 passed (15)` `Tests  118 passed (118)` |
| API module: seen | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| API module: whatsapp | `Test Files  10 passed (10)` `Tests  82 passed (82)` |
| API module: whatsapp, offline | `Test Files  3 passed \| 1 skipped (4)` `Tests  20 passed \| 9 skipped (29)` |
| API module: consents | `Test Files  1 passed (1)` `Tests  31 passed (31)` |
| API module: advisory | `Test Files  3 passed (3)` `Tests  39 passed (39)` |
| API module: editorial | `Test Files  1 passed (1)` `Tests  6 passed (6)` |
| API module: freshness | `Test Files  2 passed (2)` `Tests  20 passed (20)` |
| Web, all, on the new merge | `Test Files  159 passed (159)` `Tests  2498 passed (2498)` |
| Web first-screen check, on the new merge | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.` |
| Phone, all, part 1 of 3 | `Test Files  45 passed (45)` `Tests  579 passed (579)` |
| Phone, all, part 2 of 3 | `Test Files  1 failed \| 43 passed (44)` `Tests  1 failed \| 723 passed (724)` |
| Phone, all, part 3 of 3 | `Test Files  44 passed (44)` `Tests  794 passed \| 2 skipped (796)` |
| Phone against the real API | `Test Files  2 passed (2)` `Tests  5 passed (5)` |
| Payments (the bill's rules) and fixtures, not changed | `Tests  191 passed (191)` and `Tests  37 passed (37)` |
| Type checks: contracts, api, web, mobile, on the new merge | exit 0 |
| Lint: contracts, api, web, mobile | exit 0 |

**The two that fail, both also on `main` alone at `1a34c5bd4`, every time they were run:**
- API: `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".
- Phone: `src/ui/__tests__/screens.test.tsx`, "Ask (answer): a snapshot in each theme, and the two differ". The picture has a "Book" button the saved one does not.

They ran at about 21:00 in Nairobi. Both look as if they depend on the time of day; that was not proven. They need their own fix.

**Unsteady, on a busy machine:** one web test failed in each of two part runs while other suites were running: `test/ask-signed-in.test.tsx` once and `src/consumer/test/age-declared.test.tsx` once. One other API test in `plans-late-close.test.ts` ("the organiser saves a setting before the worker's next look") failed once, then passed 5 of 5. All of them passed in the full runs above. None is about bills.

**How it was run:** the API and phone suites were split in three parts, each API part on its own new database, with the packages' own settings. `turbo` cannot start here, so the same package scripts were run with `pnpm`.

**Not done:** the screens were not looked at in a browser or on a phone.
