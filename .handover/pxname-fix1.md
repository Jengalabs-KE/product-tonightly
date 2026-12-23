# PXNAME fix 1

Status: finished

Model and effort: opus, medium (as set by the brief).
Base: the PXNAME build at `e89bc1de1`, merged with `origin/main` at `2b0cc633` (clean merge).
Review answered: `.review/pxname-r1.md` (round 1: 0 blockers, 2 majors, 5 minors), copied into this branch.

## What changed

**Major 1: on the phone, coming back with the same number skipped the rest of sign-up. Fixed.**
The phone now uses the web's rule: no name means the name step.
- `Code.tsx`: after the code, an account with no name goes to the name step, through both doors, whatever is kept on the phone.
- `Gate.tsx` (`decideStart`): the start screen does the same, whatever the sign-up mark says.
- `Shell.tsx`: signing in with no name sets the mark again, so a restart after the name goes on to the taste pick.
- `Gate.tsx` (`useNameGate`), used in `RootLayout.tsx`: a link, a tapped notification or Back does not pass the start
  screen. An account with no name is now sent to the name step from there too. Left alone: the start screen, the code
  screen, the name step, settings, and any account waiting to be deleted.
- Two older tests had a "returning account" with no name. It has one now.

**Major 2: on the web, a second tab could undo the sign-out. Fixed.**
- `SessionProvider.tsx`: when a renewal answers, or fails, the page reads what is stored again. If the sign-in it began
  with is gone or replaced, what is stored now stands.
- If everyone is signed out by then, the API is told to end the session that was just renewed. This also covers the case
  where the tab the person used was closed.
- A late refusal no longer clears what the next person kept in the meantime (a known limit of the build).
- `lazy-client.ts`: the counter inside one tab is gone. The new check covers that case, and the page needed the room.

**Minors.** 7 is done with the majors: coming back with the same number, the kept plan really gone with the real services,
and a second tab. 3, 4, 5 and 6 are not in the lines changed here, so they are left (see below).

## Tests run (changed files and those beside them; not the full suite)
Before the fixes, the new tests failed:
- phone, coming back and the start screen: 3 failed (both doors, and `decideStart`)
- phone, links and other ways in (`rootStack.test.tsx`): `Tests  5 failed | 11 passed (16)`
- web (`pf27fix.test.tsx`): `Tests  4 failed | 42 passed (46)`

After:
- phone, `src/features/onboarding` and `src/shell`: `Test Files  25 passed (25)`, `Tests  353 passed (353)`
- web, consumer tests and components, sign-in, me, seen, view-as, signed-in Ask: `Test Files  34 passed (34)`, `Tests  444 passed (444)`
- web first screen: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- Type check of web and mobile: clean. Lint of the changed files: clean.
- Real browser (Chromium), two real tabs on the built web app, stand-in API: with the first tab left open and with it
  closed, nothing was stored after the late answer, the other tab showed the phone step after a reload, and the API got
  the sign-out for the renewed session. This was a one-off script, not added to the repository.

API tests were not run: no API file changed in this round.

## Done when
- Start from the PXNAME build and merge the current main: yes.
- Review read and copied into the branch: yes.
- Every major fixed, each with a test that failed first: yes, both (counts above).
- Minors only where small and in the same lines: 7 only.
- Hand-over written: yes.

## Known limits
- A phone link opened by an account with no name is not remembered: after sign-up the person lands on Tonight.
- The phone's way-in check was tested with a stand-in router, not on a real phone.
- If a name was added on another device, a phone that has not renewed since still shows the name step once.
- If the browser is offline when the late answer is dropped, the API is not told. Nobody holds that session, and it ends
  by itself.
- Someone who comes back through Sign in without agreeing before still reads "This number is new to Plansy" at the name step.

## What is left
- Minor 3: a double-click on the web goes straight through "Clear them and use another number".
- Minor 4: the web does not say that opened friends' plans are forgotten too.
- Minor 5: the phone's sign-out has no time limit on a hanging line (`session.ts`).
- Minor 6: nothing says that plans already moved stay with the number that is left.
- The review's older faults (public pages for an account with no name, no `/terms` page) are untouched.

## For the orchestrator
- `SessionProvider.tsx` was said to belong to pxforget. No pxforget branch was on the remote, and the fix had to be there,
  so it was made here. If pxforget is still open, it must keep the "read what is stored again" step in `refresh`.
- `STATUS.md` was not edited. Line to add:
  `pxname fix 1: on the phone, no name always means the name step (after the code, at the start, from links); on the web, a sign-out holds when another tab is renewing. Not tried on a real phone.`
- The assigned branch name does not follow decision 146. Rename when merging.
- In this container `turbo` could not start `pnpm`, so the packages were built with `pnpm -r` instead.
