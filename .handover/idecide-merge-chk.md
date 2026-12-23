# idecide-merge-chk: hand-over

Status: finished

Task: one check of how the guest suggestions and `pxguestself` meet in the merge on `origin/oracle/idecide-suggest` (`e0a68ac4f`). Report only. 23 Dec 2026.
Model and effort I ran as: the model tier the brief set, high effort (exact name left out of this pushed file, per the session rule).
Branch: `idecide-merge-chk-yng1jp`, the one this session was given. Its full name does not follow the branch naming rule in CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## Result

**Not ready to land: 0 blockers, 2 majors, 3 minors. Tests: pass.** The full report is `.review/idecide-merge.md`.

- Major 1: someone who signs in from another tab with "In your own words" open still sends their words as a guest.
- Major 2: after "That's not me", the page still shows the other person's typed words, with a Delete that works.
- Both are on the web guest page. The three lines that fix them, and minor 2, were tried on a scratch copy and work.

## What changed

Two files added: `.review/idecide-merge.md` and this one. No code.

## Tests run

On `e0a68ac4f`, local database built from all 140 steps, made-up data.

- Web, whole suite: `Test Files  150 passed (150)`, `Tests  2362 passed (2362)`. First-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.9 KB.`
- API, plans and guests, in three parts: `Tests  209 passed | 3 expected fail (212)`, `Tests  253 passed | 3 expected fail (256)`, `Tests  257 passed | 4 expected fail (261)`.
- Contracts: `Test Files  25 passed (25)`, `Tests  354 passed (354)`.
- Type checks of contracts, API and web: clean. Lint of the guest pages and the API's plans and guests: clean.
- Throwaway checks, not kept: 10 on the page (6 failed, which are the two majors and minor 2), 7 on the real API and database.

## Done when

| Line | Result |
| --- | --- |
| Signed in: suggests or edits nothing, from the screen or the guest routes | Checked. Fails on the screen in one case (major 1). The routes cannot see a sign-in (minor 3) |
| Typed words read only by those who may, and deleted | Checked. Holds on the API. Fails on the screen after "That's not me" (major 2) |
| Nothing of either branch is lost | Checked. No code is lost. Typed words are deleted without a word when a guest place moves to an account (minor 1) |
| Web tests, API plans and guests tests, type checks | Run, all pass |
| Report with counts and "Tests: pass/fail" at the top | Done |

## Known limits

- `main` moved to `936f6ee3e` during this check. The branch now conflicts with it in `STATUS.md`, `GuestApp.tsx` and `IDecideGuest.tsx`. The findings are the same there, but no tests ran on that merge.
- Not run: the rest of the API suite, phone, admin and database tests, a walk in a real browser.

## Left

- Fix both majors, with minor 2, each with a test that fails first.
- Merge the new `main`, then run the web and the API plans and guests tests again.
- For Nilay (minor 1): when someone moves their guest place to their account, should what they typed be deleted with one sentence saying so, or move with them?
