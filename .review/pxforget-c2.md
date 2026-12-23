Round: 2
Findings: 10
Blockers: 0
Majors: 0
Minors: 10
Tests: pass

(One web test failed in 1 of 3 full runs. It is a timing weakness in the test, see minor 3.)

Reviewed: `origin/claude/pxforget-fix1-6ahzhw` at `6f394cccc`, merged locally with `origin/main` at `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`. Not pushed. The branch already holds that `main`, so the merge is clean and its files are the branch's own.
Reviewer: a fresh session that did not build or fix this.

All five majors are closed. Nothing from either side is lost in the phone shell. The fix brought two new timing gaps on the phone, both minor. The repository may be read by others, so this report says what is wrong and how to fix it, not how to use it.

## The five majors

| Round 1 major | Result | How it was checked |
|---|---|---|
| 1. A plan-link sign-in outlives Sign out in Me | **Closed** for the same account: here and at the API, after a sign-out, a refusal or a deletion | Its 3 new tests fail on `main`'s code and pass here. A person who signs in on both with the same number has one account, so the ID check fits. |
| 2. Personal data stays in the browser | **Closed.** Everything of ours goes except a short list | Its 2 new tests fail on `main`'s code. I read every storage call in the web app: no key is missed. |
| 3. The last person's push alerts keep coming | **Closed.** The API drops the phone first, then the phone stops pushes, and a failed stop is noted and tried again | With the stop taken out, 4 of 8 tests fail. The API moves a push address to whoever registers it last, so the next person's registration also ends the old one. |
| 4. No push alerts after signing in again | **Closed.** At a sign-in and at app start, only after the account's own yes, and it never asks | With it taken out, 6 of 8 tests fail. |
| 5. A session that ends by itself silently switches off the home-safe check | **Closed.** A message on every screen says so, with Sign in, and it survives a restart | With it taken out, 8 of 40 tests fail. |

## The merge in the phone shell

- From `main`, all still there: the kept "I'm home" and its message, the last try and the question before a sign-out, retries from app start, and the rule that a message only goes out as the person who sent it.
- `accountKv.ts` is the only file removed. `leaving.ts` does its two jobs: no late writes, and waiting for saves on their way.
- No test of `main` was removed. Two stand-in APIs now answer a refused refresh with `session_ended`. That is right: the real API says so (`apps/api/src/modules/auth/sessions.ts`).
- From the build branch, all still there: the list of keys, the note that finishes a clearing cut short, and hiding at once.

## Minors

New with the fix:

1. `apps/mobile/src/shell/push.ts` (`next`, `stopPush`), `session.ts` (`wipe`). **The app waits 5 seconds for itself when the API refuses a session during a push step.** The push step waits for the refresh, the refresh waits for the clearing, and the clearing waits for the push step. Measured: when the app opens on a session that has ended, and notifications are allowed, it takes 5.0 seconds to become signed out (0.02 seconds when they are not allowed). A sign-out on such a session also takes 5.0 seconds.
   - Until then the app looks signed in with nothing in it. The home-safe message shows at once, but its Sign in button comes only after the wait. Nothing is lost.
   - Fix: do not let the clearing wait for a push step that is itself waiting for the session. For example, let a session's end release the line at once. Test the time.
2. `session.ts` (`end`, `signIn`), `leaving.ts` (`finish`). **A clearing that wakes up late can still touch the person who signed in since.** It needs the phone's store to hang for more than 5 seconds, so it is rare. The fix closed most of this. Checked, what is left:
   - The removal of the old sign-in answers late: the next person's set alerts are cancelled, home-safe included, and their pushes stop until the next app start.
   - The note never lands: the late work stops, but nobody then stops the last person's pushes or clears alerts already showing.
   - The same person signs in again: the late clearing removes their new saved sign-in, so the next start asks them to sign in.
   - Fix: check `passed()` after every wait in `end`, run the whole `wipe` (not only `finish`) in `signIn` when a clearing is unfinished, and give `finish` the same check.
3. `apps/web/src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links…". It failed in the first full web run and passed in the next two, and in 4 runs alone on a busy machine. It waits five empty turns for a call whose code loads on first use, so a cold first run can be too slow. That cause is likely, not proven. `main` has the same wait. Fix: wait for the result (`vi.waitFor`). `browserKeys.test.tsx` waits in the same way.

Older, found now:

4. `apps/web/app/(guest)/_components/plan/PlanHome.tsx:304`. Sign out on a plan link page ends only that sign-in. The same person stays signed in in Me, and `tn.guest.joined.v1` (account ID with link codes) stays. It is the other direction of major 1. Found by reading. Fix: use the same clearing, or say on the page that they are still signed in to Plansy.

Still open from round 1, as the hand-over says:

5. Round 1 no. 7: a note that cannot be read once at the next start undoes a cut-short sign-out.
6. No. 8, in part: an "I'm home" is now tried first and asked about. Votes still waiting, and the trusted contact, still go without a word.
7. No. 9, second half: `forgetPlanMemory` is called by nothing outside tests.
8. No. 10: a late clearing can cancel the next person's home-safe alert when both are on the same plan.
9. No. 11: the venue pages end a session on a proxy's answer and keep an unsent claim.
10. No. 12: a voice note and a calendar file stay in the app's private cache.

Closed from round 1: no. 6 (the note is under the time limit) and the first half of no. 9.

I would fix 1 and 2 next: both are a few lines, and 2 touches a safety alert. Neither has to hold up landing.

## Known limits I agree with

- A sign-out with no connection leaves the phone on the old person's list at the API. The phone stops pushes itself, and on Android that can wait for a connection and the next app start.
- `/me` is at 298.4 KB of 300, so the next change there needs room first.
- Round 1's question for Nilay is still open: clear at once when a session ends by itself, or keep it hidden until the same person signs in?

## Tests

On the local merge, all tests of both packages the branch changes:

    mobile  all tests           Test Files  128 passed (128)   Tests  2050 passed | 2 skipped (2052)
    web     all tests, run 1    Test Files  1 failed | 147 passed (148)   Tests  1 failed | 2264 passed (2265)
    web     all tests, run 2    Test Files  148 passed (148)   Tests  2265 passed (2265)
    web     all tests, run 3    Test Files  148 passed (148)   Tests  2265 passed (2265)
    web     first screens       First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.4 KB.

- Type checks: mobile (both) and web, clean. Lint on the changed code: clean.
- Short local tests for minors 1 and 2, made-up data, not committed.
- Not run: database tests (no API or database code changes), browser tests, a real iPhone or Android phone.
