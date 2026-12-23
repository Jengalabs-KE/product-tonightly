# pxdevtext: no shared device text at sign-in

Status: finished

Model and effort: the model the brief assigned, effort medium. The model is not named here, because the brief says no AI tool is named in any file.

## What changed

A browser that blocks site storage cannot keep a device number. It used to send one fixed text instead, so all such browsers shared one sign-in limit. Now it sends none, and the API counts the address.

The API reads the number from the request body and, if it is missing there, from the `x-device-id` header. So both are left out.

Fixed (each sent the fixed text):

| Place | File |
|---|---|
| Consumer sign-in, both steps, and every call of the shared client | `apps/web/src/consumer/session/SessionProvider.tsx` (`SignIn.tsx` needed no edit) |
| Venue sign-in, both steps, and every venue call (it had its own fixed text) | `apps/web/app/(venue)/_lib/session.tsx` |
| Takes: writing, feed, "Did you go", reactions | `takes/_lib/compose.ts`, `takes/_lib/takes.ts`, `_lib/QuickReactions.tsx` |
| Notices in Activity | `src/consumer/activity/model.ts`, `Activity.tsx` |
| Privacy and data rights | `me/privacy/_parts/rights-api.ts` |
| Seen pages | no edit needed: they already leave out a missing number |
| Ask | its own check for the fixed text is gone; the shared function now gives nothing |

`deviceId()` now returns a number or nothing, so the type check catches a new caller that forgets this case.

Listed, not changed:

- **Guest and party pages** (`apps/web/app/(guest)/_lib/store.ts`): they never sent a fixed text. With storage blocked they make a new random number for each request, so nobody shares a limit. The per-device limit then counts nothing useful; the address and phone limits still apply. Sending no number there too would be tidier.
- **The staging demo page** (`viewas/demoPlans.server.ts`): one fixed text on purpose. It is our own server signing in one demo account, not a visitor's browser.

## The limit is not escapable

No API code or limit changed. Read in `apps/api/src/modules/auth/otp.ts`: the address limit (30 code requests an hour) is counted first on every request, with or without a device number. The limits per phone number and company-wide also stay. Leaving the number out gives a caller nothing they did not already have, because the number was always optional.

## Tests run

Written first. On the old code: `Tests 7 failed | 2 passed (9)`.

After the fix, the new file `apps/web/test/no-device-number.test.tsx` and the tests beside the changed files:

```
 Test Files  49 passed (49)
      Tests  675 passed (675)
```

- Type check of `apps/web`: exit 0. Lint of the changed files: exit 0.
- First screens: `62 measured, 0 over 300.0 KB; biggest /plans/... at 299.9 KB.`
- Not run: the API database tests (no API file changed) and the full suite (as the brief says). The address limit with no device number already has tests in `apps/api/test/auth/sign-in.test.ts`; they were read, not run.

## Done when

The brief has no "Done when" list. Its task, line by line:

- Consumer sign-in sends no device number when storage is blocked: done, body and header, both steps.
- The per-address limit applies then: yes, from reading the API code; not run against a database here.
- Every other place checked, party and guest pages too: done, fixed or listed above.
- The limit is not escapable: no limit changed; see above.
- Test first: done.

## Known limits

- People who block storage on one shared network share that network's 30 code requests an hour, as everyone on it already does.
- The plan page is still at its size limit (299.9 of 300 KB).

## What is left

- Optional: send no number from the guest pages when storage is blocked.
- A review, as this touches sign-in.
