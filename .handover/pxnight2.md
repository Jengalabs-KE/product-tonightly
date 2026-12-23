# pxnight2: the four minors from .review/pxnightm-c2.md

Status: finished

Effort: medium. The model is the one the brief named. It is left out here because the repository keeps AI names out.

Phone app only (`apps/mobile/src/`). No route, database, web or setting change. Not deployed.

## What each finding was on main, and what changed

**1. A message refused in the background is told to the person.** Still open on main; fixed.

- When a retry is refused, a banner above every screen says why and that the crew wasn't told. "Got it" is remembered, so it is said once, not at every start.
- The same banner shows when the person left the Home safe screen before the refusal came, and when the plan is closed to them. In the second case the unsent message used to be deleted with the saved card.
- If the server then ends the session, a refused message is kept like a waiting one. "Check again" keeps it too, when that tap is what ends the session.
- Only our own API's 403, 404 or 409 is a refusal. Another service's page or JSON is not, and the retries go on.
- If the last try before a sign-out is refused, the person is asked before the message is deleted. Before, it went without a word.
- The Home safe screen no longer says "We'll keep trying" after a retry was refused.

**2. One failed read at start does not delete the kept message.** Still open on main; fixed.

- A failed read leaves the store alone. It is read once more at start, then at the next sign-in or start.
- If someone else is signed in by then, the message is deleted, never sent, as before.

**3. An app closed as the session ends still leaves a note.** Already right on main for a waiting message: another task (pxforget) now writes the note before the sign-in goes. `session.ts` is not changed. It was still open for a refused message, and is fixed with finding 1.

**4. The 12 hours apply to ordinary retries too.** Still open on main; fixed.

- The age is checked in the one place that sends, so no retry and no button sends it late.
- The person is told it was more than 12 hours and was not sent, once.

Also: an answered home-safe check with no saved card now goes a week after the tap. Finding 1 could otherwise leave one on the phone for longer. The night README is updated.

## Tests

New: `shell/__tests__/homeSafeKept.test.ts` (56 tests), 4 in `night/__tests__/screens.test.tsx`, 1 in `shell/__tests__/notTold.test.tsx`.

Failed first, with the old source put back: `Tests  34 failed | 30 passed (64)` for `homeSafeKept` and `notTold`, and `Tests  4 failed | 99 passed (103)` for the night screens. One more test (the phone will not read the message when the plan is closed) was added later and also failed first.

- Finding 3 with a waiting message passes on main, so those tests did not fail first. They do find the fault: with the sign-in removed before the note, `Tests  2 failed | 53 passed (55)`. The same tests with a refused message did fail first.

After the fix, in `apps/mobile`:

- `features/night`: `Test Files  9 passed (9)`, `Tests  223 passed (223)`
- `features/settings` and the `shell` files `homeSafeKept`, `notTold`, `signOut`, `sessionEnd`, `session`, `leaving`, `phoneKeys`, `rootStack`: `Test Files  10 passed (10)`, `Tests  186 passed (186)`
- `features/me/__tests__/screens.test.tsx`: `Test Files  1 passed (1)`, `Tests  57 passed (57)`
- `shell` files `pushEnd`, `shell-walk`: `Test Files  2 passed (2)`, `Tests  13 passed (13)`
- `pnpm run typecheck`: exit code 0. ESLint on `night`, `settings`, `shell` and the `me` tests: clean.

**Test data changed in four existing files** (`homesafe-errors`, `data`, `signOut`, `me/screens`): their made-up tap was at time `2`, in 1970, which is now too old to send. It is now the time of the test. No check was removed or loosened; one that compared with `2` compares with the new time.

Not run: the full suite, as the brief says, and the 3 tests against a real API (no database here).

## Done when

- Each item has a test that failed first and passes now: yes for 1, 2 and 4. For 3, yes for a refused message; a waiting one was already right on main.
- No existing test was weakened: yes. See the test data note above.
- The hand-over lists what was not reached: below.

## Known limits

- If the phone refuses to save the note, the banner lasts only until the app is closed (as before).
- If the phone fails to read the night data at the moment the session ends, a waiting message may be missed (as before).
- If every read of the kept message fails at start, the banner waits for the next sign-in or start.
- The age uses the phone's clock. A clock that was wrong at the tap gives a wrong age.
- An answer of our own API with a code this app does not know counts as "couldn't reach": it is retried until 12 hours have passed.
- A set "Home safe?" check still goes off without a word when the person chooses to sign out (as before).

## Not reached: only a real phone can show

- How the banner looks and reads aloud, also with two plans in it (longer words).
- How often a phone's store fails a read.
- That closing the app at that moment on a real iPhone or Android phone leaves the note. The tests stop a made-up store after each write.
- That retries run when the app comes back to the front after hours away.

## Left

- Minors 4, 6 and 7 of `.review/pxnightm-r1.md` are not part of this task. Number 7 (sign-out and the push list) matters before push is switched on.
- For Nilay, not changed: 12 hours is still an earlier session's choice (`SEND_WITHIN_MS` in `night/logic/homeSafe.ts`). It now also stops the "Try again now" button.

## For the orchestrator

- The assigned branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- No database step.
- Line for `STATUS.md`:

> pxnight2: an "I'm home" that is refused in the background, too old to send, or hit by a failed read at start is no longer lost without a word; nothing is sent more than 12 hours after the tap. Built, waiting for its check. Real-phone checks still owed.
