# pf27-fix2

Status: finished

Ran as: effort medium, as the brief set. The model is not named here: the rules keep AI tool names out of pushed files.

## What changed
Base: current main, with pf27-fix1 merged in, then main merged again when it moved (pf37b). Three conflicts, all web:
the New plan page (kept both: the "Ask the group" switch and the signed-out view), `NewPlan` (both new props), and
`SessionProvider` (both imports). The fixes are in their own commit, after the merge commit.

1. [major] Web refresh: only a real refusal signs out (4xx, not 429, not code `unavailable`, after the `conflict`
   branch). A dropped or cut-off reply, a proxy's HTML page (200, 403, 429) and a server error keep the session and
   everything in the browser. Tests: each of those, and the refusal test from round 1.
2. [minor] Stranded saves.
   - Phone: the name screen reads the kept terms acceptance, not `terms=1`; `/name?terms=1` is now `/name`.
   - Web: a signed-in account with no name is sent from any consumer page to sign-in, which opens at the name step
     (`NameGate.tsx`). The terms box shows only if this browser has no acceptance for the account. Then saves and
     kept plans move.
   - Both: when a session ends for real, held saves are cleared (web `forgetBrowser`, phone `Shell.onSignedOut`).
3. [minor] Phone name screen: always tries the move once the terms are accepted, and sets the "Moved" lists only
   when something moved. Web does the same at its name step.
4. [minor] Unsure add: web and phone read the plan list again. On the phone the re-read is quiet, so a failed read
   does not replace "Check your plans first".
5. [minor] Web move calls (`createPlan`, `listPlans`) have a 20 s limit. No answer is unsure: the plan stays, marked.

Also: the merged branch broke the first-screen budget (3 of 61 pages over 300 KB; /explore 331.9 KB). The session
provider pulled the kept-plan schemas into every page. Clearing now lives in `kept/keptList.ts`, with no schemas.

Older tests changed to match: the two `/name?terms=1` addresses, the name screen tests (acceptance seeded, as Create
account leaves it) and the Name snapshot setup (same snapshot).

## Tests run (the areas touched only; not the full suite)
- web `vitest run src/consumer "app/(consumer)/plans" "app/(guest)"`: `Test Files  64 passed (64)`, `Tests  1116 passed (1116)`
- mobile `vitest run src/features/onboarding src/features/plan src/shell`: `Test Files  34 passed (34)`, `Tests  468 passed | 2 skipped (470)`
- contracts `vitest run test/kept-plans`: `Test Files  1 passed (1)`, `Tests  13 passed (13)`
- web `scripts/first-screen-check.mjs` (before the last merge of main): `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/… at 298.6 KB.`
- typecheck web and mobile: clean. Lint web and mobile: clean.
- Not run: browser (e2e) tests, database tests, GitHub Actions.

## Done when
The brief has no separate "done when" list. Its points:
- Points 1 to 5: done, as above.
- Tests for a dropped reply, an HTML page and a real refusal: done.
- Web and mobile tests and typecheck for the areas touched: done, counts above.

## Known limits
- A token swapped on the server whose reply was lost gets a real 401 later, and that signs the person out (not fixed, as briefed).
- The name gate covers the consumer pages, not /party/new (it has its own session wrapper).
- The phone's refresh rule is unchanged: a proxy's 403 page still signs out there.
- The phone's move calls have no time limit (point 5 named the web file).
- A passed end date or a refusal now also drops saves still held in the browser or on the phone.
- /plans/[id] is close to the budget (298.6 of 300 KB).

## Left
Nothing for this brief. STATUS.md was not edited, to leave it to the merge session.
