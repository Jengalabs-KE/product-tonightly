# pxasksignin-fix1

Status: finished

Ran as: opus, effort medium (as set in the brief; the effort cannot be read from inside the session).
Started from `origin/claude/pxasksignin-visibility-v8fx8p`, merged with `origin/main` twice (last at `0730253ec`). Both merges were clean.
Review fixed: `.review/pxasksignin-r1.md` (copied in unchanged).

## What changed

1. **Major 1, an ended sign-in.** Tilly now answers as for a visitor, under the visitor limit. The answer carries a notice:
   "Your sign-in has ended. Your saved allergies and diet were not used here. Sign in again to use them." with a "Sign in again" button in it.
   - It shows in all three cases of the review, after a reload, on the next question, and when the answer itself fails.
   - The browser keeps one small yes (`tn.had.v1`) from a sign-in until the person chooses to sign out. It holds nothing about the person.
   - If they press "Sign in again" and come back without signing in, the notice still shows.
2. **Major 2, blocked storage.** Ask sends no device number from such a browser, so the API's address limit applies.
3. **Minor 3, a passing fault.** When the API refuses a sign-in, the page renews it once and asks once more. If the renewal fails for a passing reason, it says "Try again in a moment" and the sign-in is kept.
4. **Minor 4, the visitor's kept answer.** Dropped when a signed-in person opens Ask, and after a chosen sign-out.
5. **Minor 5, a suspended account.** The API's own words are shown.
6. **Minor 6, tests.** Added for account change and sign-out during an Ask or a renewal, blocked storage, and a renewal that fails.
7. **Older point, the answer cache.** Fixed, one line: the saved "can't travel to" areas are now in the key (`services/agents/src/finder/router.ts`, `answerKey`), with a test.

Files: `apps/web/app/(consumer)/ask/AskAnswer.tsx`, `apps/web/src/consumer/lib/ask.ts`, `apps/web/src/consumer/session/SessionProvider.tsx`, `apps/web/src/consumer/session/ended.ts` (new), `services/agents/src/finder/router.ts`, and tests.

## Please check in the review: the shared session code changed more than the fix needs

`SessionProvider.tsx` is on every page. The plan page had 71 bytes left under its 300 KB limit on main, and the first version of this fix broke it. So some repeated code there was joined up. Two behaviours changed on purpose:
- If someone else signs in while a sign-in is being renewed, the waiting call gets no sign-in. Before, it got the new person's.
- If the person signs out in another tab during a renewal that meets a conflict, this tab signs out too. Before, it could keep the old sign-in.

## Tests run

On the merged tree. Web: Ask, Plus, sign-in, Me, view-as, and the other tests beside the session code.

     Test Files  17 passed (17)
          Tests  395 passed (395)

`services/agents`: limits-pt38, finder, advisory-finder.

     Test Files  3 passed (3)
          Tests  52 passed (52)

- `apps/web/test/ask-signed-in.test.tsx` alone: 25 passed. With the old code put back: 14 failed, 11 passed.
- The new cache-key test fails without the one-line change (1 failed, 14 passed).
- Typecheck of `apps/web` and `services/agents`: no errors. Lint of the changed files: no errors.
- First-screen check: pass. `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`
- Built page in a real browser at phone width, with a stand-in API and a made-up sign-in: one refused Ask, then the visitor's answer with the notice; the notice was still there after a reload.

Not run: the full suite (per the brief), the API's database tests (no API file changed here), the Playwright suite.

## Done when

The brief has no "Done when" lines. Against its task:
- Ended sign-in still answered, with saved needs plainly not used and sign in beside it: done.
- Browsers with blocked storage do not share one device limit: done for Ask.
- Minors 3 to 6: done.
- Older answer-cache point listed, fixed only if a safe one-liner: done.

## Known limits

- **The plan page is 5 bytes under its limit (299.995 KB).** Almost any change to shared web code will break the check. It needs its own weight-saving task before the next one lands.
- The shared fixed device text is still used by other calls from browsers that block storage, the sign-in code request included. Not changed: outside this task. Worth a small task.
- The notice stays until the person signs in, then signs out by choice. On a shared computer the next visitor sees it too. It is safer to say it too often than to leave it out.
- After a chosen sign-out in another tab, an open Ask page also shows the notice once.
- With storage blocked, a reload loses the sign-in and nothing can remember it, so no notice shows then.
- The notice says "your saved allergies and diet" even to someone who has saved none.

## What is left

- A second review of this branch.
- Seen on the way and not changed: on a phone-width card the source line and "Open source" overlap (already in `.handover/pxasksignin.md`).
