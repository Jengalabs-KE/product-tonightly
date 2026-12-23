# pxname

Status: finished

Model and effort: sonnet, medium (as set by the brief).
Base: `origin/main` at `5741e256d`.

## What changed
Each item was checked on main first. None was already right.

1. Phone name step: "Use another number" (`Name.tsx`). It signs out; the screen's guard goes to Welcome. The number,
   the ticked-terms time and the "moved" lists held in memory are cleared. No need to agree to the terms to leave.
   Signing out also clears what is kept on the phone, so when there is any it says so and asks once, as the web does.
2. Web name step: when plans or saves are kept in this browser, a line says they are cleared, and the first tap asks
   ("Clear them and use another number" / "Keep them"). Passed plans count too, as they are deleted too.
3. Web sign-out on a hanging line: after 5 seconds it signs out here (`lazy-client.ts`, so "Sign out" on Me has the
   same limit). A token renewal still on its way when sign-out gave up is treated as ended, so it cannot sign the
   browser back in. `session.ts` and `SessionProvider.tsx` are not touched.
4. Web invite page: an account with no name sees "Sign in to follow", which leads to the name step.
5. Web wrong code: only the page's own words show. Other refusals still show the API's words.
6. API: the reserved test range counts the hour limit first, and the day limit only if the hour allows the try.

`/plans/[id]` had 0.1 KB left on main. To stay under, the keep-alive helper moved from `lazy-client.ts` to a new
`lib/real-client.ts`, which downloads with the first API call. No behaviour change there.

## Tests run (changed files and those beside them; not the full suite)
Before the fixes, the new tests failed:
- api `store-review-signin`: `Tests  1 failed | 11 passed (12)`
- web `pf27fix`, `lazy-client`: `Tests  8 failed | 39 passed (47)`
- mobile onboarding `pf27fix`: `Tests  3 failed | 6 passed (9)`

After:
- api `test/auth`: `Test Files  4 passed (4)`, `Tests  79 passed (79)` (local database)
- web `src/consumer/test`, `sign-in`, `seen/_lib`: `Test Files  24 passed (24)`, `Tests  354 passed (354)`
- mobile `src/features/onboarding`: `Test Files  6 passed (6)`, `Tests  98 passed (98)`
- web first screen: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- Type check api, web, mobile: `Tasks:    9 successful, 9 total`. Lint on the changed files: clean.

The Name screen snapshot (light and dark) was updated: the only change is the new button.

## Done when
- Each item has a test that failed first and passes now: yes (counts above).
- Type check clean: yes.
- What only a real phone can show is listed, not claimed: below.

## Only a real phone can show (not claimed)
- The button under "Next" with the keyboard open, on a small screen, with the warning and both buttons showing.
- That the app really lands on Welcome, and that the next start does not go back to the name step.
- Screen reader order and tap size of the new buttons.

## Known limits
- The phone's sign-out still waits with no limit on a hanging line. The brief asked for the limit on the web only, and
  `session.ts` belongs to pxforget.
- Web: the 5 seconds were tested with a stand-in network, not a real hanging line. No real browser was used.
- Web: if a renewal is still hanging after sign-out gave up, it is dropped when it answers, and that drop clears the
  kept lists once more. Something kept in those few moments would go.
- Not run: browser (e2e) tests, other database tests, a real phone, GitHub Actions.

## For the orchestrator
- Shared file: `STATUS.md` was not edited. Line to add:
  `pxname: "Use another number" on the phone's name step; web says and asks before clearing kept plans, signs out after 5 s on a hanging line, no Follow for a nameless account, one advice after a wrong code; test-number hour limit counted first. Not tried on a real phone.`
- pxforget: `lazy-client.ts` now ends a renewal that was pending when sign-out gave up (401 `session_ended`). If
  `SessionProvider.tsx` changes its refresh handling, keep that answer meaning "ended".
- The assigned branch name names the AI vendor, which `CLAUDE.md` (decision 146) does not allow. It was pushed as
  assigned; rename when merging.
