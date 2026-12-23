# pxnight: fix round on the phone night and party screens (.review/pfp6-r1.md)

Status: finished

Effort: medium, as the brief set it. The model is the one the brief named; it is left out here because the repository keeps AI names out.

## Checked on main first

All six findings were still there on `origin/main` (`bb73ac4fc`). Each had a test that failed on that code before the fix.

## What changed (all under `apps/mobile/src/features/`)

1. "In danger? Call for help." no longer waits for the phone's storage. It also shows while the plan is still being read, and when the plan cannot be shown (`night/screens/HomeSafe.tsx`, `night/ui/parts.tsx`).
2. "We're here" (`night/data/useNightMarks.ts`, `night/screens/Night.tsx`):
   - "Sending to your crew…" while it is on its way.
   - If it does not get through, the screen says so in words, also after leaving and coming back. The error buzz plays only if the screen is still open.
   - No answer after 30 seconds: it says it has not reached Plansy yet and gives the button back. A later answer still counts.
   - A late first read no longer removes the mark. "Ask the crew" uses the same guard.
3. The "We're here", "Ask the crew" and home safe lines are announced on iPhone and Android, and only after the person has done something (`night/ui/spoken.ts`). The web keeps its live region.
4. The remove-question cross is 44 by 44 (`party/screens/NewParty.tsx`). The album consent row is at least 44 tall (`night/ui/Album.tsx`).
5. A photo already on screen keeps its link when one is added or removed, until the link is 50 minutes old (`night/ui/Album.tsx`).

## Tests run

`vitest run src/features/night src/features/party` (in `apps/mobile`):

    Test Files  13 passed (13)
          Tests  234 passed (234)

Then `night/__tests__/screens.test.tsx` 16 more times in a row with no failure. Typecheck of `apps/mobile` and ESLint on the two folders: clean. The full suite was not run.

Existing tests changed:
- The "keeps the shape until the phone has read its settings" test expected no emergency block. It now expects one.
- "Is taken back with an error tap" now waits for the screen to be ready before it taps. A tap made the instant the button was drawn was sometimes not heard.

Timing flakes seen in `screens.test.tsx` on `main`'s own code, under load (2 failures in 16 runs): "the morning-after stars" and "a 20 minute trip moves it". The second also showed once or twice with this change. Not fixed here.

## Done when

- Each item has a test that failed first and passes now: yes.
- The hand-over lists what was not reached: below.

## Not reached, and known limits

- A person who has left the night screen is told when they come back to it. Nothing is said on other screens: the app has no notice that shows everywhere.
- What was sent is kept in memory only. Closing the app forgets a failed "We're here", and the plain button shows.
- That memory is kept per account and plan and is not cleared at sign-out. It holds ids, times and a message. Task pxforget may want to call `forgetNightSends()`. `night/data/store.ts` was not touched.
- "Ask the crew" has no time limit of its own, as before.

## Only a real phone can show (not claimed)

- VoiceOver and TalkBack: what is actually spoken, whether anything is said twice, and where focus goes when the button disappears.
- Whether the emergency block moving from under the loading shape to under the content is noticeable.
- Whether album photos stay still when one is added or removed.
- The two larger touch targets by thumb.

## For the orchestrator

- The assigned branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- Line for `STATUS.md`:

> pxnight: the six small points from the pfp6 review are fixed (emergency numbers never wait; "We're here" says when it did not get through; screen reader lines on both phones; two touch targets; the album stays put). Real-phone checks still owed.

`main` moved while this was being built. A trial merge with it is clean (`screens.test.tsx` is changed on both sides). The merged result was not tested here.
