# pf37a: account deletion completeness

Status: finished
Model: opus, effort: medium
Branch: `claude/tonightly-guest-deletion-k7mpwp`, from `origin/main` at 76cfb9e5c. Not reviewed yet.

## What changed

Migration `20261223100000_pf37a_01_account_deletion.sql`:

- Account deletion now also cancels the person's open Square ups and removes their pay-to number. It removes their ID from the saved split of every Square up they were in. Settled Square ups stay, with no payer named.
- When a payer leaves a Plan (leaves, is removed, or moves to another Plan), their open Square up there is cancelled and the number is cleared. Someone else can then start one.
- Existing Square ups whose payer has no account, or is no longer in the Plan, are cleaned the same way by the migration.
- Account deletion now also removes Take photos the person uploaded but never posted. With "keep my reviews", posted photos stay.
- The nightly sweep now also clears unposted Take photos older than two days, for everyone.
- A queued file can carry a "not before" time. A new upload waits until its upload link has run out (about two hours), then it is deleted.

API, contracts, web and phone:

- `collectorId` can be null in the contract. The API sends null for a settled Square up whose payer deleted their account. Web and phone then say "A former member".
- Starting a Square up holds the member rows of the split, so nobody in it can leave halfway through.
- The nightly job reports how many unposted photos it queued (`unpostedUploads`).

## Tests run

Only the changed files' tests and those beside them. The full suite was not run.

- Database, 13 files (pf37a, 001, 003, 006, 009, 012, b30, ps204, pt41, crewlink_02, g2_review_fixes, pt36_pt39, pf23): `Files=13, Tests=2323` `Result: PASS`
- API (`wiring2`, `worker`, `ps34-bill-split`): `Test Files  3 passed (3)` `Tests  48 passed (48)`
- API (`album`, `save-things`, `member-gone-pitches`, `parties`): `Test Files  6 passed (6)` `Tests  78 passed (78)`
- API takes (`photo-consent`, `moderation`): `Test Files  2 passed (2)` `Tests  49 passed (49)`
- API whatsapp (`review-fixes`): `Test Files  1 passed (1)` `Tests  18 passed (18)`
- Contracts (`contracts`, `data-rules`, `night-ask`): `Test Files  3 passed (3)` `Tests  66 passed (66)`
- Web (`night`): `Test Files  4 passed (4)` `Tests  99 passed (99)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  167 passed (167)`
- Typecheck: contracts, api, web and mobile pass. Lint passes on the changed folders.
- First screen: `58 measured, 0 over 300.0 KB; biggest /plans/[id]/booking at 299.3 KB`
- The clean-up of existing rows was run by hand on made-up rows in a rolled-back transaction, and gave the expected result. It has no test file.

## Done when

- After deletion no pay-to number is left: yes (database and API tests).
- After deletion no unposted file is left: yes for Take photos, once the file queue has run. A photo uploaded in the last two hours goes when its link runs out.
- The others can read the plan's Square up and start a new one: yes, after a deletion (open and settled) and after the payer leaves.
- Tests for each, including keep-my-reviews: yes.

## Known limits

- The unposted-photo step covers Take photos only, as briefed. Profile photos go with the account's folder, as before.
- It covers accounts deleted from this migration on.
- Installed phone builds need this change to read a settled Square up with no payer.
- The booking page has under 1 KB left before the 300 KB limit. This task does not touch that page.

## What is left

- Review, then landing. `private.delete_account` and `private.storage_deletions_due` are replaced whole: if another branch also replaces either one, the later migration must carry both changes.
- `STATUS.md` is not edited here, to avoid a clash at landing.
