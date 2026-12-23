Round: 1
Blockers: 0
Majors: 2 (both from this branch)
Minors: 5 (3 from this branch, 2 already on main)
Tests: fail (every phone test passes, but the type check of `apps/mobile` fails, and it passes on `main`)
Verdict: not ready to land. The three majors it set out to fix are closed, but the first fix can lose an "I'm home" without telling the person, and the branch breaks the type check. Both fixes are small.

Paths are under `apps/mobile/src/` unless they start elsewhere.

## The three majors from `.review/pxnight-r1.md`

- **1. Signing out clears the night: closed on the phone.** The contact, cards, checks, trip times, Square up copies and unsent votes go, and their alerts are cancelled. This holds when the person signs out, when the server ends the session and when someone else signs in over it. A late answer writes nothing back. It opens finding 1 below.
- **2. "I'm home" can always be sent again: closed.** After 30 seconds the screen says the crew hasn't been told and the button sends a new one. So do the retries. A late yes counts, and a late no does not undo it.
- **3. Nothing goes out as another person: closed** for "I'm home", "We're here", votes and every other call through the shared client, and for Me, Seen, Explore and "Did you go?". Two callers outside it have a narrow gap (finding 4).

## Majors

1. [major, from this branch] `features/night/data/store.ts:171-174`, `features/night/data/homeSafeTell.ts:186-201`, `shell/Shell.tsx:43`, `features/settings/leaving.tsx:20`. **When the server ends the session, a waiting "I'm home" is deleted, and most people will not know.**
   - **When it happens:** a weak connection is enough. If the answer to a sign-in refresh is lost, the next try more than 10 seconds later makes the server end the session (`apps/api/src/modules/auth/sessions.ts:110-124`). That next try can be the "I'm home" retry itself. The screen has just said "We'll keep trying".
   - **Tried on both:** on the merge, the message was gone, the same person signed in again, and nothing was sent. On `main`, the message was kept and was sent after the same person signed in.
   - **What the person sees:** only that plan's Home safe screen says the crew wasn't told. Signing in again, or closing the app, removes even that.
   - **The Sign out button has the same gap:** if its last try is what ends the session, it asks nothing and goes to Tonight (tried in the data code, read in the screen code).
   - **Checks go too:** a "Home safe?" check that was set is cancelled, and nothing says so (read from the code).
   - The hand-over lists the lost message as a known limit. It is a major here because the task is that no safety message is lost.
   - **Smallest fix:** when the session ends without the person choosing it, keep only the plan's id and the time of the tap, under that account. Send it if the same person signs in again that night, and delete it if anyone else signs in. Until then, say on any screen, and after the Sign out button, that they were signed out, the crew hasn't been told and the check is off.

2. [major, from this branch] `shell/prefs.ts:1-2`. **The type check fails, and one test file against the real API no longer loads.** `pnpm run typecheck` in `apps/mobile` ends with 7 errors on the build branch alone and on the merge. On `main` it ends clean. The hand-over says it was clean.
   - **Cause:** `prefs.ts` now imports the night's store, which brings in the phone's notification package. Its types change `NODE_ENV` for the API tests. `shell/__tests__/api.integration.test.ts` also stops at load with `SyntaxError: Unexpected token 'typeof'`. On `main` it loads.
   - **Smallest fix (tried, then removed):** move the calls to `forgetNightData` and `forgetPlanData` from `prefs.ts` to `onSignedOut` in `shell/Shell.tsx`. The failing half of the type check is then clean, the API test file loads, and all 11 tests in `signOut.test.ts` pass.

## Minors from this branch

3. [minor] `features/settings/leaving.tsx`. The sign-out question can be out of date. In a test, the answer came after the 5 seconds: the crew had been told, but the screen still said "Your crew hasn't been told you're home". Smallest fix: listen with `onHomeSafeTold` and drop the question.

