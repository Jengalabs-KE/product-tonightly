# privacy (B37r)

Data rights from docs/product/12: **delete my account** and **download my data**. Members and web guests alike.

| Route | What it does |
| --- | --- |
| `GET /me/account-deletion` | Is my account set to be deleted, and when. |
| `POST /me/account-deletion` `{ confirm: "DELETE", keepTakes }` | Sets `users.deleted_at` 7 days ahead (`DELETION_GRACE_DAYS`), records a `data_requests` row (due within 14 days, reg. 12), signs the person out on every other device; the asking session can undo only until its access token runs out (about 15 minutes; `UNDO_MINUTES` = 30 is the cap on the session itself), then it ends. Asking twice keeps the first date. |
| `DELETE /me/account-deletion` | Cancels a pending deletion, until its day has come (then 403). Party news held meanwhile goes out. These routes accept an account whose deletion is pending (every other route but Sign out treats it as signed out). The asking session can cancel in its first minutes; after that the person signs in again, any time within the 7 days, and cancels (see below). |
| `GET /me/data-export` | A zip: `plansy-data/README.txt` and `plansy-data/data.json` from `private.export_user_data` (only rows that are the caller's own; sections where the person is only the staff member who decided a case, and `*_history.changed_by` old rows of records they only changed (kept only if the old row is their own), are left out and shown as counts under `staff_decisions`; where the person only acted on another's record (`ACTION_ONLY_SECTIONS`), only what they did is kept). Hashed and encrypted values show as "stored sealed". 3 an hour, 10 a day. |

After the grace period the worker's nightly `system.retention_sweep` runs `private.delete_due_accounts()`, which calls `private.delete_account` (B08): the account, sessions, profile, sensitive rows, votes, messages and memberships go; Takes are deleted or kept as "former user" (no author, each photo under a new random name) as the person chose; their part of a shared bill stays in it as "Someone who left", with no name or ID (`private.keep_parts_of_bills`); files are queued for Storage deletion; the warehouse gets a tombstone by pseudonymous ID. Only proof records listed as `kept_after_deletion` in `private.user_columns()` keep a bare ID that now links to nothing.

Mounted in `src/app.ts` (`mountPrivacy`). Tests: `test/contract/privacy.test.ts`.

A guest with only a plan link has no account, so none of the above is theirs. They use `GET /guest/plans/:linkCode/my-data` and `POST .../my-data/delete` with their guest token (`modules/guests/my-data.ts`, `private.delete_guest`; tests: `test/guests/my-data.test.ts`). Their part of a bill goes too, also from the bill message in the plan chat. A name the organiser typed stays with the organiser, and so does its part of a bill.

## Signing in again while deletion is pending (pssec, 8 Dec 2026)

Inside the 7 grace days the person can sign in again (phone code, Google or Apple) and keep the account:
sign-in and refresh load an account whose `deleted_at` is still in the future (`loadMeTx(..., { pendingDeletionOk: true })`),
the session gets `user.deleteAt` and ends no later than the deletion date, and a refresh never stretches it. Every
other route still treats the person as signed out (`lib/http.ts` keeps `deleted_at is null`), so only these
privacy routes answer, and `POST /auth/sign-out`, which ends the session as for anyone else. Once `deleted_at` has passed, sign-in answers "This account has been deleted."; after the
sweep the number is free and signs up as a new account. Tests: `test/auth/security-t9.test.ts`
("coming back while deletion is pending") and `test/contract/privacy.test.ts`.

## Not done here

- Booking holds and confirmed tables on deletion (plan/12 case 37: release holds, hand a confirmed table to a co-organiser): G2/G4.
- Correction and consent withdrawal are already covered by `PATCH /me` and `POST /me/consents`.
- Photos and voice notes are listed by path in the export, not copied into the zip.
