# pxforget-fix1: the five majors of .review/pxforget-r1.md

Status: finished

Effort: medium, as the brief set it. The model is the one the brief named. It is left out here because the repository keeps AI names out.

Base: `pxforget-build-jb6x0b` merged with `origin/main` at `11a3e8cd5`. Seven files conflicted, because `main` had added its own clearing at sign-out (pxnightm). Phone and web only: no API route or database change.

## The merge: what was kept of each side

- From this branch: the one list of keys, the note that finishes a clearing cut short, and hiding the old data at once.
- From `main`: the kept "I'm home" with its banner, the last try before a sign-out, retries from app start, and the rule that a message only goes out as the person who sent it.
- `shell/accountKv.ts` is gone. `shell/leaving.ts` now does its job too: no late writes, and it waits for saves on their way.
- An "I'm home" is now read before anything is cleared. If the app closes in between, the session is still there, the API refuses it again, and nothing is missed. This also closes minor 3 of `.review/pxnightm-c2.md`.

## What changed

1. **Major 1, web: a sign-in made on a plan link.** It ends with the main one when it is the same account: here and at the API, after a sign-out, a refusal or a deletion. A renewal on its way does not bring it back (`app/(guest)/_lib/api.ts`).
2. **Major 2, web: data left in the browser.** `src/consumer/session/browserKeys.ts` removes every key of ours except a short list that stays (theme, low data, the venue pages' own sign-in and so on). A new key goes by itself, and a test fails until it is on the list.
3. **Major 3, phone: the last person's push alerts.** `shell/push.ts` is new. The phone keeps the ID the API gave it. A sign-out asks the API to take the phone off the list first. The phone also stops pushes itself. That is noted first, and tried again at the next start or sign-in until it works.
4. **Major 4, phone: no push alerts after signing in again.** After a sign-in, and at app start, the phone registers again when the account's saved answer is yes and the phone allows it. It never asks.
5. **Major 5, phone: a session that ends by itself.** The banner that came with `main` says they were signed out and the "Home safe?" check is off, with Sign in. The merge had to keep it working, because this branch hides the data first. It also shows when the app is closed in that moment.

Minors, in the same lines: 6 (the note is under the time limit), and the first half of 9 (`forgetNightSends`, from `main`).

Found on the way and fixed: a clearing that woke up after the time limit could have removed the sign-in of whoever had signed in by then.

Docs: phone and night READMEs, and rows 23 and 41 of `docs/legal/19-tester-privacy-check.md`.

## Tests run

Failed first:

- Majors 1 and 2, on the build branch's code: `browserKeys.test.tsx`, 5 failed, 2 passed. The two that passed are the list itself, and "someone else's stays theirs", a guard.
- Majors 3 and 4, on the build branch's code: `pushEnd.test.ts`, 7 failed, 1 passed. The one that passed, "not when they said no", is a guard.
- Major 5: the banner code is not on the build branch, so its two tests ran on this branch with the one line that keeps the message taken out: 2 failed.
- The late clearing: 2 failed before its fix.

After the fix, all tests of both packages, in four parts each:

    mobile  Test Files  128 passed (128)   Tests  2050 passed | 2 skipped (2052)
    web     Test Files  148 passed (148)   Tests  2265 passed (2265)
    web     First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.4 KB.

(Counts added up from the parts.) Type check of phone and web: clean. Lint on the changed code: clean. Not run: database tests (no database code changed), browser tests, and the phone tests against a real API.

Two made-up APIs in `main`'s tests answered a refused refresh with `unauthorised`. The real one says `session_ended`, and only that ends a session now. Both now match it (`signOut.test.ts`, `notTold.test.tsx`).

## Done when

- All five majors fixed, each with a test that failed first: yes. Major 5 as said above.
- `main` merged with both sides kept: yes. All of `main`'s sign-out and "I'm home" tests pass.
- Minors only where small and in the same lines: yes.
- All tests of each changed package: yes.
- No steps to abuse anything: yes.

## Known limits

- **A sign-out with no connection:** the API keeps the phone on the old person's list. The phone stops pushes itself and keeps trying. On Android that can need a connection, so an alert could still show until then.
- The same holds when the API ends the session: only the phone can stop the pushes, because the session no longer works.
- If registering again fails at a sign-in, the next try is at the next app start.
- When a session ends by itself with no home-safe check set, there is no banner. The trusted contact goes too, and the banner does not say so.
- A plan-link sign-in of a different account stays after Sign out in Me. The review asked for the same account only.
- The venue pages keep their own sign-in and an unsent claim (finding 11).
- The web's `/me` page has 1.6 KB left under its limit.

## Left

- Minors 7, 8, 10, 11, 12 and the second half of 9 (`forgetPlanMemory`).
- The review's question for Nilay: when a session ends by itself, clear at once as now, or keep it hidden until the same person signs in?
- On a real phone: that pushes stop after a sign-out and come back after a sign-in, and that the banner reads well aloud.

## For the orchestrator

- The branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- Line for `STATUS.md`:

> pxforget-fix1: push alerts stop for the last person and come back for the one who signs in; the web clears everything of a person when a sign-in ends, a plan-link sign-in included; the home-safe banner still shows when a session ends by itself. Real-phone checks still owed.