4. [minor, rare, read from the code] `features/ask/model/useTilly.ts:47`, `features/plan/data/bookingPort.tsx:31`. The first try of a question to Tilly, and of a booking request, does not check that the same person is still signed in. If one person signs out and another signs in while the sign-in is being refreshed, it goes out as the second. Neither is a safety message, and live booking is off unless a build turns it on. The code was like this before. It is listed here because the hand-over says a message only goes out as the person who sent it. Smallest fix: use `asOneAccount` for both.

5. [minor, very rare, read from the code] `features/night/screens/HomeSafe.tsx:111-117`. An alert set at the very moment of sign-out can stay. The screen asks whether the person is signed in, and the app says yes until clearing has finished. The alert names nobody. Smallest fix: ask `session.accountId()`, which is empty as soon as sign-out starts.

## Minors already on main

6. [minor] `features/explore/hub/location.ts:236`. The area a person picked stays on the phone after sign-out, under their account id. So do their answers about the microphone and AI. The app does not show them to the next person. Row 41 of `docs/legal/19-tester-privacy-check.md`, which this branch rewrote, names only the terms tick as staying on the phone. Smallest fix: clear the area in `forgetAccount`, and list the rest in row 41.

7. [minor while push is off, major once it is on; read from the code] `apps/api/src/modules/auth/routes.ts:66-69`. An ordinary sign-out does not take the phone off the person's list for push messages. "Sign out everywhere" does. With push on, one person's messages about plans and friends could come up on a shared phone after they sign out. Smallest fix: remove that phone at sign-out, before push is switched on.

Findings 4, 5, 6, 8 and 10 of `.review/pxnight-r1.md` are still open, as the hand-over says. They are not counted again.

## What was reviewed

The build branch `pxnightm-product-fixes-pi33vo` at `ba78b9055`, on a local merge with `origin/main` at `028f64882`. No conflict, and the merge was not pushed. `main` moved to `8ff0ca1cf` during the review: that merge is clean too, and the tests of the changed areas and the type check were run on it again.

## What was checked and holds

- **Between accounts:** clearing one account leaves the other's contact alone. Nothing sent or refused earlier is kept in memory for the next person.
- **Trusted contact:** never sent, logged or spoken by this change.
- **No false "told":** the crew is only said to know after the server's own answer.
- **Choosing to sign out:** "Sign out", "Sign out everywhere" and "Sign me out" all try once more and ask first, apart from the case in finding 1.
- **The new tests are real:** with the old source put back, 20 of the 21 new tests failed, as the hand-over says. One older test (`off then on brings WhatsApp back too`) failed once in that run and passed alone on `main`.

## Tests

On the merge with `028f64882`. Every test folder under `src` was run, in five parts. Three shell files are in both the first and the last.

- `shell` (3 files), `settings`, `me`: `Test Files  9 passed (9)`, `Tests  195 passed (195)`
- `night`, `onboarding`: `Test Files  17 passed (17)`, `Tests  325 passed (325)`
- `plan`, `seen`, `takes`: `Test Files  19 passed (19)`, `Tests  232 passed | 2 skipped (234)`
- `explore`, `ask`, `tonight`: `Test Files  38 passed (38)`, `Tests  703 passed (703)`
- `shell` and the other features: `Test Files  39 passed (39)`, `Tests  481 passed (481)`
- Type check of `apps/mobile`: **fails**, 7 errors, exit code 2. On `main`: exit code 0.
- ESLint on the changed files: clean.

On the merge with the newer `main` (`8ff0ca1cf`):

- `signOut`, `session`, the two changed `night` files, `settings`: `Test Files  6 passed (6)`, `Tests  157 passed (157)`
- the `me` screens, `plan`: `Test Files  13 passed (13)`, `Tests  214 passed | 2 skipped (216)`
- Type check of `apps/mobile`: **fails**, the same 7 errors.

Not run: the tests against a real API and database (no Docker here). They were only started, to see whether they load. The throwaway tests for findings 1 to 3 were deleted.

## Only a real phone can show

- That a set "Home safe?" alert is gone after sign-out.
- How the sign-out question reads aloud.
- How often a weak network ends a session (finding 1).
