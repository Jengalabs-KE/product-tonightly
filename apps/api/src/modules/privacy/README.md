# privacy (B37r)

Data rights from docs/product/12: **delete my account** and **download my data**. Members and web guests alike.

| Route | What it does |
| --- | --- |
| `GET /me/account-deletion` | Is my account set to be deleted, and when. |
| `POST /me/account-deletion` `{ confirm: "DELETE", keepTakes }` | Sets `users.deleted_at` 7 days ahead (`DELETION_GRACE_DAYS`), records a `data_requests` row (due within 14 days, reg. 12), signs the person out on every other device; the asking session can undo only until its access token runs out (about 15 minutes; `UNDO_MINUTES` = 30 is the cap on the session itself), then it ends. Asking twice keeps the first date. |
| `DELETE /me/account-deletion` | Cancels a pending deletion from the asking session, in its first minutes. These routes accept an account whose deletion is pending (every other route treats it as signed out). **Signing in again later does not work yet** (see below), so after about 15 minutes the person cannot cancel from the app; they must write to support. |
| `GET /me/data-export` | A zip: `plansy-data/README.txt` and `plansy-data/data.json` from `private.export_user_data` (only rows that are the caller's own; sections where the person is only the staff member who decided a case, and `*_history.changed_by` old rows of records they only changed (kept only if the old row is their own), are left out and shown as counts under `staff_decisions`). Hashed and encrypted values show as "stored sealed". 3 an hour, 10 a day. |

After the grace period the worker's nightly `system.retention_sweep` runs `private.delete_due_accounts()`, which calls `private.delete_account` (B08): the account, sessions, profile, sensitive rows, votes, messages and memberships go; Takes are deleted or kept as "former user" (no author) as the person chose; files are queued for Storage deletion; the warehouse gets a tombstone by pseudonymous ID. Only proof records listed as `kept_after_deletion` in `private.user_columns()` keep a bare ID that now links to nothing.

## Hand-over to the integrator

Not mounted yet (this part may not edit `src/app.ts`). Two lines in `src/app.ts`:

```ts
import { mountPrivacy, privacyRoutes } from "./modules/privacy";
// extraRouteTables: privacy: privacyRoutes,
// buildApp, after mountAsk: mountPrivacy(app, deps);
```

Tests: `test/contract/privacy.test.ts` (mounts the module itself until then).

## Needs the auth owner (one line): blocks the 7-day promise

Until this lands, the screen says the person can keep the account only in the first few minutes. When it lands, restore the 7-day copy in `DataRights.tsx` and add a test that signs in with a real code after the undo window and cancels.

Signing in again while deletion is pending answers "No such account": `loadMeTx` in `modules/auth/accounts.ts` reads only accounts with `deleted_at is null`, and phone sign-in calls it. To let the person sign in and cancel, sign-in should load an account whose deletion is pending (for example, `loadMeTx` without the `deleted_at` filter when called from `issue`, while `http.ts` keeps treating such sessions as signed out). The test opens that session directly until then.

## Not done here

- Booking holds and confirmed tables on deletion (plan/12 case 37: release holds, hand a confirmed table to a co-organiser): G2/G4.
- Correction and consent withdrawal are already covered by `PATCH /me` and `POST /me/consents`.
- Photos and voice notes are listed by path in the export, not copied into the zip.
