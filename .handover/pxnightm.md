# pxnightm: the three majors from the night review (.review/pxnight-r1.md)

Status: finished

Effort: medium, as the brief set it. The model is the one the brief named. It is left out here because the repository keeps AI names out.

Base: `claude/tonightly-product-fixes-dz34ip` merged with `origin/main` at `e75d7fa89`. `main` moved to `3892a1512` near the end (the same night fixes, landed as one commit) and is merged in too. Its app code was identical to this branch's base, so the three conflicts kept this branch's side. Phone app only: no route, database or web change.

## What changed (under `apps/mobile/src/`)

1. **Signing out clears the night from the phone.** However a session ends (a tap, the server ending it, or someone else signing in over it), the trusted contact, night cards, home-safe checks, trip times, Square up copies and unsent votes go, and their alerts are cancelled (`shell/prefs.ts`). An answer that arrives after sign-out can no longer write any of it back (`shell/accountKv.ts`). What was sent from the night screens is forgotten too (finding 7).
2. **"I'm home" always lets go.** After 30 seconds with no answer it says the crew hasn't been told and offers "Try again now", which sends a new one. The automatic retries do too. A late yes still counts, and a newer try that fails does not take it back (`features/night/data/homeSafeTell.ts`).
3. **A message only goes out as the person who sent it.** A call belongs to the account signed in when it was made. If someone else has signed in since, it is not sent, first time or again (`shell/oneAccount.ts`). Me, Seen, Explore and "Did you go?" had their own copy of the same code and now use this one. Tilly's retry has the same check. Votes still queued stop when their owner signs out part-way.

**Finding 9, needed by change 1:** clearing the night would have deleted an unsent "I'm home" without a word. "Sign out", "Sign out everywhere" and "Sign me out" (account deletion) now try it once more for up to 5 seconds. If it does not go, they say "Your crew hasn't been told you're home" and offer "Stay signed in" or "Sign out anyway" (`features/settings/leaving.tsx`). If the session ended without a choice, the Home safe screen says the crew wasn't told.

Also updated: the night and plan READMEs, and rows 23 and 41 of `docs/legal/19-tester-privacy-check.md`.

## Tests run

Failed first: with the old source put back, 20 of the 21 new tests failed. The other one, "the same person still gets the one retry", passed before too: it is there so the fix does not take that retry away.

The tests of the changed files and those beside them, in `apps/mobile`, on the final app code:

- `shell` (`session`, `signOut`, `shell-walk`), `features/settings`, `features/me`:

      Test Files  9 passed (9)
            Tests  195 passed (195)

- `features/plan`, `features/seen`:

      Test Files  14 passed (14)
            Tests  179 passed | 2 skipped (181)

- `features/explore/__tests__`, `features/takes`, `features/ask`:

      Test Files  28 passed (28)
            Tests  558 passed (558)

- `features/onboarding`, `features/night`:

      Test Files  16 passed (16)
            Tests  318 passed (318)

After the last merge, `signOut`, `session` and `features/night` ran again (`Test Files  11 passed (11)`, `Tests  247 passed (247)`).

Typecheck of `apps/mobile` and ESLint on the changed files: clean. The full suite was not run, as the brief asked.

## Done when

- Signing out clears the night from the phone, with a test that failed first: yes, through the app's own sign-out.
- "I'm home" can be sent again after a call that never answers, with a test that failed first: yes, on the screen and in the retries.
- A message is never sent as another person, with a test that failed first: yes.
- No steps to abuse anything in what was written: yes.

## Known limits

- If the server ends the session while an "I'm home" is waiting, that message is deleted. Before, it would have gone when the same person signed in again. The Home safe screen for that plan says so, but no other screen does, and closing the app forgets it.
- A person who signed out before this change still has the old data on the phone until they sign in and out again there.
- After 30 seconds the screen says the crew hasn't been told. If only the answer was lost, they may have been. The server keeps the first tap, so sending again is safe.
- "Did you go?" and Tilly's retry have no test of their own for the change of person.
- The web is not touched: its night card stays in the browser after sign-out (row 23 of the privacy check).

## Left

- Findings 4, 5, 6, 8 and 10 of the review.
- On a real phone: that a set "Home safe?" alert really is gone after sign-out, how the sign-out question reads aloud, and how long a call hangs on a weak network.

## For the orchestrator

- The assigned branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- Turbo could not start its tasks in this container ("Exec format error"), so the shared packages were built with pnpm.
- Line for `STATUS.md`:

> pxnightm: signing out clears the night from the phone and warns before an unsent "I'm home" is lost; "I'm home" can always be sent again; nothing is sent as another person. Real-phone checks still owed.
