Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 4 (3 from this branch, 1 already on main that this branch makes a little worse)
Tests: pass (one shell test failed once while four groups ran at the same time; it passed alone and in a second full run)
Verdict: ready to land. Both majors are closed. Nothing went out as another person. An "I'm home" can still be lost without a word, but only in rare cases (findings 1 to 3).

Paths are under `apps/mobile/src/` unless they start elsewhere.

## The three questions

**Are both majors of `.review/pxnightm-r1.md` closed? Yes.**

- **1. The server ends the session and a waiting "I'm home" is deleted: closed.** The phone keeps the message, says so above every screen, and sends it when the same person signs in again within 12 hours. This also holds after the Sign out button and after the app is closed. A "Home safe?" check that was set is said to be off.
  - Tried: a tap at each millisecond while the server was ending the session, on a slow made-up store. None was lost. With the late-tap rule taken out, the same test lost 29 taps, so it does find the fault.
- **2. The type check: closed.** Exit code 0 on the merge, three times. The test file against the real API loads again. Its 3 tests then stop because there is no database here.

**Can a safety message still be lost silently? Rarely, yes.** See findings 1, 2 and 3. Each needs an unusual event at the wrong moment. The common case, a weak connection, is covered.

**Can one be sent as another person? No case found.** 160 random runs with two made-up people signing in and out, tapping, and losing their sessions: the server took 104 messages and none came from the wrong person. With the account check taken out, the same test found wrong senders in 7 runs. A message kept for one person is deleted when another signs in.

## Minors

1. [minor, rare; the silence is on main too, the deletion is from this branch] `features/night/data/homeSafeTell.ts:51-56, 176`, `features/night/data/notTold.ts:87, 137`. **A message refused in the background is dropped without a word off the night screens.**
   - **What happens:** the person taps with no connection and reads "We'll keep trying". Later the plan has been called off, or they are no longer on it. The retries stop. Only the night screens say so. The hand-over lists this as a known limit.
   - **New here:** if the server then ends the session, the message is deleted, no banner shows, and nothing is sent after they sign in again (tried). On `main` it stays stored. The same happens when "Check again" is the tap that ends the session (tried).
   - **It can also be a false refusal:** any 403, 404 or 409 counts, even a web page from something between the phone and our server. The session code already tells the two apart; this code does not (tried, same on `main`).
   - **Why not a major:** it needs a real refusal, which the crew could not have been told about anyway, or a stray page. Restarting the app tries again, as long as the session has not ended.
   - **Smallest fix:** treat an answer with the code `unavailable` as "couldn't reach". Show the banner for a background refusal too. Keep refused messages in `keepNotTold`, and call `keepLateTap` from "Check again" as well.

2. [minor, rare, from this branch] `features/night/data/notTold.ts:60-74`. **One failed read at app start deletes the kept message.** If the phone's store fails that one read, the note is treated as empty and then removed. The banner never shows and nothing is sent (tried). The saved sign-in survives the same failure, because it is not removed. Smallest fix: when the read fails, leave the store alone.

3. [minor, rare, from this branch] `shell/session.ts:232-242`. **If the app is closed at the very moment the session ends, nothing says so.** The sign-in is removed first and the note is written after. In between, a closed app leaves no banner. The message is still stored and goes out when the same person signs in (tried). Until then the rest of the night, the trusted contact included, also stays on the phone. Smallest fix: write the note before removing the sign-in, and clear what is left at the next start.

4. [minor, from this branch] `features/night/data/homeSafeTell.ts:182-187`, `shell/Shell.tsx:70-75`. **The 12 hours are not applied to ordinary retries.**
   - A message that has waited three days, with the session still good, now goes out at app start with no night screen open (tried). On `main` a night screen had to be opened. The server stamps it with the time it arrives, so the crew reads the wrong time.
   - After signing in again without getting through, the banner changes at 12 hours to "your crew was never told", and the message is then sent anyway (tried).
   - Smallest fix: one age check in `waitingPlans`, with the same number, and say it was not sent.

## Findings 3 to 7 of round 1

- 3 (the sign-out question goes away once the crew is told): closed, with a test.
- 5 (an alert set at the moment of sign-out): closed in the code. No screen test, as the hand-over says.
- 4, 6 and 7: still open, as the hand-over says. Not counted again. Number 7 (sign-out does not take the phone off the push list) must be settled before push is switched on.

## What was checked and holds

- **Only the plan, the time of the tap, the account id and "check off" are kept.** No name, place or contact.
- **Choosing "Sign out anyway"** still deletes the message, even when the session ends on the way out.
- **Signing in over someone still signed in** drops their message without a word (known limit in the hand-over). The welcome and phone screens send a signed-in person away, so normal use does not reach it.
- **The new tests are real.** With the main line of the fix switched off, 10 of the 26 tests in `signOut` and `notTold` failed. With the account check off, 5 of the "only ever sent as the person" tests failed.
- **Wider retries:** they stop at sign-out, and one person's never run for the next.

## What was reviewed

The fix branch ending in `c7gp6l`, at `48cb7065b`, merged locally with `origin/main` at `ce05c6e89`. `main` then moved to `ff1ab6e55`; that merge was checked again for the changed areas. No conflict in either. Neither merge was pushed.

## Tests

On the merge with `ce05c6e89`, every test folder of `apps/mobile`, in parts:

- `night`, `settings`: `Test Files  11 passed (11)`, `Tests  218 passed (218)`
- `me`, `onboarding`: `Test Files  12 passed (12)`, `Tests  263 passed (263)`
- `plan`, `seen`, `takes`: `Test Files  19 passed (19)`, `Tests  232 passed | 2 skipped (234)`
- `shell`, first run, beside three other groups: `Test Files  1 failed | 20 passed (21)`, `Tests  1 failed | 278 passed (279)`. The failure is `afterSaveMount.test.tsx`, a toast that did not show in time. Alone it passed on the merge and on `main`. This branch does not change saving.
- `shell`, second run, in three parts: `Tests  128 passed (128)`, `Tests  54 passed (54)`, `Tests  97 passed (97)`. All 21 files passed.
- `explore`, `search`, `activity`, `alerts`: `Test Files  23 passed (23)`, `Tests  295 passed (295)`
- `ask`, `tonight`, `event`, `party`: `Test Files  23 passed (23)`, `Tests  471 passed (471)`
- `place`, `plus`, `thing`: `Test Files  7 passed (7)`, `Tests  68 passed (68)`
- `suggest`, `u1`, `ui`: `Test Files  7 passed (7)`, `Tests  135 passed (135)`
- store pictures (`test/`): `Test Files  2 passed (2)`, `Tests  33 passed (33)`
- Type check of `apps/mobile`: exit code 0. ESLint on the changed files: clean.

On the merge with `ff1ab6e55`:

- `night`, `settings`, and `signOut`, `notTold`, `session`, `rootStack`: `Test Files  15 passed (15)`, `Tests  285 passed (285)`
- `plan`: `Test Files  12 passed (12)`, `Tests  158 passed | 2 skipped (160)`
- Type check of `apps/mobile`: exit code 0.

Not run: the 3 tests against a real API and database (no database here). The branch changes no route or database file. The throwaway tests behind the "tried" notes were not committed.

## Only a real phone can show

- How the banner looks and reads aloud, and that a set alert is gone after sign-out.
- How often a phone's store fails a read (finding 2).
