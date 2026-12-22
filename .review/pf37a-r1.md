Round: 1
Findings: 7
Blockers: 0
Majors: 1
1. [major] supabase/migrations/20261223100000_pf37a_01_account_deletion.sql:22, apps/api/src/modules/squareup/routes.ts:102 An unfinished bill disappears for everyone when its payer deletes their account or leaves the Plan. The Square up is set to `cancelled`, and every read skips cancelled ones, so members and guests get "no Square up" and see the empty calculator (guests see nothing). The brief says everyone else keeps reading the bill. Payments the payer had already confirmed are out of sight too, and a new Square up asks those people again as "owed". For a payer who leaves, this is a step back: on main the others still read the bill. A settled bill is fine. Smallest fix (not tried): when a Plan has no live Square up, let `getSquareUp` and `getGuestSquareUp` return the newest cancelled one whose payer is gone (no payer, or no longer in the Plan), with no number and an extra optional field such as `payerGone: true`; web and phone show it read-only with "Start a new one". The start route already allows that. Dropping a Square up by hand must stay hidden, as today.
2. [minor] supabase/migrations/20261223100000_pf37a_01_account_deletion.sql:41 The clean-up hangs on `delete_account` and on the member row. If an account is removed another way (the Auth admin tools, which b32 plans for), an open Square up keeps its number, stays open and has no payer. No product route does this. Smallest fix: a trigger on `square_ups` that cancels and clears the number when `created_by` becomes null.
3. [minor] supabase/migrations/20261223100000_pf37a_01_account_deletion.sql:36 When a Plan itself is deleted (12-month retention), an open Square up in it keeps the number until the payer's account goes or the row is 24 months old. Same on main; the new trigger skips this case on purpose. Smallest fix: let the existing trigger `square_ups_forget_guest_names` (20261212240200, line 34) also cancel the Square up and clear the number, and clean old rows once.
4. [minor] supabase/migrations/20261223100000_pf37a_01_account_deletion.sql:127 Same on main: when the last person who still owes deletes their account, their share goes but nothing settles the Square up. It stays open with the number shown, and the payer can neither finish it nor start over. Smallest fix: after the user row is deleted, settle the open Square ups they had a share in when no share is owed or waiting, counting guest shares too, and clear the number.
5. [minor] apps/api/src/worker/handlers.ts:84, apps/api/src/modules/takes/takes.ts:287 and :354 A review form left open for more than two days loses its uploaded photos to the nightly clean-up. Posting still works, because the route checks only the shape of the path, so the review shows a missing photo and nobody is told. Found by reading, not run. Smallest fix: refuse a photo path whose file was already cleared, with "Add this photo again".
6. [minor] apps/web/src/consumer/plan/PlanHome.tsx:181, apps/mobile/src/features/plan/ui/parts.tsx:169 "Leave this plan?" does not tell the payer that leaving closes the bill, and the others are not told either. Smallest fix: one more sentence in both sheets when the person has an open Square up.
7. [minor] apps/web/app/(consumer)/night/_night/SquareUpPage.tsx:93 and the same step on the phone. The app posts the number in the plan chat. Deleting the account removes that message. Leaving the Plan does not, so the number and "tap I've paid" stay in the chat for a Square up that is gone. Same on main for settled ones. Smallest fix: post the split without the number and link to the Square up, or say in the leave sheet that chat messages stay.
Tests: pass
Verdict: not ready to land. One major: the unfinished bill must stay readable. The deletion itself is sound: nothing of the person is left behind, and nothing of anyone else is touched.

## What was reviewed

`origin/claude/tonightly-guest-deletion-k7mpwp` at `a295c9743`, on a local merge with `origin/main` (not pushed). Main moved during the review. Everything was run on `e63183157` first, then again on `d77526244`. The counts below are from `d77526244`.

If "keep reading the bill" was meant for settled bills only, finding 1 becomes a wording question for Nilay and no major is left.

## What was checked

| Check | Result |
| --- | --- |
| Rows left behind | Made-up account that was payer, debtor and former payer, with a chat post and an upload. After deletion, all 294 tables were searched for the ID and the number. The number is nowhere. The ID is only in the audit log and in the file queue (cleared after 30 days), both by design. |
| Someone else's Square up | Not touched. Only Square ups the person was the payer of are cancelled; for a leaver, only the one in that Plan. In other people's splits only the person's ID is blanked. |
| Photos of kept reviews | Stay, also on a review staff had removed. |
| Upload still in progress | Kept until its link has run out (2 hours 5 minutes), then deleted. A photo posted at the same moment as the nightly clean-up is kept. |
| Starting a Square up while leaving or deleting | Ends clean: refused, or cancelled with no number. |
| Migration on existing rows | Run on a database at main's schema with six made-up Square ups, rolled back after. Open ones with no payer, or whose payer had left, were cancelled and cleared. Live and settled ones were unchanged. An odd value in a saved split did not break it. |
| Migration number | `20261223100000` is on no other branch and is higher than every migration on main. |
| No payer: web and phone | Both say "A former member". |
| No payer: guest pages and messages | The guest answer never carries the payer's ID. Reminder and share texts handle the missing payer. |
| Old clients | Released builds do not check answers against the contract, so an old phone opens the bill and says "The organiser". Only development builds refuse it. The hand-over's limit on installed phones is stricter than the code. |

## Merge

- No conflict with `origin/main` at `d77526244`, and none with the open branches pf18-fix1, pf20-fix3, pl2-pu2-fix2, the booking migrations or the sign-in limits.
- pf20-fix3 also edits `apps/api/src/worker/handlers.ts`, in another place. Keep both changes.
- `private.delete_account` and `private.storage_deletions_due` are replaced whole. No other open branch replaces them. If one does later, the later migration must carry both sets of steps.
- Open branches hold lower migration numbers (`20261222170000` to `20261222200100`). If this lands first, they are applied out of order on a database that already has this one. They touch different things, so either order works.
- The database change goes out before the API: the nightly job calls a function this migration adds.

## Tests

- Database, all files: `Files=64, Tests=5362` `Result: PASS`
- API, contract (`wiring2`, `album`, `privacy`, `listings`): `Test Files  4 passed (4)` `Tests  75 passed (75)`
- API (`worker`, `ps34-bill-split`, `save-things`, `place-photos`, `route-table`): `Test Files  5 passed (5)` `Tests  46 passed (46)`
- API (`parties`, `guests`, `privacy`): `Test Files  10 passed (10)` `Tests  107 passed (107)`
- API takes (`photo-consent`, `takes`, `moderation`, `photos`): `Test Files  4 passed (4)` `Tests  86 passed (86)`
- API whatsapp (`review-fixes`): `Test Files  1 passed (1)` `Tests  18 passed (18)`
- Contracts, all: `Test Files  22 passed (22)` `Tests  315 passed (315)`
- Web (`night`, `(guest)`): `Test Files  30 passed (30)` `Tests  372 passed (372)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  167 passed (167)`
- Typecheck: contracts, api, web and mobile exit 0
- First screen: `58 measured, 0 over 300.0 KB; biggest /plans/[id] at 286.4 KB`

Not run: lint, the rest of the API, web and phone suites, a real phone, and real file storage (tests use a stand-in).
