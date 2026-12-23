# Check of pxnight2: the four minors of `.review/pxnightm-c2.md` (phone app)

Blockers: 0
Majors: 0
Minors: 2 (both from this branch, both rare)
Tests: pass
Verdict: ready to land. All four findings are closed.

Paths are under `apps/mobile/src/`.

## Are the four findings closed?

1. **A message refused in the background is told to the person: closed.** The banner says why, on every screen. It is kept when the server then ends the session, also from "Check again". A wifi page is not taken for a refusal. One gap is left: minor 1.
2. **One failed read at start does not delete the kept message: closed.** It is left alone and read again. It is still deleted when someone else signs in.
3. **The app closed as the session ends leaves a note: closed.** The note is written before the sign-in goes (`shell/session.ts:296-300`). The test stops the store after each of 16 write counts.
4. **The 12 hours apply to ordinary retries: closed.** The age is checked in the one place that sends, so no retry and no button gets past it. The new words can be wrong in one case: minor 2.

## The questions in the brief

- **Is anything lost? No case found**, apart from the silence in minor 1. There the message itself stays on the phone.
- **Is anything sent twice? No case found.** If the answer to a send is lost on the way, the app does send again. That is right: the server keeps only the first tap and tells the crew once (`apps/api/src/modules/night/routes.ts:138-143`, read, not run).
- **Does anything of one person's reach another on the same phone? No case found.** Nothing was sent as the wrong person, no banner showed to the wrong person, and nothing of the first person was left on the phone after the last start.
- **Does anything else break? No.** The merge has no conflict. The stack changes the night card, not the home-safe files. All tests of the changed files and their neighbours pass.

**How this was tried:** a throwaway test (not committed) played 485 random evenings with two made-up people on one phone. They tapped, signed in and out, swapped in the middle of a send (472 times), lost sessions, closed the app, let hours pass and had failed reads. It found no fault.

**Can that test find a fault? Yes.** One protection was switched off at a time:

| Switched off | The throwaway test | The branch's own tests |
|---|---|---|
| Account check | 9 sent as the wrong person, 1 sent twice | 1 failed |
| 12-hour check | 2 sent late | 3 failed |
| Leaving a failed read alone | 7 lost (6 more than with it on) | 3 failed |
| Saying a background refusal | 8 not said | 5 failed |

The 12-hour row comes from an earlier, looser version of the throwaway test. The read and refusal rows come from a version that also counted one designed case as lost: the person taps "Got it" while signed out and does not sign in within 12 hours. The final version leaves that case out.

## Minors

1. [minor, rare, left over from finding 1] `features/night/data/homeSafeTell.ts:105`, `features/night/data/notTold.ts:171`. **After "Got it", a later refusal is silent, even when the app has just promised to keep trying.**
   - **What happens (tried):** a message is refused and the person taps "Got it". They tap "Check again" with no connection and read "We'll keep trying while Plansy is open". The retry is then refused in the background. No banner shows. By reading, the same holds when the 12 hours pass.
   - **Why only minor:** they were already told once that the crew does not know. The Home safe screen says it again when opened.
   - **Smallest fix:** when a try ends as "waiting", take the `said` mark off the saved message.

2. [minor, rare, new with the 12-hour check] `features/night/data/homeSafeTell.ts:33, 139-143`, `features/night/data/notTold.ts:201-206`, `features/night/screens/HomeSafe.tsx:234`. **The app can say the crew wasn't told when they were.**
   - **What happens (tried):** the server takes the message, but the answer is lost, for example because the phone was locked right after the tap. The app is next opened after more than 12 hours. It says "your \"I'm home\" wasn't sent. Your crew wasn't told you're home." The crew did get it.
   - **On main** the retry went out, the server kept the first tap, and the app showed "told".
   - **Why only minor:** the mistake is on the safe side. The person may message the crew once more.
   - **Smallest fix:** when a message is too old, read the plan's night first. If the server already has their "home safe" time, mark it as told. If it can't be read, say "may not have been told".

## What was reviewed

`origin/claude/pxnight2-build-d77xia` at `0b3801fb0`, merged locally with `origin/oracle/stack-1224d` at `7debf0ce3`. The merge was not pushed. No source file was changed.

No AI name in the branch's commits or files. The test accounts are made up. The branch name itself starts with a vendor name, so rename it when landing.

## Tests, on the merge, in `apps/mobile`

- `features/night`: `Test Files  9 passed (9)`, `Tests  228 passed (228)`
- `shell`, all of it: `Test Files  26 passed (26)`, `Tests  396 passed (396)`
- `features/settings`, `features/me`, `features/plan`: `Test Files  18 passed (18)`, `Tests  330 passed | 2 skipped (332)`
- Type check, both parts of `typecheck`: exit code 0. ESLint on `night`, `settings`, `shell` and the `me` tests: exit code 0.

The first night run failed to load 2 files, and the first run of the second type check failed. The workspace packages had not been built yet. Both passed after that build.

Not run: the full suite, and the tests against a real API and database (no database here).

## Only a real phone can show

- How the banner looks and reads aloud, also with two plans in it.
- That closing the app at that moment on a real phone leaves the note.
- That retries run when the app comes back to the front after hours away.
