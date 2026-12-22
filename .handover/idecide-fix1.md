# idecide-fix1: hand-over

Status: finished

Task: fix the eight review findings on "I decide". 22 Dec 2026.
Ran as: model sonnet, effort medium (as the brief set).
Branch: `claude/guest-link-expiry-text-do5jcg` (the one this session was given). It starts from the "I decide" build and has `origin/main` merged in, up to `edefa82f` and the pf44 commit after it. Its name does not follow the branch naming rule in CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## How each finding was closed

1. **[major] Bill gone after the end time.** Guest page: the bill now shows by the plan's status (decided) and `card.you`, not by the phase. The organiser had the same fault: after the end, "Square up" went away. A decided plan that is over now has a "The bill" card with it. Tests in both `i-decide.test` files.
2. **[major] First-screen check stopped on `[rev]`.** Added `rev` to `PARAMS` and set `I_DECIDE: "on"`. `/plans/ask` is measured: 231.5 KB.
3. **[major] `/plans/[id]/booking` over 300 KB** (301.8 KB here before the fix). The screen now loads its booking calls when it first makes one; they were bringing the contract checks onto the first screen. **232.6 KB.** `phaseOf` moved to `selfBookingPhase.ts`. Only booking files changed, and the limit is unchanged.
4. **[minor] Arabic name gave a 500 for the preview picture.** Reproduced, then fixed: it draws again without the place's name, and if that fails, without the organiser's name too. Test draws all three cases.
5. **[minor] Long name ran over the logo.** `.pg-hero--ask` has 56px top padding on phones. Checked in a browser at 320 and 390 wide: the text started at 16px under a logo ending at 38px; it now starts at 56px. 1440 wide is unchanged. Test checks the rule.
6. **[minor] Members could join and answer after the end.** `joinPlan` and `setMyState` use the same check as the guest routes (`requireTime`, now shared). Someone already on the plan can still open it from the link. API test.
7. **[minor] A member's old page counted for the new time.** `setMyState` takes an optional `rev`, checked as for guests; the web organiser and member screen sends it. API test, including no `rev`.
8. **[minor] "Link ends two days after the end" was wrong for a plan that happened.** Corrected the comment in `guests/routes.ts`, `plan/25`, and a like comment in `i-decide-state.ts`. API test that the page stays.

The joins limit is unchanged (20 an hour). Typed guest suggestions are not built.

## Also fixed

- Four tests in the `tests` package (`plmin1-fix1`) failed because the build's new vote check crashed on a plan row with no settings. One guard in `iDecideOf`.
- The merge with main left two `isDecided` in `words.ts`, the same code. Kept one.

## Tests run

Turbo does not start in this container ("Exec format error"), so the same steps ran through pnpm. Lint and types are clean for contracts, huddle-engine, api, web, mobile, notify and tests.

On the merged code:
- API, whole suite, fresh local database: `Test Files 122 passed (122)`, `Tests 1396 passed | 10 expected fail (1406)`
- Web: `Test Files 101 passed (101)`, `Tests 1850 passed (1850)`
- Contracts: `Tests 295 passed (295)`
- Huddle engine: `Tests 236 passed (236)`
- Mobile: `Tests 1755 passed | 2 skipped (1757)`
- Notify: `Tests 268 passed (268)`
- `tests` package: `Tests 1 failed | 393 passed | 4 expected fail | 48 todo (446)` (see below)
- `node scripts/first-screen-check.mjs`: 59 pages measured, none over 300 KB.

**The one failure is on main:** `tests/unit/visible-name.test.ts` reports `apps/web/scripts/first-screen-replies.json:71: "tonightly": {`. That line is in `origin/main` already. Not changed here.

A note for whoever runs the API tests: with `TEST_DB_REUSE=1` after an earlier run, one `plans-from-request` test fails on a duplicate ticket link left in the database. On a fresh database it passes.

## Done when, line by line

- Start from the build and merge `origin/main`, keeping every STATUS entry: **done**.
- Findings 1 to 8 fixed, each with a test: **done**. For finding 2 the test is the check itself; finding 5's test reads the style rule, with the browser check above.
- Booking page at least 2 KB lighter with margin, limit unchanged: **done** (69 KB lighter).
- Joins limit stays 20; no typed suggestions: **done**.
- API, contracts and web tests, typecheck, first-screen check: **done**, with the one main failure above.

## Known limits

- The browser walk of the whole flow (`i-decide.e2e.ts`) was not run again, and the booking screen was not opened signed in, so its later loading is proved by the build, the size check and tests, not by a click.
- Two other member actions still have no end-time check: sending availability and taking an offered seat. They were not in the findings, and the "I decide" screens offer neither.
- For a plan nobody checked in to or marked as happened, the bill lasts about two days: the plan expires 48 hours after the table time, which closes "Square up", and the link ends soon after.

## What is left

- A check of this fix round, then landing.
- Add the end-time check to the two actions above, if wanted.
