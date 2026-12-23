# pxnightm-fix1: the two majors from .review/pxnightm-r1.md

Status: finished

Effort: medium. The model is the one the brief named. It is left out here because the repository keeps AI names out.

Base: `claude/pxnightm-product-fixes-pi33vo` merged with `origin/main` (no conflicts). The review is copied to `.review/pxnightm-r1.md`. Phone app only: no route, database or web change.

## What changed (under `apps/mobile/src/`)

**Major 1: an "I'm home" is never lost without telling the person.**

- When the server ends the session, the phone keeps whose message it is, the plan and the time of the tap. The rest of the night is still cleared (`features/night/data/notTold.ts`).
- A banner above every screen says they were signed out and the crew hasn't been told, with "Sign in" and "Got it". It stays after the app is closed. It also shows after the Sign out button, when that button's own last try ended the session (`shell/NotToldBanner.tsx`).
- If a "Home safe?" check was set, the banner says it is off.
- If the same person signs in again within 12 hours of the tap, it is sent, with no night screen open. The banner then says "Your crew knows you're home", "We'll keep trying", or why the plan refused it.
- After 12 hours it is not sent, and the banner says the crew was never told.
- If someone else signs in, or the person chooses "Sign out anyway", it is deleted.
- A tap made while the session was ending is kept too.
- A waiting "I'm home" is now also retried from app start and after any sign-in. Before, a night screen had to be opened first.

**Major 2: the type check passes.** `shell/prefs.ts` no longer loads the night or plan code. `shell/Shell.tsx` clears both when a session ends. The test file against the real API loads again.

**Minors, in the same lines:** 3 (the sign-out question goes away when the crew is told after all) and 5 (the alert check asks the account, which is gone as soon as sign-out starts).

Also updated: the night and plan READMEs, and row 41 of `docs/legal/19-tester-privacy-check.md`.

## Tests run

Failed first, on the old source: in `signOut.test.ts` 5 of the 7 new tests failed (`Tests  5 failed | 13 passed (18)`). The other two ("someone else signs in", "chose to sign out") passed before too: they guard against keeping too much. `notTold.test.tsx` (8 tests) could not load on the old source, because the banner did not exist. The new banner test in `rootStack.test.tsx` was written after the fix, so it was not seen failing.

The type check before the fix: 7 errors, the same as in the review.

After the fix, in `apps/mobile`:

- `features/night`: `Test Files  9 passed (9)`, `Tests  211 passed (211)`
- `features/settings` and the `shell` files `session`, `signOut`, `notTold`, `rootStack`, `leaving`: `Test Files  7 passed (7)`, `Tests  83 passed (83)`
- the other `shell` files, in two parts: `Test Files  8 passed (8)`, `Tests  84 passed (84)` and `Test Files  8 passed (8)`, `Tests  119 passed (119)`
- `features/me`: `Test Files  4 passed (4)`, `Tests  148 passed (148)`
- `features/plan`: `Test Files  12 passed (12)`, `Tests  157 passed | 2 skipped (159)`
- `features/onboarding`: `Test Files  8 passed (8)`, `Tests  113 passed (113)` (second run)
- `pnpm run typecheck`: exit code 0. ESLint on `shell`, `features/night` and `leaving.tsx`: clean.

One onboarding test ("Plans says it could not tell, then asks before making another") failed once, in a run beside another group. Alone, its file passed 3 times out of 3 on this branch and 3 out of 3 on `main`. It looks like timing, but the cause was not found.

`api.integration.test.ts` loads, and its 3 tests then fail because there is no database here. Not run: the full suite, as the brief says.

## Done when

- An "I'm home" is never lost without telling the person, with a test that failed first: yes, for a session the server ends. See the limits.
- The mobile type check passes, with a test that failed first: yes. The type check itself failed first, and a small test keeps `prefs.ts` free of the phone's own packages.
- Minors only where small and in the same lines: yes, 3 and 5.
- No steps to abuse anything: yes.

## Known limits

- If someone else signs in over a person who is still signed in, that person's waiting message is deleted without a word. The sign-in screens send a signed-in person away, so this should not come up in normal use.
- When the person chooses to sign out, a "Home safe?" check that is set goes off without a word, as before. Only an unsent "I'm home" is asked about.
- If the plan refuses a waiting message in the background, with no session ended, only the night screens say so, as before.
- If the phone's storage refuses the save, the banner lasts only until the app is closed.
- The 12 hours is my choice for the review's "that night". It is one number, `SEND_WITHIN_MS`.
- The screen's own use of the "late tap" rule, and minor 5, have no screen test. The late-tap rule itself is tested.

## Left

- Minors 4, 6 and 7 of the review. Number 7 matters before push is switched on.
- On a real phone: how the banner looks and reads aloud, and that a set alert is gone after sign-out.

## For the orchestrator

- The assigned branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- Line for `STATUS.md`:

> pxnightm-fix1: when the server ends a session, a waiting "I'm home" is kept, said on every screen and sent if the same person signs in again that night; the phone type check passes again. Real-phone checks still owed.
