# pxsignedout: a sign-in the server has ended clears the web and opens sign-in

Status: finished

Ran as: the model and effort the brief set (its header line), no helpers. The model name is left out here, because nothing pushed may name an AI tool.
Branch: `claude/pxsignedout-redirect-qabvw4`, from main at b6934a8d4. Web only: no API, database or contract change.

## What was wrong (checked on main first)

- **Account waiting for deletion.** The API refuses ordinary calls but still renews the sign-in, so that "Keep my account" works. The web took the renewal as proof that all was well and stayed signed in. Plans and Activity failed, and sign-in sent the person back to Today.
- **Signed out from another device.** The web cleared the session but did not open sign-in. Some calls (appeals, self-booking, Seen, deleting a Take) do not use the shared client, and their refusals were not noticed at all.

## What changed

- `src/consumer/session/SessionProvider.tsx`: when the API refuses a call because the sign-in is over, the session is renewed or ended. A renewed sign-in on an account waiting for deletion also counts as over, except on `/me/privacy`, where "Keep my account" must work. Ending it clears what this browser kept, as before.
- `src/consumer/session/SignInOver.tsx` (new), in the app's layout and on `/party/new`: opens `/sign-in?next=<this page>` once. A sign-out the person chose does not open it.
- `src/consumer/session/SignIn.tsx`: if the sign-in ends during the steps after the code, sign-in starts again at the phone number.
- `activity/model.ts`, `plan/selfBookingCalls.ts`, `seen/_lib/seen-api.ts`, `seen/_components/SeenPages.tsx`, `takes/_lib/compose.ts`: the calls outside the shared client now report a refusal to the session.

## Tests run

- New `src/consumer/test/signed-out.test.tsx`, before the fix: `Tests  12 failed | 15 passed (27)`. The 15 include every "a passing fault signs nobody out" case.
- The changed files' tests and those beside them (session, sign-in, plans, activity, Seen, Takes, Me, Ask, party): `Test Files  1 failed | 40 passed (41)`, `Tests  1 failed | 834 passed (835)`. The one failure was the `/party/new` page test, which had no router; it now has a stand-in.
- After that, the new test and the party tests again: `Test Files  4 passed (4)`, `Tests  52 passed (52)`.
- Type check: clean. Lint on the changed files: clean.
- First-screen check, because the session file is on every page: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`
- Real browser on the built app, with a stand-in API and made-up data: 8 pages in 3 states (ended elsewhere, waiting for deletion, API down). All as intended.
- Not run: the full suite (as the brief says), and nothing against the real API or a database.

## Done when

- The session is cleared and sign-in opens, from any page: **done**. It happens at the first call the API refuses. A page that makes no call (`/party/new` until the form is sent) finds out then.
- A network error or server fault signs nobody out: **done**. Tested for no connection, 500, 503, a proxy's 401 page and too many requests, both on the call and on the renewal.
- A test that failed first: **done**.

## Known limits

- "Any page" includes public ones: someone reading Explore or an Ask answer is also taken to sign-in, and comes back to that page afterwards.
- Another open tab: if the account is waiting for deletion and a second tab uses any page but Privacy, both tabs are signed out. The person can still sign in again and keep the account.
- Text typed in a form on that page is lost when sign-in opens.
- An access token refused only because it ran out is renewed, but the call that found out still shows its error until it is tried again. Older than this branch.
- A suspended account gets a different refusal (403), so it stays signed in on screen until the next renewal. Older than this branch.
- `/me` is 1.8 KB under the first-screen limit.

## What is left

Nothing in this task. `STATUS.md` was not edited, as asked.
