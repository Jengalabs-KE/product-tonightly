Round: 1
Findings: 4
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/auth/routes.ts:69 Sign out everywhere ends the API sessions but leaves every push token in `public.devices`; the notify service sends to every device row of the user with no session check (`services/notify/src/facts.ts:79`), so a lost or stolen phone keeps getting the account's push notifications (plan names, messages) after "sign out everywhere". Fix: in the same transaction delete the caller's `public.devices` rows (and do the same when deletion is requested), or have notify send only to devices that still have a live session; add a test.
2. [minor] apps/api/src/modules/linkouts/index.ts:112 The staff link-out numbers route checks only that the session is live, not `users.deleted_at`. Pending-deletion accounts can now sign in and hold a session for up to 7 days, so a staff member whose deletion is pending can still read link-out numbers through it; the promise is "every other route refuses them". Fix: join `public.users` and require `deleted_at is null` (and not suspended), as `lib/http.ts` does.
3. [minor] apps/api/src/modules/plans/routes.ts:273 The guest-link miss limit guards only the `/guest/plans/:linkCode` routes. `GET /plans/link/:linkCode` (planPreview) and `GET /parties/link/:linkCode` (partyPreview) are public, take the same link codes, answer 404 on a miss and allow 60 a minute per address (3,600 an hour, 60 times the guest limit), so the "stop link-code guessing" rule is got round. Real risk is low (10-character codes, about 58 bits). Fix: count their misses into the same GUEST_LINK_MISSES bucket and check it first.
4. [minor] apps/api/src/modules/privacy/README.md:33 Names the test `test/privacy/deletion-signin.test.ts`, which does not exist; the tests are in `test/auth/security-t9.test.ts` ("coming back while deletion is pending") and `test/contract/privacy.test.ts`. Fix: point to those.
Tests: fail
Verdict: fix needed

(Draft: review in progress. Tests not yet run; "Tests" will be updated.)
